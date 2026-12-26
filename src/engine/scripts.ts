import type { NightStepId, RoleId, ScriptId } from "./types";

export interface ScriptDef {
  id: ScriptId;
  name: string;
  shortName: string;
  tagline: string;
  townsfolk: RoleId[];
  outsiders: RoleId[];
  minions: RoleId[];
  demons: RoleId[];
  firstNightWaves: NightStepId[][];
  otherNightWaves: NightStepId[][];
}

export const SCRIPTS: Record<ScriptId, ScriptDef> = {
  tb: {
    id: "tb",
    name: "Trouble Brewing",
    shortName: "TB",
    tagline: "Classic deception — ideal for every group, from newcomers to veterans.",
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
    firstNightWaves: [
      ["minionInfo", "demonInfo", "poisoner", "butler"],
      ["washerwoman", "librarian", "investigator", "chef", "empath", "fortuneTeller", "spy"],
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
