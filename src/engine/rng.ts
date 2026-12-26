export function nextSeed(seed: number): number {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
}

export function random(state: { rngSeed: number }): number {
  state.rngSeed = nextSeed(state.rngSeed);
  return state.rngSeed / 4294967296;
}

export function randInt(state: { rngSeed: number }, max: number): number {
  return Math.floor(random(state) * max);
}

export function pickOne<T>(state: { rngSeed: number }, items: T[]): T {
  if (items.length === 0) {
    throw new Error("Cannot pick from an empty list");
  }
  return items[randInt(state, items.length)]!;
}

export function shuffle<T>(state: { rngSeed: number }, items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randInt(state, i + 1);
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

export function chance(state: { rngSeed: number }, probability: number): boolean {
  return random(state) < probability;
}

export function pickWeighted<T>(
  state: { rngSeed: number },
  items: T[],
  weightOf: (item: T) => number,
): T {
  if (items.length === 0) {
    throw new Error("Cannot pick from an empty list");
  }
  const weights = items.map((item) => Math.max(0, weightOf(item)));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (total <= 0) return pickOne(state, items);
  let ticket = random(state) * total;
  for (let i = 0; i < items.length; i += 1) {
    ticket -= weights[i]!;
    if (ticket <= 0) return items[i]!;
  }
  return items[items.length - 1]!;
}

export function freshSeed(): number {
  return (Math.random() * 0xffffffff) >>> 0;
}
