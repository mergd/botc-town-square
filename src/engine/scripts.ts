import type { NightStepId, RoleId, ScriptId } from "./types";

export type DayActionKind = "slayer";

export interface ScriptDef {
  id: ScriptId;
  name: string;
  shortName: string;
  tagline: string;
  gameplayTip: string;
  townsfolk: RoleId[];
  outsiders: RoleId[];
  minions: RoleId[];
  demons: RoleId[];
  /** Roles excluded when Teensyville mode is active (<=6 players or toggled on). */
  teensyBannedRoles: RoleId[];
  /** Roles excluded when Skip Outsiders is enabled. */
  skipOutsiderExcludedRoles: RoleId[];
  /** Setup outsider-count adjustments driven by dealt roles. */
  outsiderModifiers: Partial<Record<RoleId, number | "pm1">>;
  /** Public day-action buttons enabled by this script. */
  dayActions: DayActionKind[];
  /** Whether dead players may be nominated (e.g. Bad Moon Rising for Zombuul). */
  allowDeadNominations?: boolean;
  /** Roles whose Night 1 effect must resolve before Night 1 info roles read state. */
  firstNightBarrierRoles: RoleId[];
  firstNightWaves: NightStepId[][];
  otherNightWaves: NightStepId[][];
}

export const SCRIPTS: Record<ScriptId, ScriptDef> = {
  tb: {
    id: "tb",
    name: "Trouble Brewing",
    shortName: "TB",
    tagline: "Classic deception — ideal for every group, from newcomers to veterans.",
    gameplayTip: "Info & poison. Watch for the Drunk, Recluse, and Scarlet Woman.",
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
      "virgin",
      "slayer",
      "soldier",
      "mayor",
    ],
    outsiders: ["butler", "drunk", "recluse", "saint"],
    minions: ["poisoner", "spy", "scarletwoman", "baron"],
    demons: ["imp"],
    teensyBannedRoles: ["scarletwoman"],
    skipOutsiderExcludedRoles: ["baron", "librarian"],
    outsiderModifiers: { baron: 2 },
    dayActions: ["slayer"],
    firstNightBarrierRoles: ["poisoner"],
    firstNightWaves: [
      ["poisoner", "minionInfo", "demonInfo", "butler"],
      ["spy", "washerwoman", "librarian", "investigator", "chef", "empath", "fortuneTeller"],
    ],
    otherNightWaves: [
      ["poisoner", "monk", "scarletWoman", "butler"],
      ["imp"],
      ["starPass", "ravenkeeper", "undertaker", "empath", "fortuneTeller", "spy"],
    ],
  },
  bmr: {
    id: "bmr",
    name: "Bad Moon Rising",
    shortName: "BMR",
    tagline: "Death, protection, and survival — deduce the Demon from who lives and dies.",
    gameplayTip: "Expect multi-kill nights, survived executions, and hidden survival (Zombuul, Fool, Devil's Advocate).",
    townsfolk: [
      "grandmother",
      "sailor",
      "chambermaid",
      "exorcist",
      "innkeeper",
      "gambler",
      "gossip",
      "courtier",
      "professor",
      "minstrel",
      "tealady",
      "pacifist",
      "fool",
    ],
    outsiders: ["goon", "lunatic", "tinker", "moonchild"],
    minions: ["godfather", "devilsadvocate", "assassin", "mastermind"],
    demons: ["zombuul", "pukka", "shabaloth", "po"],
    teensyBannedRoles: [],
    skipOutsiderExcludedRoles: ["godfather"],
    outsiderModifiers: { godfather: "pm1" },
    dayActions: [],
    allowDeadNominations: true,
    firstNightBarrierRoles: ["sailor", "courtier", "pukka"],
    firstNightWaves: [
      ["minionInfo", "demonInfo", "sailor", "courtier", "devilsAdvocate", "lunatic"],
      ["pukka", "godfather", "grandmother"],
      ["chambermaid"],
    ],
    otherNightWaves: [
      ["sailor", "courtier", "innkeeper", "devilsAdvocate", "exorcist", "lunatic"],
      ["gambler", "zombuul", "pukka", "shabaloth", "po", "assassin", "godfather"],
      ["professor", "chambermaid"],
    ],
  },
  snv: {
    id: "snv",
    name: "Sects & Violets",
    shortName: "S&V",
    tagline: "Wild information, madness, and shifting characters — nothing stays still.",
    gameplayTip: "Demons can move (Fang Gu, Snake Charmer), Evil Twin blocks Good wins, and Vortox flips Townsfolk info.",
    townsfolk: [
      "clockmaker",
      "dreamer",
      "snakecharmer",
      "mathematician",
      "flowergirl",
      "towncrier",
      "oracle",
      "savant",
      "seamstress",
      "philosopher",
      "artist",
      "juggler",
      "sage",
    ],
    outsiders: ["mutant", "sweetheart", "barber", "klutz"],
    minions: ["eviltwin", "witch", "cerenovus", "pithag"],
    demons: ["fanggu", "vigormortis", "nodashii", "vortox"],
    teensyBannedRoles: [],
    skipOutsiderExcludedRoles: [],
    outsiderModifiers: { fanggu: 1, vigormortis: -1 },
    dayActions: [],
    firstNightBarrierRoles: ["philosopher", "snakecharmer"],
    firstNightWaves: [
      ["minionInfo", "demonInfo", "philosopher", "snakeCharmer", "evilTwin", "witch", "cerenovus"],
      ["clockmaker", "dreamer", "seamstress", "mathematician"],
    ],
    otherNightWaves: [
      ["philosopher", "snakeCharmer", "witch", "cerenovus", "pitHag"],
      ["fangGu", "vigormortis", "noDashii", "vortox"],
      ["sage", "dreamer", "flowergirl", "townCrier", "oracle", "savant", "seamstress", "artist", "mathematician"],
    ],
  },
};

export const SCRIPT_LIST: ScriptDef[] = [SCRIPTS.tb, SCRIPTS.bmr, SCRIPTS.snv];

export function getScript(id?: ScriptId): ScriptDef {
  return (id && SCRIPTS[id]) || SCRIPTS.tb;
}
