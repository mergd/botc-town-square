import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, newGame, startGame } from "../src/engine/engine";
import { BASE_ELO, ratingsAreUniform, teamEloAverages } from "../src/engine/elo";
import { beginNight, killPlayer } from "../src/engine/night";
import { registersAsRole, shownCharacter } from "../src/engine/registration";
import { ROLES } from "../src/engine/roles";
import { getScript, SCRIPT_LIST } from "../src/engine/scripts";
import { dealRoles } from "../src/engine/setup";
import {
  falseFortuneTellerYes,
  gameBalanceScore,
  isAwkwardBluff,
  isInfoRole,
  mayorBounceChance,
  pickMayorBounceTarget,
  shouldShowTrueImpairedInfo,
  spyPersonaRole,
  spyRegistersAsGoodChance,
  townsfolkBagIsBalanced,
} from "../src/engine/storyteller";
import type { GameState, RoleId, ScriptId } from "../src/engine/types";

function makeSeats(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    isBot: false,
  }));
}

function start(
  scriptId: ScriptId,
  count: number,
  seed: number,
  ratings?: Record<string, number>,
): GameState {
  return startGame(newGame({ ...DEFAULT_SETTINGS, scriptId }, seed), makeSeats(count), {
    seed,
    ratings,
  });
}

function townsfolkInPlay(state: GameState): RoleId[] {
  return state.players.filter((player) => ROLES[player.role].type === "townsfolk").map((player) => player.role);
}

describe("Storyteller bag setup", () => {
  for (const script of SCRIPT_LIST) {
    it(`deals balanced Townsfolk bags, playable bluffs, and legal setup on ${script.id}`, () => {
      for (const count of [7, 10, 13]) {
        for (let seed = 1; seed <= 24; seed += 1) {
          const state = start(script.id, count, seed * 17 + count);
          const townsfolk = townsfolkInPlay(state);
          expect(townsfolkBagIsBalanced(townsfolk)).toBe(true);
          expect(state.demonBluffs).toHaveLength(3);
          expect(new Set(state.demonBluffs).size).toBe(3);
          const inPlay = new Set(state.players.map((player) => player.role));
          for (const bluff of state.demonBluffs) {
            expect(inPlay.has(bluff)).toBe(false);
            expect(ROLES[bluff].alignment).toBe("good");
          }
          const awkward = state.demonBluffs.filter(isAwkwardBluff).length;
          expect(awkward).toBeLessThan(3);
          expect(state.demonBluffs.some(isInfoRole) || state.demonBluffs.some((role) => !isAwkwardBluff(role))).toBe(
            true,
          );

          const drunk = state.players.find((player) => player.role === "drunk");
          if (drunk) {
            expect(ROLES[drunk.believedRole].type).toBe("townsfolk");
            expect(inPlay.has(drunk.believedRole)).toBe(false);
            expect(["virgin", "slayer", "soldier"]).not.toContain(drunk.believedRole);
          }

          if (state.players.some((player) => player.role === "fortuneteller")) {
            expect(state.redHerringId).toBeTruthy();
            const herring = state.players.find((player) => player.id === state.redHerringId)!;
            expect(ROLES[herring.role].alignment).toBe("good");
            const betterTownsfolk = state.players.filter(
              (player) =>
                ROLES[player.role].type === "townsfolk" &&
                player.role !== "virgin" &&
                player.role !== "slayer",
            );
            if (betterTownsfolk.length > 0) {
              expect(["recluse", "saint", "virgin", "slayer"]).not.toContain(herring.role);
              expect(ROLES[herring.role].type).toBe("townsfolk");
            }
          }

          expect(state.storyteller?.frameTargetId).toBeTruthy();
          expect(state.storyteller?.spyPersonaRoleId).toBeTruthy();
        }
      }
    });
  }

  it("is deterministic for the same seed and ratings", () => {
    const ratings = Object.fromEntries(makeSeats(8).map((seat, i) => [seat.id, 900 + i * 40]));
    const a = start("tb", 8, 4242, ratings);
    const b = start("tb", 8, 4242, ratings);
    expect(a.players.map((player) => player.role)).toEqual(b.players.map((player) => player.role));
    expect(a.demonBluffs).toEqual(b.demonBluffs);
    expect(a.redHerringId).toBe(b.redHerringId);
    expect(a.storyteller).toEqual(b.storyteller);
  });
});

