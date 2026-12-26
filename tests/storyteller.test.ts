import { describe, expect, it } from "vitest";
import {
  assortmentById,
  assortmentFit,
  assortmentsFor,
} from "../src/engine/assortments";
import { DEFAULT_SETTINGS, newGame, startGame } from "../src/engine/engine";
import { BASE_ELO, ratingsAreUniform, teamEloAverages } from "../src/engine/elo";
import { beginNight, killPlayer } from "../src/engine/night";
import { registersAsRole, shownCharacter } from "../src/engine/registration";
import { DISTRIBUTION, ROLES } from "../src/engine/roles";
import { getScript, SCRIPT_LIST } from "../src/engine/scripts";
import { adjustedDistribution, dealRoles } from "../src/engine/setup";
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
import type { DeckAssortmentId, GameState, RoleId, ScriptId } from "../src/engine/types";
import { hostView, playerView, publicView } from "../src/engine/view";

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

function bagRoles(state: GameState): RoleId[] {
  return state.players.map((player) => player.role);
}

function outsiderDeltaFor(scriptId: ScriptId, bag: RoleId[], count: number, skipOutsiders = false): number {
  if (skipOutsiders) return 0;
  const script = getScript(scriptId);
  let outsiderDelta = 0;
  for (const role of bag) {
    const mod = script.outsiderModifiers[role];
    if (typeof mod === "number") outsiderDelta += mod;
    else if (mod === "pm1") {
      outsiderDelta += DISTRIBUTION[count]!.outsiders < script.outsiders.length ? 1 : -1;
    }
  }
  return outsiderDelta;
}

function expectLegalBag(state: GameState, scriptId: ScriptId): void {
  const script = getScript(scriptId);
  const bag = bagRoles(state);
  const allowed = new Set([...script.townsfolk, ...script.outsiders, ...script.minions, ...script.demons]);
  expect(new Set(bag).size).toBe(bag.length);
  for (const role of bag) expect(allowed.has(role)).toBe(true);

  const skipOutsiders = Boolean(state.settings.skipOutsiders);
  const dist = adjustedDistribution(
    bag.length,
    false,
    skipOutsiders,
    outsiderDeltaFor(scriptId, bag, bag.length, skipOutsiders),
    script.outsiders.length,
  );
  expect(bag.filter((role) => ROLES[role].type === "townsfolk")).toHaveLength(dist.townsfolk);
  expect(bag.filter((role) => ROLES[role].type === "outsider")).toHaveLength(dist.outsiders);
  expect(bag.filter((role) => ROLES[role].type === "minion")).toHaveLength(dist.minions);
  expect(bag.filter((role) => ROLES[role].type === "demon")).toHaveLength(dist.demons);
}

