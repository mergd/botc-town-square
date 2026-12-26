import { describe, expect, it } from "vitest";
import { applyAction, DEFAULT_SETTINGS, newGame, startGame, tick } from "../src/engine/engine";
import { isLegalNightTarget } from "../src/engine/helpers";
import { beginNight } from "../src/engine/night";
import { hostView, playerView } from "../src/engine/view";
import type { GameState, RoleId } from "../src/engine/types";

function makeSeats(n: number, bots = false) {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    isBot: bots,
  }));
}

function start(count = 7, seed = 42): GameState {
  return startGame(newGame({ ...DEFAULT_SETTINGS, scriptId: "tb" }, seed), makeSeats(count), { seed });
}

function chooseActors(state: GameState) {
  return state.players.filter((player) => state.nightChoosePrompts?.[player.id]?.kind === "choose");
}

function assign(state: GameState, id: string, role: RoleId): void {
  const player = state.players.find((entry) => entry.id === id)!;
  player.role = role;
  player.believedRole = role;
}

function startChooseNight(role: RoleId = "poisoner", count = 7, seed = 42): GameState {
  const state = start(count, seed);
  assign(state, state.players[0]!.id, role);
  state.nightNumber = 0;
  beginNight(state);
  return state;
}

function legalIds(state: GameState, playerId: string) {
  const prompt = state.nightChoosePrompts?.[playerId] ?? state.nightPrompts[playerId];
  return state.players.filter((seat) => prompt && isLegalNightTarget(prompt, playerId, seat)).map((seat) => seat.id);
}

describe("tight night window", () => {
  it("does not advance early when every human submits before the timer expires", () => {
    const state = startChooseNight();
    const round = state.nightRound;
    expect(state.nightStepEndsAt).toBeGreaterThan(Date.now());

    let next = state;
    for (const actor of chooseActors(next)) {
      const prompt = next.nightChoosePrompts![actor.id]!;
      const needed = prompt.chooseCount ?? 1;
      const targetIds = legalIds(next, actor.id).slice(0, needed);
      next = applyAction(next, { kind: "player", playerId: actor.id }, { type: "nightChoose", targetIds });
    }

    expect(next.phase).toBe("night");
    expect(next.nightRound).toBe(round);
    expect(next.nightStepEndsAt).toBeGreaterThan(Date.now());
  });

  it("lets a player overwrite a night pick while the timer is still running", () => {
    const state = startChooseNight();
    const actor = chooseActors(state)[0]!;
    const options = legalIds(state, actor.id);
    expect(options.length).toBeGreaterThan(1);

    let next = applyAction(state, { kind: "player", playerId: actor.id }, {
      type: "nightChoose",
      targetIds: [options[0]!],
    });
    expect(next.nightPendingPicks?.[actor.id]?.targetIds).toEqual([options[0]!]);

    next = applyAction(next, { kind: "player", playerId: actor.id }, {
      type: "nightChoose",
      targetIds: [options[1]!],
    });
    expect(next.phase).toBe("night");
    expect(next.nightPendingPicks?.[actor.id]?.targetIds).toEqual([options[1]!]);
    expect(next.nightPendingPicks?.[actor.id]?.targetIds).not.toEqual([options[0]!]);
  });

  it("auto-rolls missing or incomplete night picks to legal targets when the timer expires", () => {
    let state = startChooseNight("fortuneteller", 8, 77);
    const actors = chooseActors(state);
    expect(actors.length).toBeGreaterThan(0);

    const incomplete = actors.find((player) => (state.nightChoosePrompts![player.id]?.chooseCount ?? 1) > 1);
    if (incomplete) {
      const first = legalIds(state, incomplete.id)[0]!;
      state = applyAction(state, { kind: "player", playerId: incomplete.id }, {
        type: "nightChoose",
        targetIds: [first],
      });
    }

    const pendingActors = chooseActors(state).map((player) => ({
      id: player.id,
      step: state.nightWaveSteps![player.id]!,
      prompt: state.nightChoosePrompts![player.id]!,
    }));
    state.nightStepEndsAt = Date.now() - 1;
    expect(tick(state)).toBe(true);

    for (const actor of pendingActors) {
      if (actor.prompt.allowSkip) continue;
      const needed = actor.prompt.chooseCount ?? 1;
      const picked =
        actor.step === "fortuneTeller"
          ? state.nightActions.fortuneTellerPicks
          : actor.step === "poisoner"
            ? [state.nightActions.poisonTargetId].filter(Boolean)
            : actor.step === "butler"
              ? [state.nightActions.butlerMasterId].filter(Boolean)
              : actor.step === "imp"
                ? [state.nightActions.impTargetId].filter(Boolean)
                : actor.step === "monk"
                  ? [state.nightActions.monkTargetId].filter(Boolean)
                  : [];
      if (picked.length === 0) continue;
      expect(picked).toHaveLength(needed);
      for (const id of picked) {
        const target = state.players.find((player) => player.id === id)!;
        expect(isLegalNightTarget(actor.prompt, actor.id, target)).toBe(true);
      }
    }
  });

  it("never auto-rolls Monk or Butler onto themselves or illegal seats", () => {
    let state = startGame(
      newGame({ ...DEFAULT_SETTINGS, scriptId: "tb" }, 53),
      makeSeats(7),
      { seed: 53 },
    );
    while (state.phase === "night") {
      state = applyAction(state, { kind: "host" }, { type: "skipNightWait" });
    }
    state = applyAction(state, { kind: "host" }, { type: "advancePhase" });
    state = applyAction(state, { kind: "host" }, { type: "openNominations" });
    state = applyAction(state, { kind: "host" }, { type: "endDay" });
    if (state.phase === "execution") {
      state = applyAction(state, { kind: "host" }, { type: "advancePhase" });
    }
    expect(state.phase).toBe("night");

    const monk = state.players.find((player) => state.nightWaveSteps?.[player.id] === "monk");
    const butler = state.players.find((player) => state.nightWaveSteps?.[player.id] === "butler");
    state.nightStepEndsAt = Date.now() - 1;
    tick(state);

    if (monk) {
      expect(state.nightActions.monkTargetId).toBeTruthy();
      expect(state.nightActions.monkTargetId).not.toBe(monk.id);
    }
    if (butler) {
      expect(state.nightActions.butlerMasterId).toBeTruthy();
      expect(state.nightActions.butlerMasterId).not.toBe(butler.id);
    }
  });

  it("hides night submission status from player and host views", () => {
    const state = startChooseNight();
    const actor = chooseActors(state)[0]!;
    const targetIds = legalIds(state, actor.id).slice(0, state.nightChoosePrompts![actor.id]!.chooseCount ?? 1);
    const next = applyAction(state, { kind: "player", playerId: actor.id }, { type: "nightChoose", targetIds });

    for (const player of next.players) {
      const view = playerView(next, player.id);
      const json = JSON.stringify(view);
      expect(view.seats.every((seat) => seat.ready === false)).toBe(true);
      expect(json).not.toContain("nightReadyIds");
      expect(json).not.toContain("nightPendingPicks");
      expect(json).not.toMatch(/waiting on/i);
      expect(json).not.toMatch(/\d+\/\d+ submitted/);
      if (player.id !== actor.id) {
        expect(view.you.nightPick).toBeNull();
      }
    }

    const host = hostView(next, "TEST");
    expect(host.seats.every((seat) => seat.ready === false)).toBe(true);
    expect(JSON.stringify(host)).not.toContain("nightReadyIds");
  });
});

