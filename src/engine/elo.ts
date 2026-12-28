import { pickWeighted, shuffle } from "./rng";
import { ROLES } from "./roles";
import type { GameState, RoleId } from "./types";

export const BASE_ELO = 1000;
export const ELO_ASSIGNMENT_SAMPLES = 16;
export const ELO_ASSIGNMENT_TEMPERATURE = 1.2;

export function ratingOf(ratings: Record<string, number> | null | undefined, playerId: string): number {
  const value = ratings?.[playerId];
  return typeof value === "number" && Number.isFinite(value) ? value : BASE_ELO;
}

export function ratingsAreUniform(
  playerIds: string[],
  ratings?: Record<string, number> | null,
): boolean {
  if (playerIds.length === 0) return true;
  const first = ratingOf(ratings, playerIds[0]!);
  return playerIds.every((id) => ratingOf(ratings, id) === first);
}

export function teamEloAverages(
  playerIds: string[],
  roles: RoleId[],
  ratings?: Record<string, number> | null,
): { goodAvg: number; evilAvg: number; delta: number } {
  let goodSum = 0;
  let evilSum = 0;
  let goodCount = 0;
  let evilCount = 0;
  for (let i = 0; i < playerIds.length; i += 1) {
    const elo = ratingOf(ratings, playerIds[i]!);
    if (ROLES[roles[i]!].alignment === "evil") {
      evilSum += elo;
      evilCount += 1;
    } else {
      goodSum += elo;
      goodCount += 1;
    }
  }
  const goodAvg = goodCount > 0 ? goodSum / goodCount : BASE_ELO;
  const evilAvg = evilCount > 0 ? evilSum / evilCount : BASE_ELO;
  return { goodAvg, evilAvg, delta: evilAvg - goodAvg };
}

export function assignBagToSeats(
  state: GameState,
  playerIds: string[],
  bag: RoleId[],
  ratings?: Record<string, number> | null,
): RoleId[] {
  if (ratingsAreUniform(playerIds, ratings)) {
    return shuffle(state, bag);
  }

  const elos = playerIds.map((id) => ratingOf(ratings, id));
  const minElo = Math.min(...elos);
  const maxElo = Math.max(...elos);
  const span = Math.max(1, maxElo - minElo);

  const samples: { roles: RoleId[]; score: number }[] = [];
  for (let i = 0; i < ELO_ASSIGNMENT_SAMPLES; i += 1) {
    const roles = shuffle(state, bag);
    samples.push({
      roles,
      score: assignmentScore(roles, elos, span),
    });
  }

  const best = Math.max(...samples.map((sample) => sample.score));
  return pickWeighted(
    state,
    samples,
    (sample) => Math.exp((sample.score - best) / ELO_ASSIGNMENT_TEMPERATURE),
  ).roles;
}

function assignmentScore(roles: RoleId[], elos: number[], span: number): number {
  let goodSum = 0;
  let evilSum = 0;
  let goodCount = 0;
  let evilCount = 0;
  for (let i = 0; i < roles.length; i += 1) {
    const elo = elos[i]!;
    if (ROLES[roles[i]!].alignment === "evil") {
      evilSum += elo;
      evilCount += 1;
    } else {
      goodSum += elo;
      goodCount += 1;
    }
  }
  const goodAvg = goodCount > 0 ? goodSum / goodCount : BASE_ELO;
  const evilAvg = evilCount > 0 ? evilSum / evilCount : BASE_ELO;
  const skew = Math.abs(evilAvg - goodAvg);
  const extremeFloor = Math.max(40, span * 0.25);
  const extreme = Math.max(0, skew - extremeFloor);
  return -extreme / Math.max(35, span * 0.25);
}

export function eloHandicapFromDelta(eloDelta: number): number {
  return Math.max(-0.22, Math.min(0.22, -eloDelta / 200));
}