describe("Storyteller bag setup", () => {
  for (const script of SCRIPT_LIST) {
    it(`deals balanced Townsfolk bags, playable bluffs, and legal setup on ${script.id}`, () => {
      for (const count of [7, 10, 13]) {
        for (let seed = 1; seed <= 24; seed += 1) {
          const state = start(script.id, count, seed * 17 + count);
          const townsfolk = townsfolkInPlay(state);
          expectLegalBag(state, script.id);
          expect(state.storyteller?.assortmentId).toBeTruthy();
          expect(state.storyteller?.assortmentLabel).toBeTruthy();
          if (state.storyteller?.assortmentId === "classic") {
            expect(townsfolkBagIsBalanced(townsfolk)).toBe(true);
          }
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
    expect(a.storyteller?.assortmentId).toBe(b.storyteller?.assortmentId);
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

  it("keeps role assignment strongly random even with wide ELO gaps", () => {
    const seats = makeSeats(8);
    const ratings: Record<string, number> = {};
    seats.forEach((seat, index) => {
      ratings[seat.id] = index < 4 ? 1480 : 760;
    });

    const games = 180;
    const evilCounts = Object.fromEntries(seats.map((seat) => [seat.id, 0]));
    const roleSets = Object.fromEntries(seats.map((seat) => [seat.id, new Set<RoleId>()]));
    const evilSets = new Set<string>();
    const bags = new Set<string>();
    let highEvilSeats = 0;
    let evilSeats = 0;
    let stackedHighEvil = 0;
    let mixedEvil = 0;
    const deltas: number[] = [];

    for (let seed = 1; seed <= games; seed += 1) {
      const state = start("tb", 8, seed * 19, ratings);
      const elo = teamEloAverages(
        state.players.map((player) => player.id),
        state.players.map((player) => player.role),
        ratings,
      );
      deltas.push(Math.abs(elo.delta));
      bags.add(bagRoles(state).slice().sort().join(","));
      const evil = state.players.filter((player) => ROLES[player.role].alignment === "evil");
      evilSets.add(
        evil
          .map((player) => player.id)
          .sort()
          .join(","),
      );
      for (const player of state.players) {
        roleSets[player.id]!.add(player.role);
        if (ROLES[player.role].alignment === "evil") {
          evilCounts[player.id]! += 1;
          evilSeats += 1;
          if (ratings[player.id]! > 1200) highEvilSeats += 1;
        }
      }
      const highEvil = evil.filter((player) => ratings[player.id]! > 1200).length;
      if (highEvil > 0 && highEvil < evil.length) mixedEvil += 1;
      if (highEvil === evil.length) stackedHighEvil += 1;
      expect(state.storyteller?.eloDelta).toBeCloseTo(elo.delta, 5);
    }

    const highEvilRate = highEvilSeats / evilSeats;
    const avgSkew = deltas.reduce((sum, value) => sum + value, 0) / deltas.length;
    expect(highEvilRate).toBeGreaterThan(0.38);
    expect(highEvilRate).toBeLessThan(0.62);
    expect(avgSkew).toBeGreaterThan(90);
    expect(evilSets.size).toBeGreaterThan(16);
    expect(bags.size).toBeGreaterThan(40);
    expect(mixedEvil).toBeGreaterThan(40);
    expect(stackedHighEvil).toBeGreaterThan(12);
    for (const seat of seats) {
      expect(evilCounts[seat.id]).toBeGreaterThan(12);
      expect(evilCounts[seat.id]).toBeLessThan(games * 0.5);
      expect(roleSets[seat.id]!.size).toBeGreaterThan(6);
    }
  });

  it("still lets every seat draw Evil or a given Townsfolk across seeds", () => {
    const seats = makeSeats(7);
    const ratings: Record<string, number> = {};
    seats.forEach((seat, index) => {
      ratings[seat.id] = 820 + index * 110;
    });

    const evilBySeat = Object.fromEntries(seats.map((seat) => [seat.id, 0]));
    const washerwomanBySeat = Object.fromEntries(seats.map((seat) => [seat.id, 0]));
    for (let seed = 1; seed <= 220; seed += 1) {
      const state = start("tb", 7, seed * 11, ratings);
      for (const player of state.players) {
        if (ROLES[player.role].alignment === "evil") evilBySeat[player.id]! += 1;
        if (player.role === "washerwoman") washerwomanBySeat[player.id]! += 1;
      }
    }
    for (const seat of seats) {
      expect(evilBySeat[seat.id]).toBeGreaterThan(20);
      expect(washerwomanBySeat[seat.id]).toBeGreaterThan(0);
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

describe("Deck assortment biasing", () => {
  for (const script of SCRIPT_LIST) {
    it(`deals valid cohesive bags for every assortment on ${script.id}`, () => {
      const seen = new Set<DeckAssortmentId>();
      const bagsByAssortment = new Map<DeckAssortmentId, Set<string>>();
      const fitByAssortment = new Map<DeckAssortmentId, number[]>();

      for (const count of [7, 10, 13]) {
        for (let seed = 1; seed <= 48; seed += 1) {
          const state = start(script.id, count, seed * 23 + count * 9);
          expectLegalBag(state, script.id);
          const assortmentId = state.storyteller?.assortmentId;
          const assortmentLabel = state.storyteller?.assortmentLabel;
          expect(assortmentId).toBeTruthy();
          expect(assortmentLabel).toBe(assortmentById(script.id, assortmentId!).label);
          seen.add(assortmentId!);

          const bag = bagRoles(state);
          const assortment = assortmentById(script.id, assortmentId!);
          const fits = fitByAssortment.get(assortmentId!) ?? [];
          fits.push(assortmentFit(bag, assortment));
          fitByAssortment.set(assortmentId!, fits);
          const bagSet = bagsByAssortment.get(assortmentId!) ?? new Set<string>();
          bagSet.add(bag.slice().sort().join(","));
          bagsByAssortment.set(assortmentId!, bagSet);

          if (assortmentId === "classic") {
            expect(townsfolkBagIsBalanced(townsfolkInPlay(state))).toBe(true);
          }
        }
      }

      expect(seen.size).toBeGreaterThan(1);
      expect(seen.has("classic")).toBe(true);
      for (const assortment of assortmentsFor(script.id)) {
        const fits = fitByAssortment.get(assortment.id) ?? [];
        if (fits.length === 0) continue;
        const avgFit = fits.reduce((sum, value) => sum + value, 0) / fits.length;
        expect(avgFit).toBeGreaterThan(0.42);
        expect((bagsByAssortment.get(assortment.id) ?? new Set()).size).toBeGreaterThan(1);
      }

      const informationFits = fitByAssortment.get("information") ?? [];
      if (informationFits.length > 0) {
        const avgInfoFit = informationFits.reduce((sum, value) => sum + value, 0) / informationFits.length;
        expect(avgInfoFit).toBeGreaterThan(0.5);
      }
    });
  }

  it("picks Classic Balanced most often while still rotating thematic assortments", () => {
    const counts: Record<DeckAssortmentId, number> = {
      classic: 0,
      information: 0,
      paranoia: 0,
      highstakes: 0,
    };
    const games = 160;
    for (let seed = 1; seed <= games; seed += 1) {
      const state = start("snv", 9, seed * 5);
      counts[state.storyteller!.assortmentId!] += 1;
    }
    expect(counts.classic).toBeGreaterThan(counts.information);
    expect(counts.classic).toBeGreaterThan(counts.paranoia);
    expect(counts.classic).toBeGreaterThan(counts.highstakes);
    expect(counts.classic).toBeGreaterThan(games * 0.32);
    expect(counts.classic).toBeLessThan(games * 0.78);
    expect(counts.information + counts.paranoia + counts.highstakes).toBeGreaterThan(games * 0.22);
  });

  it("keeps the chosen assortment private to Storyteller state", () => {
    const state = start("tb", 8, 91);
    const label = state.storyteller?.assortmentLabel;
    const id = state.storyteller?.assortmentId;
    expect(label).toBeTruthy();
    expect(id).toBeTruthy();

    const publicJson = JSON.stringify(publicView(state));
    const hostJson = JSON.stringify(hostView(state, "ABCD"));
    expect(publicJson).not.toContain(label!);
    expect(hostJson).not.toContain(label!);
    expect(publicJson).not.toContain("assortment");
    expect(hostJson).not.toContain("assortment");

    for (const player of state.players) {
      const viewJson = JSON.stringify(playerView(state, player.id));
      expect(viewJson).not.toContain(label!);
      expect(viewJson).not.toContain("assortment");
      if (player.alive) {
        expect(viewJson).not.toContain(`"assortmentId"`);
      }
    }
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
