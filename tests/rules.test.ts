import { describe, expect, it } from "vitest";
import { applyAction, DEFAULT_SETTINGS, newGame, startGame } from "../src/engine/engine";
import { isLegalNightTarget } from "../src/engine/helpers";
import { beginNight } from "../src/engine/night";
import { playerView } from "../src/engine/view";
import { demonAlive } from "../src/engine/win";
import type { GameState, RoleId, ScriptId } from "../src/engine/types";

function makeSeats(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    isBot: false,
  }));
}

function start(scriptId: ScriptId = "tb", count = 7, seed = 42): GameState {
  return startGame(newGame({ ...DEFAULT_SETTINGS, scriptId }, seed), makeSeats(count), { seed });
}

function skipNight(state: GameState): GameState {
  let next = state;
  let guard = 0;
  while (next.phase === "night" && guard < 25) {
    next = applyAction(next, { kind: "host" }, { type: "skipNightWait" });
    guard += 1;
  }
  return next;
}

function toDiscussion(state: GameState): GameState {
  let next = skipNight(state);
  if (next.phase === "dawn") {
    next = applyAction(next, { kind: "host" }, { type: "advancePhase" });
  }
  return next;
}

function toNominations(state: GameState): GameState {
  const day = toDiscussion(state);
  return applyAction(day, { kind: "host" }, { type: "openNominations" });
}

function assign(state: GameState, id: string, role: RoleId): void {
  const player = state.players.find((p) => p.id === id)!;
  player.role = role;
  player.believedRole = role;
  player.poisoned = false;
  player.drunk = false;
}

function toNightTwo(state: GameState): GameState {
  let next = toNominations(state);
  next = applyAction(next, { kind: "host" }, { type: "endDay" });
  if (next.phase === "execution") {
    next = applyAction(next, { kind: "host" }, { type: "advancePhase" });
  }
  return next;
}

function restartNightOne(state: GameState): GameState {
  state.nightNumber = 0;
  beginNight(state);
  return state;
}

function untilChoose(state: GameState, playerId: string): GameState {
  let next = state;
  let guard = 0;
  while (next.phase === "night" && next.nightPrompts[playerId]?.kind !== "choose" && guard < 20) {
    next = applyAction(next, { kind: "host" }, { type: "skipNightWait" });
    guard += 1;
  }
  return next;
}

describe("Slayer rules", () => {
  it("hides Public Slayer Claim on scripts without the Slayer", () => {
    for (const scriptId of ["bmr", "snv"] as ScriptId[]) {
      const state = toDiscussion(start(scriptId, 7, 11));
      expect(state.phase).toBe("discussion");
      for (const player of state.players) {
        expect(playerView(state, player.id).you.canUseSlayer).toBe(false);
      }
      expect(() =>
        applyAction(state, { kind: "player", playerId: state.players[0]!.id }, {
          type: "slayerShot",
          targetId: state.players[1]!.id,
        }),
      ).toThrow("not on this script");
    }
  });

  it("shows the Slayer claim on Trouble Brewing and rejects dead targets", () => {
    const state = toDiscussion(start("tb", 7, 19));
    const shooter = state.players[0]!;
    const dead = state.players[1]!;
    dead.alive = false;
    expect(playerView(state, shooter.id).you.canUseSlayer).toBe(true);
    expect(() =>
      applyAction(state, { kind: "player", playerId: shooter.id }, { type: "slayerShot", targetId: dead.id }),
    ).toThrow("living player");
  });

  it("drunk or poisoned Slayer shots miss even against the Demon", () => {
    for (const impair of ["drunk", "poisoned"] as const) {
      let state = toDiscussion(start("tb", 7, 23));
      const demon = state.players.find((p) => p.role === "imp")!;
      const slayer = state.players.find((p) => p.id !== demon.id)!;
      assign(state, slayer.id, "slayer");
      if (impair === "drunk") slayer.drunk = true;
      else slayer.poisoned = true;
      state = applyAction(state, { kind: "player", playerId: slayer.id }, {
        type: "slayerShot",
        targetId: demon.id,
      });
      expect(state.lastSlayerShot?.hit).toBe(false);
      expect(state.players.find((p) => p.id === demon.id)?.alive).toBe(true);
    }
  });
});

describe("Drunk and poisoned ability checks", () => {
  it("Virgin ability is spent on the first nomination even when drunk, and does not execute", () => {
    let state = toNominations(start("tb", 7, 31));
    const virgin = state.players[0]!;
    const nominator = state.players[1]!;
    assign(state, virgin.id, "virgin");
    assign(state, nominator.id, "chef");
    virgin.drunk = true;
    state = applyAction(state, { kind: "player", playerId: nominator.id }, {
      type: "nominate",
      targetId: virgin.id,
    });
    expect(state.players.find((p) => p.id === virgin.id)?.virginAbilityUsed).toBe(true);
    expect(state.players.find((p) => p.id === nominator.id)?.alive).toBe(true);
    expect(state.phase).toBe("voting");
  });

  it("a drunk Butler may vote Yes even if their master has not voted", () => {
    let state = toNominations(start("tb", 7, 37));
    const butler = state.players[0]!;
    const master = state.players[1]!;
    const nominee = state.players[2]!;
    assign(state, butler.id, "butler");
    assign(state, nominee.id, "chef");
    butler.masterId = master.id;
    butler.drunk = true;
    state = applyAction(state, { kind: "player", playerId: state.players[3]!.id }, {
      type: "nominate",
      targetId: nominee.id,
    });
    expect(playerView(state, butler.id).you.canVoteYes).toBe(true);
    state = applyAction(state, { kind: "player", playerId: butler.id }, { type: "vote", yes: true });
    expect(state.players.find((p) => p.id === butler.id)?.currentVote).toBe(true);
  });
});