describe("anonymous night extra time", () => {
  it("adds 5 seconds to the shared night timer", () => {
    const state = start();
    const endsAt = state.nightStepEndsAt!;
    const living = state.players.find((player) => player.alive)!;
    const next = applyAction(state, { kind: "player", playerId: living.id }, { type: "nightExtend" });
    expect(next.nightStepEndsAt).toBe(endsAt + 5_000);
    expect(next.nightExtendMs).toBe(5_000);
    expect(playerView(next, living.id).timer.endsAt).toBe(endsAt + 5_000);
  });

  it("caps extra time at +10 seconds per night and one request per player", () => {
    const state = start();
    const living = state.players.filter((player) => player.alive);
    const first = applyAction(state, { kind: "player", playerId: living[0]!.id }, { type: "nightExtend" });
    expect(() =>
      applyAction(first, { kind: "player", playerId: living[0]!.id }, { type: "nightExtend" }),
    ).toThrow("cannot be extended");

    const second = applyAction(first, { kind: "player", playerId: living[1]!.id }, { type: "nightExtend" });
    expect(second.nightExtendMs).toBe(10_000);
    expect(() =>
      applyAction(second, { kind: "player", playerId: living[2]!.id }, { type: "nightExtend" }),
    ).toThrow("cannot be extended");
    expect(playerView(second, living[2]!.id).you.canExtendNight).toBe(false);
  });

  it("never leaks who requested extra time in player views, journals, or public logs", () => {
    const state = start();
    const requester = state.players[0]!;
    const next = applyAction(state, { kind: "player", playerId: requester.id }, { type: "nightExtend" });

    for (const player of next.players) {
      const view = playerView(next, player.id);
      const json = JSON.stringify(view);
      expect(json).not.toContain("nightExtendIds");
      expect(json).not.toContain("nightExtendMs");
      expect(view.publicLog.some((entry) => /extra time|\+5s|extended/i.test(entry.text))).toBe(false);
      expect(view.you.journal.some((entry) => /extra time|\+5s|extended/i.test(entry.text))).toBe(false);
      if (player.id !== requester.id) {
        expect(view.you.canExtendNight).toBe(true);
      } else {
        expect(view.you.canExtendNight).toBe(false);
      }
    }
  });
});
