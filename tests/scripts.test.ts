import { describe, expect, it } from "vitest";
import { applyAction, DEFAULT_SETTINGS, newGame, startGame } from "../src/engine/engine";
import { ROLES } from "../src/engine/roles";
import { getScript, SCRIPT_LIST } from "../src/engine/scripts";
import { createRoomRecord, lobbySnapshot, updateLobby } from "../src/server/store";
import type { ScriptId } from "../src/engine/types";

function makeSeats(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    isBot: false,
  }));
}

describe("Multi-script support (TB, BMR, S&V)", () => {
  it("defines valid role pools for all 3 base editions", () => {
    expect(SCRIPT_LIST.map((s) => s.id)).toEqual(["tb", "bmr", "snv"]);
    for (const script of SCRIPT_LIST) {
      const all = [...script.townsfolk, ...script.outsiders, ...script.minions, ...script.demons];
      expect(new Set(all).size).toBe(all.length);
      for (const id of all) {
        expect(ROLES[id]).toBeDefined();
      }
    }
  });

  for (const scriptId of ["tb", "bmr", "snv"] as ScriptId[]) {
    it(`deals and plays through Night 1 -> Day 1 -> Night 2 cleanly on ${scriptId}`, () => {
      const script = getScript(scriptId);
      const allowed = new Set([
        ...script.townsfolk,
        ...script.outsiders,
        ...script.minions,
        ...script.demons,
      ]);

      for (const count of [6, 10]) {
        for (const seed of [11, 29, 73]) {
          let state = startGame(
            newGame({ ...DEFAULT_SETTINGS, scriptId }, seed),
            makeSeats(count),
            { seed },
          );
          expect(state.players).toHaveLength(count);
          for (const p of state.players) {
            expect(allowed.has(p.role)).toBe(true);
          }

          // Advance Night 1 to Dawn
          let guard = 0;
          while (state.phase === "night" && guard < 20) {
            state = applyAction(state, { kind: "host" }, { type: "skipNightWait" });
            guard += 1;
          }
          expect(["dawn", "gameover"]).toContain(state.phase);
          if (state.phase === "gameover") continue;

          // Dawn -> Discussion -> Nominations -> End Day -> Execution -> Night 2
          state = applyAction(state, { kind: "host" }, { type: "advancePhase" });
          expect(state.phase).toBe("discussion");
          state = applyAction(state, { kind: "host" }, { type: "openNominations" });
          expect(state.phase).toBe("nominations");
          state = applyAction(state, { kind: "host" }, { type: "endDay" });
          if (state.phase === "gameover") continue;
          expect(state.phase).toBe("execution");
          state = applyAction(state, { kind: "host" }, { type: "advancePhase" });
          if (state.phase === "gameover") continue;
          expect(state.phase).toBe("night");
          expect(state.nightNumber).toBe(2);

          guard = 0;
          while (state.phase === "night" && guard < 20) {
            state = applyAction(state, { kind: "host" }, { type: "skipNightWait" });
            guard += 1;
          }
          expect(["dawn", "gameover"]).toContain(state.phase);
        }
      }
    });
  }

  it("never deals Scarlet Woman in Teensyville", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const state = startGame(
        newGame({ ...DEFAULT_SETTINGS, scriptId: "tb", teensyville: true }, seed),
        makeSeats(6),
        { seed },
      );
      expect(state.players.some((p) => p.role === "scarletwoman")).toBe(false);
    }
  });

  it("supports setting, trimming, and clearing lobby nicknames", () => {
    const room = createRoomRecord("ABCD");
    expect(lobbySnapshot(room).name).toBeNull();
    updateLobby(room, room.hostToken, { name: "  Friday Night Bluff  " });
    expect(lobbySnapshot(room).name).toBe("Friday Night Bluff");
    updateLobby(room, room.hostToken, { name: "   " });
    expect(lobbySnapshot(room).name).toBeNull();
  });

  it("auto-readies sleeping players so only active roles need to act at night", () => {
    const state = startGame(
      newGame({ ...DEFAULT_SETTINGS, scriptId: "tb" }, 42),
      makeSeats(8),
      { seed: 42 },
    );
    expect(state.phase).toBe("night");
    for (const p of state.players) {
      const prompt = state.nightPrompts[p.id];
      if (!prompt || prompt.kind === "sleep" || prompt.kind !== "choose") {
        expect(state.nightReadyIds).toContain(p.id);
      } else {
        expect(state.nightReadyIds).not.toContain(p.id);
      }
    }
  });

  it("supports adding/clearing QA bots, persisting scriptId, and auto-playing bot nights", () => {
    const room = createRoomRecord("BOTS");
    updateLobby(room, room.hostToken, { settings: { scriptId: "snv" }, addBots: 7 });
    expect(room.settings.scriptId).toBe("snv");
    expect(room.seats).toHaveLength(7);
    expect(room.seats.every((s) => s.isBot)).toBe(true);
    expect(lobbySnapshot(room).seats.every((s) => s.isBot)).toBe(true);

    // An all-bot game auto-resolves Night 1 straight to Dawn
    room.game = startGame(
      newGame(room.settings, 19),
      room.seats.map((s) => ({ id: s.id, name: s.name, isBot: Boolean(s.isBot) })),
      { seed: 19 },
    );
    expect(["dawn", "gameover"]).toContain(room.game.phase);

    // Clearing bots back in lobby works
    room.game.phase = "lobby";
    updateLobby(room, room.hostToken, { clearBots: true });
    expect(room.seats).toHaveLength(0);
  });

  it("triggers a new game once a majority of players vote for a new game after gameover", () => {
    const state = startGame(
      newGame({ ...DEFAULT_SETTINGS, scriptId: "tb" }, 55),
      makeSeats(5),
      { seed: 55 },
    );
    state.phase = "gameover";
    state.winner = "good";
    state.winReason = "The Demon is dead.";

    // 5 players -> threshold 3
    let next = applyAction(state, { kind: "player", playerId: "p1" }, { type: "voteNewGame" });
    expect(next.phase).toBe("gameover");
    expect(next.newGameVoteIds).toEqual(["p1"]);

    // Toggle off and back on
    next = applyAction(next, { kind: "player", playerId: "p1" }, { type: "voteNewGame" });
    expect(next.newGameVoteIds).toEqual([]);
    next = applyAction(next, { kind: "player", playerId: "p1" }, { type: "voteNewGame" });
    next = applyAction(next, { kind: "player", playerId: "p2" }, { type: "voteNewGame" });
    expect(next.phase).toBe("gameover");

    // 3rd vote hits majority -> starts fresh game
    next = applyAction(next, { kind: "player", playerId: "p3" }, { type: "voteNewGame" });
    expect(["night", "dawn"]).toContain(next.phase);
    expect(next.winner).toBeNull();
  });
});
