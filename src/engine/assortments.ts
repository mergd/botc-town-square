import { ratingOf } from "./elo";
import { pickWeighted, shuffle } from "./rng";
import type { DeckAssortmentId, GameState, RoleId, ScriptId } from "./types";

export interface DeckAssortment {
  id: DeckAssortmentId;
  label: string;
  weight: number;
  townsfolk: RoleId[];
  outsiders: RoleId[];
  minions: RoleId[];
  demons: RoleId[];
}

export const ASSORTMENT_AFFINITY = 2.35;

const TB_ASSORTMENTS: DeckAssortment[] = [
  {
    id: "classic",
    label: "Classic Balanced",
    weight: 52,
    townsfolk: [
      "washerwoman",
      "librarian",
      "investigator",
      "chef",
      "empath",
      "fortuneteller",
      "undertaker",
      "monk",
      "ravenkeeper",
      "soldier",
      "mayor",
    ],
    outsiders: ["butler", "drunk", "recluse", "saint"],
    minions: ["poisoner", "spy", "scarletwoman", "baron"],
    demons: ["imp"],
  },
  {
    id: "information",
    label: "Information Puzzle",
    weight: 18,
    townsfolk: [
      "washerwoman",
      "librarian",
      "investigator",
      "chef",
      "empath",
      "fortuneteller",
      "undertaker",
      "ravenkeeper",
    ],
    outsiders: ["drunk", "recluse"],
    minions: ["poisoner", "spy"],
    demons: ["imp"],
  },
  {
    id: "paranoia",
    label: "Paranoia & Misdirection",
    weight: 16,
    townsfolk: ["investigator", "chef", "empath", "fortuneteller", "virgin", "ravenkeeper", "undertaker"],
    outsiders: ["drunk", "recluse"],
    minions: ["poisoner", "spy", "baron"],
    demons: ["imp"],
  },
  {
    id: "highstakes",
    label: "High Stakes & Chaos",
    weight: 14,
    townsfolk: ["slayer", "virgin", "mayor", "monk", "soldier", "undertaker"],
    outsiders: ["saint", "butler"],
    minions: ["scarletwoman", "baron", "spy"],
    demons: ["imp"],
  },
];

const BMR_ASSORTMENTS: DeckAssortment[] = [
  {
    id: "classic",
    label: "Classic Balanced",
    weight: 52,
    townsfolk: [
      "grandmother",
      "chambermaid",
      "sailor",
      "innkeeper",
      "tealady",
      "fool",
      "exorcist",
      "gossip",
      "professor",
    ],
    outsiders: ["goon", "lunatic", "tinker", "moonchild"],
    minions: ["godfather", "devilsadvocate", "assassin", "mastermind"],
    demons: ["zombuul", "pukka", "shabaloth", "po"],
  },
  {
    id: "information",
    label: "Information Puzzle",
    weight: 18,
    townsfolk: ["grandmother", "chambermaid", "gossip", "minstrel", "courtier", "exorcist"],
    outsiders: ["lunatic", "tinker"],
    minions: ["mastermind", "godfather"],
    demons: ["zombuul", "pukka"],
  },
  {
    id: "paranoia",
    label: "Paranoia & Misdirection",
    weight: 16,
    townsfolk: ["chambermaid", "grandmother", "sailor", "fool", "courtier", "minstrel"],
    outsiders: ["lunatic", "goon"],
    minions: ["mastermind", "devilsadvocate"],
    demons: ["zombuul", "pukka"],
  },
  {
    id: "highstakes",
    label: "High Stakes & Chaos",
    weight: 14,
    townsfolk: ["sailor", "innkeeper", "gambler", "tealady", "fool", "professor", "pacifist", "exorcist"],
    outsiders: ["goon", "moonchild", "tinker"],
    minions: ["assassin", "godfather", "devilsadvocate"],
    demons: ["shabaloth", "po"],
  },
];