describe("Nomination and ghost votes", () => {
  it("dead players cannot nominate", () => {
    const state = toNominations(start("tb", 7, 41));
    const dead = state.players[0]!;
    dead.alive = false;
    expect(() =>
      applyAction(state, { kind: "player", playerId: dead.id }, {
        type: "nominate",
        targetId: state.players[1]!.id,
      }),
    ).toThrow("Dead players cannot nominate");
  });

  it("spends a ghost vote only when a dead player votes Yes", () => {
    let state = toNominations(start("tb", 7, 43));
    for (const player of state.players) {
      if (player.role !== "imp") assign(state, player.id, "chef");
    }
    const ghost = state.players.find((p) => p.role !== "imp")!;
    ghost.alive = false;
    ghost.ghostVoteAvailable = true;
    const living = state.players.filter((p) => p.alive);
    state = applyAction(state, { kind: "player", playerId: living[0]!.id }, {
      type: "nominate",
      targetId: living[1]!.id,
    });
    state = applyAction(state, { kind: "player", playerId: ghost.id }, { type: "vote", yes: false });
    expect(state.players.find((p) => p.id === ghost.id)?.ghostVoteAvailable).toBe(true);
  });

  it("requires ceil(alive/2) Yes votes to go on the block", () => {
    const state = toNominations(start("tb", 7, 47));
    expect(playerView(state, state.players[0]!.id).voteThreshold).toBe(4);
  });
});

describe("Night targeting legality", () => {
  it("filters dead seats unless the prompt allows them", () => {
    expect(
      isLegalNightTarget({ allowDead: false }, "a", { id: "b", alive: false }),
    ).toBe(false);
    expect(
      isLegalNightTarget({ allowDead: true }, "a", { id: "b", alive: false }),
    ).toBe(true);
    expect(
      isLegalNightTarget({ allowSelf: false }, "a", { id: "a", alive: true }),
    ).toBe(false);
  });

  it("Monk and Butler cannot choose themselves", () => {
    const day = toDiscussion(start("tb", 7, 53));
    assign(day, day.players[0]!.id, "monk");
    assign(day, day.players[1]!.id, "butler");
    const state = toNightTwo(day);
    const monk = state.players[0]!;
    const butler = state.players[1]!;
    expect(state.nightPrompts[monk.id]?.kind).toBe("choose");
    expect(state.nightPrompts[butler.id]?.kind).toBe("choose");
    expect(() =>
      applyAction(state, { kind: "player", playerId: monk.id }, { type: "nightChoose", targetIds: [monk.id] }),
    ).toThrow("cannot be chosen");
    expect(() =>
      applyAction(state, { kind: "player", playerId: butler.id }, { type: "nightChoose", targetIds: [butler.id] }),
    ).toThrow("cannot be chosen");
  });

  it("Fortune Teller may choose a dead player, Chambermaid may not", () => {
    const tbDay = toDiscussion(start("tb", 7, 59));
    assign(tbDay, tbDay.players[0]!.id, "fortuneteller");
    let tb = untilChoose(toNightTwo(tbDay), tbDay.players[0]!.id);
    const ft = tb.players[0]!;
    const dead = tb.players[1]!;
    dead.alive = false;
    const other = tb.players[2]!;
    expect(tb.nightPrompts[ft.id]?.kind).toBe("choose");
    expect(tb.nightPrompts[ft.id]?.allowDead).toBe(true);
    tb = applyAction(tb, { kind: "player", playerId: ft.id }, {
      type: "nightChoose",
      targetIds: [dead.id, other.id],
    });
    expect(tb.nightActions.fortuneTellerPicks).toEqual([dead.id, other.id]);

    const bmr = start("bmr", 7, 61);
    assign(bmr, bmr.players[0]!.id, "chambermaid");
    restartNightOne(bmr);
    const chambermaid = bmr.players[0]!;
    const ready = untilChoose(bmr, chambermaid.id);
    const corpse = ready.players[1]!;
    corpse.alive = false;
    const living = ready.players[2]!;
    expect(ready.nightPrompts[chambermaid.id]?.kind).toBe("choose");
    expect(ready.nightPrompts[chambermaid.id]?.allowDead).toBeFalsy();
    expect(() =>
      applyAction(ready, { kind: "player", playerId: chambermaid.id }, {
        type: "nightChoose",
        targetIds: [corpse.id, living.id],
      }),
    ).toThrow("cannot be chosen");
  });

  it("Sailor, Snake Charmer, and Devil's Advocate must choose living players", () => {
    const bmr = start("bmr", 8, 67);
    assign(bmr, bmr.players[0]!.id, "sailor");
    assign(bmr, bmr.players[1]!.id, "devilsadvocate");
    restartNightOne(bmr);
    const sailor = bmr.players[0]!;
    const corpse = bmr.players[2]!;
    corpse.alive = false;
    expect(bmr.nightPrompts[sailor.id]?.kind).toBe("choose");
    expect(() =>
      applyAction(bmr, { kind: "player", playerId: sailor.id }, { type: "nightChoose", targetIds: [corpse.id] }),
    ).toThrow("cannot be chosen");
    const day = toDiscussion(bmr);
    assign(day, day.players[1]!.id, "devilsadvocate");
    const nightTwo = untilChoose(toNightTwo(day), day.players[1]!.id);
    const da = nightTwo.players[1]!;
    const daCorpse = nightTwo.players[2]!;
    daCorpse.alive = false;
    expect(nightTwo.nightPrompts[da.id]?.kind).toBe("choose");
    expect(() =>
      applyAction(nightTwo, { kind: "player", playerId: da.id }, { type: "nightChoose", targetIds: [daCorpse.id] }),
    ).toThrow("cannot be chosen");

    const snv = start("snv", 8, 71);
    assign(snv, snv.players[0]!.id, "snakecharmer");
    restartNightOne(snv);
    const charmer = snv.players[0]!;
    const snvDead = snv.players[1]!;
    snvDead.alive = false;
    expect(snv.nightPrompts[charmer.id]?.kind).toBe("choose");
    expect(() =>
      applyAction(snv, { kind: "player", playerId: charmer.id }, {
        type: "nightChoose",
        targetIds: [snvDead.id],
      }),
    ).toThrow("cannot be chosen");
  });
});