describe("World-consistent impaired information", () => {
  it("occasionally gives true impaired info and otherwise stays legally formatted", () => {
    let trueCount = 0;
    let falseCount = 0;
    for (let seed = 1; seed <= 80; seed += 1) {
      const probe = start("tb", 8, seed);
      probe.rngSeed = seed * 99;
      if (shouldShowTrueImpairedInfo(probe)) trueCount += 1;
      else falseCount += 1;
    }
    expect(trueCount).toBeGreaterThan(8);
    expect(falseCount).toBeGreaterThan(40);
    expect(trueCount / 80).toBeGreaterThan(0.12);
    expect(trueCount / 80).toBeLessThan(0.38);
  });

  it("frames Fortune Teller pings onto the Storyteller frame target", () => {
    const state = start("tb", 8, 77);
    const framed = state.players.find((player) => player.id === state.storyteller?.frameTargetId)!;
    const demon = state.players.find((player) => ROLES[player.role].type === "demon")!;
    const other = state.players.find((player) => player.id !== framed.id && player.id !== demon.id)!;
    expect(falseFortuneTellerYes(state, [framed, other])).toBe(true);
    expect(falseFortuneTellerYes(state, [demon, other])).toBe(false);
  });

  it("keeps a consistent Spy persona across repeated role checks", () => {
    let checked = 0;
    for (let seed = 1; seed <= 60 && checked < 8; seed += 1) {
      const state = start("tb", 10, seed * 13);
      const spy = state.players.find((player) => player.role === "spy");
      if (!spy) continue;
      const persona = spyPersonaRole(state);
      expect(ROLES[persona].alignment).toBe("good");
      const seen = new Set<RoleId>();
      for (let i = 0; i < 20; i += 1) {
        const shown = shownCharacter(state, spy, "undertaker");
        if (shown !== "spy") seen.add(shown);
      }
      expect(seen.size).toBeLessThanOrEqual(1);
      if (seen.size === 1) expect([...seen][0]).toBe(persona);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("produces Night 1 info that never names the info role itself", () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const state = start("tb", 8, seed * 31);
      for (const player of state.players) {
        const prompt = state.nightPrompts[player.id];
        if (
          prompt?.kind === "info" &&
          (prompt.title === "Washerwoman" || prompt.title === "Librarian" || prompt.title === "Investigator")
        ) {
          expect(prompt.body).not.toContain(player.name);
          expect(prompt.body.length).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe("Game-state-aware pacing", () => {
  it("never bounces a Mayor kill onto the Demon and prefers bounce when Evil is behind", () => {
    const state = start("tb", 8, 21);
    const mayor = state.players[0]!;
    const demon = state.players.find((player) => player.role === "imp")!;
    mayor.role = "mayor";
    mayor.believedRole = "mayor";
    for (const player of state.players) {
      if (player.id !== demon.id && player.id !== mayor.id) {
        player.role = "chef";
        player.believedRole = "chef";
      }
    }
    state.players[1]!.role = "empath";
    state.players[1]!.believedRole = "empath";

    for (let i = 0; i < 40; i += 1) {
      state.rngSeed = 1000 + i;
      const target = pickMayorBounceTarget(state, mayor, demon);
      expect(target).toBeTruthy();
      expect(target!.id).not.toBe(demon.id);
      expect(ROLES[target!.role].type).not.toBe("demon");
    }

    const even = mayorBounceChance(state);
    demon.alive = false;
    const evilBehind = mayorBounceChance(state);
    demon.alive = true;
    for (const player of state.players.filter((player) => ROLES[player.role].alignment === "good").slice(0, 4)) {
      player.alive = false;
    }
    const goodBehind = mayorBounceChance(state);
    expect(evilBehind).toBeGreaterThan(goodBehind);
    expect(even).toBeGreaterThan(0.2);
  });

  it("reassigns the frame target after the framed player dies", () => {
    const state = start("snv", 8, 64);
    const framedId = state.storyteller!.frameTargetId!;
    const framed = state.players.find((player) => player.id === framedId)!;
    killPlayer(state, framed, "night");
    expect(state.storyteller?.frameTargetId).not.toBe(framedId);
    const next = state.players.find((player) => player.id === state.storyteller?.frameTargetId);
    expect(next?.alive).toBe(true);
  });

  it("scales Spy and Recluse registration with game balance while remaining stochastic", () => {
    const state = start("tb", 9, 18);
    const spy = state.players.find((player) => player.role === "spy") ?? state.players[0]!;
    spy.role = "spy";
    const recluse = state.players.find((player) => player.role !== "spy" && ROLES[player.role].alignment === "good")!;
    recluse.role = "recluse";

    const evenSpy = spyRegistersAsGoodChance(state);
    const evilPlayers = state.players.filter((player) => ROLES[player.role].alignment === "evil");
    for (const player of evilPlayers) player.alive = false;
    state.players.find((player) => ROLES[player.role].type === "demon")!.alive = true;
    const evilBehindSpy = spyRegistersAsGoodChance(state);
    for (const player of evilPlayers) player.alive = true;
    for (const player of state.players.filter((player) => ROLES[player.role].alignment === "good").slice(0, 5)) {
      player.alive = false;
    }
    const goodBehindSpy = spyRegistersAsGoodChance(state);
    expect(evilBehindSpy).toBeGreaterThan(goodBehindSpy);
    expect(evenSpy).toBeGreaterThan(0.5);

    let recluseEvil = 0;
    for (let i = 0; i < 40; i += 1) {
      state.rngSeed = 50 + i;
      if (registersAsRole(state, recluse, "undertaker") !== "recluse") recluseEvil += 1;
    }
    expect(recluseEvil).toBeGreaterThan(0);
    expect(recluseEvil).toBeLessThan(40);
  });
});

describe("ELO-balanced assignment and pacing", () => {
  it("defaults missing ratings to the 1000 baseline and stays uniform when ratings match", () => {
    const seats = makeSeats(8);
    expect(ratingsAreUniform(seats.map((seat) => seat.id), undefined)).toBe(true);
    expect(ratingsAreUniform(seats.map((seat) => seat.id), Object.fromEntries(seats.map((seat) => [seat.id, BASE_ELO])))).toBe(
      true,
    );

    const a = start("tb", 8, 1234);
    const b = start(
      "tb",
      8,
      1234,
      Object.fromEntries(seats.map((seat) => [seat.id, BASE_ELO])),
    );
    expect(a.players.map((player) => player.role)).toEqual(b.players.map((player) => player.role));
    expect(a.storyteller?.eloDelta).toBe(0);
  });

  it("reduces extreme Evil/Good ELO skew without making teams predictable", () => {
    const seats = makeSeats(8);
    const ratings: Record<string, number> = {};
    seats.forEach((seat, index) => {
      ratings[seat.id] = index < 4 ? 1450 : 820;
    });

    const deltas: number[] = [];
    const evilSets = new Set<string>();
    let mixedEvil = 0;
    let stackedHighEvil = 0;
    for (let seed = 1; seed <= 70; seed += 1) {
      const state = start("tb", 8, seed * 19, ratings);
      const elo = teamEloAverages(
        state.players.map((player) => player.id),
        state.players.map((player) => player.role),
        ratings,
      );
      deltas.push(Math.abs(elo.delta));
      const evil = state.players.filter((player) => ROLES[player.role].alignment === "evil");
      evilSets.add(
        evil
          .map((player) => player.id)
          .sort()
          .join(","),
      );
      const highEvil = evil.filter((player) => ratings[player.id]! > 1200).length;
      if (highEvil > 0 && highEvil < evil.length) mixedEvil += 1;
      if (highEvil === evil.length) stackedHighEvil += 1;
      expect(state.storyteller?.eloDelta).toBeCloseTo(elo.delta, 5);
    }

    const avgSkew = deltas.reduce((sum, value) => sum + value, 0) / deltas.length;
    expect(avgSkew).toBeLessThan(280);
    expect(evilSets.size).toBeGreaterThan(8);
    expect(mixedEvil).toBeGreaterThan(10);
    expect(stackedHighEvil).toBeLessThan(50);
  });

  it("softly prefers complex roles for higher-ELO players", () => {
    const seats = makeSeats(9);
    const ratings: Record<string, number> = {};
    seats.forEach((seat, index) => {
      ratings[seat.id] = 800 + index * 80;
    });

    let demonElo = 0;
    let demonCount = 0;
    let lowRoleElo = 0;
    let lowRoleCount = 0;
    for (let seed = 1; seed <= 80; seed += 1) {
      const state = start("tb", 9, seed * 7, ratings);
      for (const player of state.players) {
        if (ROLES[player.role].type === "demon" || player.role === "spy" || player.role === "poisoner") {
          demonElo += ratings[player.id]!;
          demonCount += 1;
        }
        if (player.role === "soldier" || player.role === "butler" || player.role === "saint") {
          lowRoleElo += ratings[player.id]!;
          lowRoleCount += 1;
        }
      }
    }
    expect(demonCount).toBeGreaterThan(0);
    if (lowRoleCount > 0) {
      expect(demonElo / demonCount).toBeGreaterThan(lowRoleElo / lowRoleCount);
    }
  });

  it("nudges Storyteller pacing from the stored ELO handicap", () => {
    const underdog = start("tb", 8, 55);
    underdog.storyteller = {
      ...underdog.storyteller!,
      eloDelta: -240,
      evilAvgElo: 880,
      goodAvgElo: 1120,
    };
    const stacked = start("tb", 8, 55);
    stacked.storyteller = {
      ...stacked.storyteller!,
      eloDelta: 240,
      evilAvgElo: 1120,
      goodAvgElo: 880,
    };

    expect(gameBalanceScore(underdog)).toBeGreaterThan(gameBalanceScore(stacked));
    expect(spyRegistersAsGoodChance(underdog)).toBeGreaterThan(spyRegistersAsGoodChance(stacked));
    expect(mayorBounceChance(underdog)).toBeGreaterThanOrEqual(mayorBounceChance(stacked));
  });
});

describe("Setup helpers remain compatible", () => {
  it("dealRoles still returns a full bag for each supported script", () => {
    for (const scriptId of ["tb", "bmr", "snv"] as ScriptId[]) {
      const state = newGame({ ...DEFAULT_SETTINGS, scriptId }, 9);
      const dealt = dealRoles(state, makeSeats(8));
      expect(dealt.roles).toHaveLength(8);
      expect(dealt.bluffs.length).toBeGreaterThan(0);
      expect(getScript(scriptId).townsfolk.length).toBeGreaterThan(0);
    }
  });

  it("hydrates missing Storyteller state on Night start for older saves", () => {
    const state = start("tb", 7, 3);
    state.storyteller = null;
    state.phase = "dawn";
    beginNight(state);
    expect(state.storyteller?.frameTargetId).toBeTruthy();
  });
});