const SNV_ASSORTMENTS: DeckAssortment[] = [
  {
    id: "classic",
    label: "Classic Balanced",
    weight: 52,
    townsfolk: [
      "clockmaker",
      "dreamer",
      "flowergirl",
      "towncrier",
      "oracle",
      "seamstress",
      "artist",
      "sage",
      "mathematician",
    ],
    outsiders: ["mutant", "sweetheart", "barber", "klutz"],
    minions: ["eviltwin", "witch", "cerenovus", "pithag"],
    demons: ["fanggu", "vigormortis", "nodashii", "vortox"],
  },
  {
    id: "information",
    label: "Information Puzzle",
    weight: 18,
    townsfolk: [
      "clockmaker",
      "dreamer",
      "mathematician",
      "flowergirl",
      "towncrier",
      "oracle",
      "savant",
      "seamstress",
      "sage",
    ],
    outsiders: ["sweetheart", "mutant"],
    minions: ["eviltwin", "pithag"],
    demons: ["vortox", "nodashii"],
  },
  {
    id: "paranoia",
    label: "Paranoia & Misdirection",
    weight: 16,
    townsfolk: ["dreamer", "mathematician", "snakecharmer", "philosopher", "artist", "savant"],
    outsiders: ["mutant", "sweetheart"],
    minions: ["cerenovus", "eviltwin", "witch"],
    demons: ["vortox", "nodashii", "fanggu"],
  },
  {
    id: "highstakes",
    label: "High Stakes & Chaos",
    weight: 14,
    townsfolk: ["snakecharmer", "sage", "juggler", "artist", "philosopher", "seamstress"],
    outsiders: ["klutz", "barber"],
    minions: ["witch", "pithag", "cerenovus"],
    demons: ["fanggu", "vigormortis"],
  },
];

export const DECK_ASSORTMENTS: Record<ScriptId, DeckAssortment[]> = {
  tb: TB_ASSORTMENTS,
  bmr: BMR_ASSORTMENTS,
  snv: SNV_ASSORTMENTS,
};

export function assortmentsFor(scriptId: ScriptId): DeckAssortment[] {
  return DECK_ASSORTMENTS[scriptId];
}

export function assortmentById(scriptId: ScriptId, id: DeckAssortmentId): DeckAssortment {
  const found = assortmentsFor(scriptId).find((assortment) => assortment.id === id);
  if (!found) {
    throw new Error(`Unknown assortment ${id} for ${scriptId}`);
  }
  return found;
}

export function lobbyAverageElo(
  playerIds: string[],
  ratings?: Record<string, number> | null,
): number {
  if (playerIds.length === 0) return 1000;
  const sum = playerIds.reduce((total, id) => total + ratingOf(ratings, id), 0);
  return sum / playerIds.length;
}

export function assortmentWeight(assortment: DeckAssortment, averageElo: number): number {
  let weight = assortment.weight;
  if (averageElo >= 1180) {
    if (assortment.id === "information") weight += 3;
    if (assortment.id === "paranoia") weight += 2;
    if (assortment.id === "classic") weight -= 2;
  } else if (averageElo <= 900) {
    if (assortment.id === "classic") weight += 4;
    if (assortment.id === "highstakes") weight += 1;
  }
  return Math.max(1, weight);
}

export function pickDeckAssortment(
  state: GameState,
  scriptId: ScriptId,
  ratings?: Record<string, number> | null,
  playerIds: string[] = [],
): DeckAssortment {
  const catalog = assortmentsFor(scriptId);
  const averageElo = lobbyAverageElo(playerIds, ratings);
  return pickWeighted(state, catalog, (assortment) => assortmentWeight(assortment, averageElo));
}

export function pickAssortedRoles(
  state: GameState,
  pool: RoleId[],
  count: number,
  preferred: readonly RoleId[],
  affinity = ASSORTMENT_AFFINITY,
): RoleId[] {
  if (count <= 0) return [];
  if (count >= pool.length) return shuffle(state, pool);
  const preferredSet = new Set(preferred);
  const remaining = [...pool];
  const picked: RoleId[] = [];
  while (picked.length < count && remaining.length > 0) {
    const choice = pickWeighted(state, remaining, (role) => (preferredSet.has(role) ? affinity : 1));
    picked.push(choice);
    const index = remaining.indexOf(choice);
    remaining.splice(index, 1);
  }
  return picked;
}

export function assortmentPreferredRoles(assortment: DeckAssortment): RoleId[] {
  return [...assortment.townsfolk, ...assortment.outsiders, ...assortment.minions, ...assortment.demons];
}

export function assortmentFit(bag: RoleId[], assortment: DeckAssortment): number {
  if (bag.length === 0) return 1;
  const preferred = new Set(assortmentPreferredRoles(assortment));
  return bag.filter((role) => preferred.has(role)).length / bag.length;
}