describe("Death, drunkenness, and demon edge cases", () => {
  it("Zombuul registers as dead after the first death but still counts as the living Demon", () => {
    let state = toNominations(start("bmr", 7, 73));
    const zombuul = state.players.find((p) => p.role === "zombuul") ?? state.players[0]!;
    assign(state, zombuul.id, "zombuul");
    for (const player of state.players) {
      if (player.id !== zombuul.id && player.role !== "zombuul") assign(state, player.id, "sailor");
    }
    state = applyAction(state, { kind: "player", playerId: state.players.find((p) => p.id !== zombuul.id)!.id }, {
      type: "nominate",
      targetId: zombuul.id,
    });
    for (const player of state.players.filter((p) => p.alive)) {
      state = applyAction(state, { kind: "player", playerId: player.id }, { type: "vote", yes: true });
    }
    state = applyAction(state, { kind: "host" }, { type: "endDay" });
    const after = state.players.find((p) => p.id === zombuul.id)!;
    expect(after.alive).toBe(false);
    expect(after.zombuulFakeDead).toBe(true);
    expect(demonAlive(state)).toBe(true);
    expect(state.winner).toBeNull();
  });

  it("keeps Sweetheart drunkenness after the next night begins", () => {
    let state = toDiscussion(start("snv", 7, 79));
    const sweetheart = state.players[0]!;
    assign(state, sweetheart.id, "sweetheart");
    sweetheart.alive = false;
    const victim = state.players[1]!;
    victim.drunk = true;
    state.sweetheartDrunkId = victim.id;
    state = applyAction(state, { kind: "host" }, { type: "endDay" });
    if (state.phase === "execution") {
      state = applyAction(state, { kind: "host" }, { type: "advancePhase" });
    }
    expect(state.players.find((p) => p.id === victim.id)?.drunk).toBe(true);
  });

  it("keeps Minstrel drunkenness through the following night", () => {
    let state = toNominations(start("bmr", 7, 83));
    const minstrel = state.players[0]!;
    const minion = state.players[1]!;
    assign(state, minstrel.id, "minstrel");
    assign(state, minion.id, "godfather");
    for (const player of state.players) {
      if (player.id !== minstrel.id && player.id !== minion.id && ROLES_SAFE(player.role)) {
        assign(state, player.id, "sailor");
      }
    }
    state = applyAction(state, { kind: "player", playerId: minstrel.id }, { type: "nominate", targetId: minion.id });
    for (const player of state.players.filter((p) => p.alive)) {
      if (state.phase !== "voting") break;
      state = applyAction(state, { kind: "player", playerId: player.id }, { type: "vote", yes: true });
    }
    if (state.phase === "nominations") {
      state = applyAction(state, { kind: "host" }, { type: "endDay" });
    }
    expect(state.minstrelDrunkDay || state.players.some((p) => p.id !== minion.id && p.drunk)).toBe(true);
    if (state.phase === "execution") {
      state = applyAction(state, { kind: "host" }, { type: "advancePhase" });
    }
    if (state.phase === "night") {
      expect(state.players.find((p) => p.id === minstrel.id)?.drunk).toBe(true);
    }
  });
});

function ROLES_SAFE(role: RoleId): boolean {
  return role !== "zombuul" && role !== "pukka" && role !== "shabaloth" && role !== "po";
}
