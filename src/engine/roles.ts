import type { Alignment, RoleDef, RoleId, RoleType } from "./types";

export const ROLES: Record<RoleId, RoleDef> = {
  washerwoman: {
    id: "washerwoman",
    name: "Washerwoman",
    type: "townsfolk",
    alignment: "good",
    ability: "You start knowing that 1 of 2 players is a particular Townsfolk.",
  },
  librarian: {
    id: "librarian",
    name: "Librarian",
    type: "townsfolk",
    alignment: "good",
    ability:
      "You start knowing that 1 of 2 players is a particular Outsider. (Or that zero are in play.)",
  },
  investigator: {
    id: "investigator",
    name: "Investigator",
    type: "townsfolk",
    alignment: "good",
    ability: "You start knowing that 1 of 2 players is a particular Minion.",
  },
  chef: {
    id: "chef",
    name: "Chef",
    type: "townsfolk",
    alignment: "good",
    ability: "You start knowing how many pairs of evil players there are.",
  },
  empath: {
    id: "empath",
    name: "Empath",
    type: "townsfolk",
    alignment: "good",
    ability: "Each night, you learn how many of your 2 alive neighbours are evil.",
  },
  fortuneteller: {
    id: "fortuneteller",
    name: "Fortune Teller",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Each night, choose 2 players: you learn if either is a Demon. There is a good player that registers as a Demon to you.",
  },
  undertaker: {
    id: "undertaker",
    name: "Undertaker",
    type: "townsfolk",
    alignment: "good",
    ability: "Each night*, you learn which character died by execution today.",
  },
  monk: {
    id: "monk",
    name: "Monk",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Each night*, choose a player (not yourself): they are safe from the Demon tonight.",
  },
  ravenkeeper: {
    id: "ravenkeeper",
    name: "Ravenkeeper",
    type: "townsfolk",
    alignment: "good",
    ability:
      "If you die at night, you are woken to choose a player: you learn their character.",
  },
  virgin: {
    id: "virgin",
    name: "Virgin",
    type: "townsfolk",
    alignment: "good",
    ability:
      "The 1st time you are nominated, if the nominator is a Townsfolk, they are executed immediately.",
  },
  slayer: {
    id: "slayer",
    name: "Slayer",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Once per game, during the day, publicly choose a player: if they are the Demon, they die.",
  },
  soldier: {
    id: "soldier",
    name: "Soldier",
    type: "townsfolk",
    alignment: "good",
    ability: "You are safe from the Demon.",
  },
  mayor: {
    id: "mayor",
    name: "Mayor",
    type: "townsfolk",
    alignment: "good",
    ability:
      "If only 3 players live & no execution occurs, your team wins. If you die at night, another player might die instead.",
  },
  butler: {
    id: "butler",
    name: "Butler",
    type: "outsider",
    alignment: "good",
    ability:
      "Each night, choose a player (not yourself): tomorrow, you may only vote if they are voting too.",
  },
  drunk: {
    id: "drunk",
    name: "Drunk",
    type: "outsider",
    alignment: "good",
    ability:
      "You do not know you are the Drunk. You think you are a Townsfolk character, but you are not.",
  },
  recluse: {
    id: "recluse",
    name: "Recluse",
    type: "outsider",
    alignment: "good",
    ability: "You might register as evil & as a Minion or Demon, even if dead.",
  },
  saint: {
    id: "saint",
    name: "Saint",
    type: "outsider",
    alignment: "good",
    ability: "If you die by execution, your team loses.",
  },
  poisoner: {
    id: "poisoner",
    name: "Poisoner",
    type: "minion",
    alignment: "evil",
    ability: "Each night, choose a player: they are poisoned tonight and tomorrow day.",
  },
  spy: {
    id: "spy",
    name: "Spy",
    type: "minion",
    alignment: "evil",
    ability:
      "Each night, you see the Grimoire. You might register as good & as a Townsfolk or Outsider, even if dead.",
  },
  scarletwoman: {
    id: "scarletwoman",
    name: "Scarlet Woman",
    type: "minion",
    alignment: "evil",
    ability:
      "If there are 5 or more players alive & the Demon dies, you become the Demon.",
  },
  baron: {
    id: "baron",
    name: "Baron",
    type: "minion",
    alignment: "evil",
    ability: "There are extra Outsiders in play. [+2 Outsiders]",
  },
  imp: {
    id: "imp",
    name: "Imp",
    type: "demon",
    alignment: "evil",
    ability:
      "Each night*, choose a player: they die. If you kill yourself this way, a Minion becomes the Imp.",
  },

  // ── Bad Moon Rising ────────────────────────────────────────────────────────
  grandmother: {
    id: "grandmother",
    name: "Grandmother",
    type: "townsfolk",
    alignment: "good",
    ability:
      "You start knowing a good player & their character. If the Demon kills them, you die too.",
  },
  sailor: {
    id: "sailor",
    name: "Sailor",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Each night, choose an alive player: either you or they is drunk until dusk. You can't die.",
  },
  chambermaid: {
    id: "chambermaid",
    name: "Chambermaid",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Each night, choose 2 alive players (not yourself): you learn how many woke tonight due to their ability.",
  },
  exorcist: {
    id: "exorcist",
    name: "Exorcist",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Each night*, choose a player (different to last night): the Demon, if chosen, learns who you are then doesn't wake tonight.",
  },
  innkeeper: {
    id: "innkeeper",
    name: "Innkeeper",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Each night*, choose 2 players: they can't die tonight, but 1 is drunk until dusk.",
  },
  gambler: {
    id: "gambler",
    name: "Gambler",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Each night*, choose a player: if they are evil, you die.",
  },
  gossip: {
    id: "gossip",
    name: "Gossip",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Each day, you may make a public statement. Tonight, if it was true, a player dies.",
  },
  courtier: {
    id: "courtier",
    name: "Courtier",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Once per game, at night, choose a player: they are drunk for 3 nights & 3 days.",
  },
  professor: {
    id: "professor",
    name: "Professor",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Once per game, at night*, choose a dead player: if they are a Townsfolk, they are resurrected.",
  },
  minstrel: {
    id: "minstrel",
    name: "Minstrel",
    type: "townsfolk",
    alignment: "good",
    ability:
      "When a Minion dies by execution, all other players (except Travellers) are drunk until dusk tomorrow.",
  },
  tealady: {
    id: "tealady",
    name: "Tea Lady",
    type: "townsfolk",
    alignment: "good",
    ability: "If both your alive neighbours are good, they can't die.",
  },
  pacifist: {
    id: "pacifist",
    name: "Pacifist",
    type: "townsfolk",
    alignment: "good",
    ability: "Executed good players might not die.",
  },
  fool: {
    id: "fool",
    name: "Fool",
    type: "townsfolk",
    alignment: "good",
    ability: "The first time you die, you don't.",
  },
  goon: {
    id: "goon",
    name: "Goon",
    type: "outsider",
    alignment: "good",
    ability:
      "Each night, the 1st player to choose you with their ability is drunk until dusk. You become their alignment.",
  },
  lunatic: {
    id: "lunatic",
    name: "Lunatic",
    type: "outsider",
    alignment: "good",
    ability:
      "You think you are a Demon, but you are not. The Demon knows who you are & who you choose at night.",
  },
  tinker: {
    id: "tinker",
    name: "Tinker",
    type: "outsider",
    alignment: "good",
    ability: "You might die at any time.",
  },
  moonchild: {
    id: "moonchild",
    name: "Moonchild",
    type: "outsider",
    alignment: "good",
    ability:
      "When you learn that you died, publicly choose 1 alive player. Tonight, if it was a good player, they die.",
  },
  godfather: {
    id: "godfather",
    name: "Godfather",
    type: "minion",
    alignment: "evil",
    ability:
      "You start knowing which Outsiders are in play. If 1 died today, choose a player tonight: they die. [-1 or +1 Outsider]",
  },
  devilsadvocate: {
    id: "devilsadvocate",
    name: "Devil's Advocate",
    type: "minion",
    alignment: "evil",
    ability:
      "Each night, choose a living player (different to last night): if executed tomorrow, they don't die.",
  },
  assassin: {
    id: "assassin",
    name: "Assassin",
    type: "minion",
    alignment: "evil",
    ability:
      "Once per game, at night*, choose a player: they die, even if for some reason they could not.",
  },
  mastermind: {
    id: "mastermind",
    name: "Mastermind",
    type: "minion",
    alignment: "evil",
    ability:
      "If the Demon dies by execution (ending the game), play for 1 more day. If a player is then executed, their team loses.",
  },
  zombuul: {
    id: "zombuul",
    name: "Zombuul",
    type: "demon",
    alignment: "evil",
    ability:
      "Each night*, if no-one died today, choose a player: they die. The 1st time you die, you live but register as dead.",
  },
  pukka: {
    id: "pukka",
    name: "Pukka",
    type: "demon",
    alignment: "evil",
    ability:
      "Each night, choose a player: they are poisoned. The previously poisoned player dies then becomes healthy.",
  },
  shabaloth: {
    id: "shabaloth",
    name: "Shabaloth",
    type: "demon",
    alignment: "evil",
    ability:
      "Each night*, choose 2 players: they die. A dead player you chose last night might be regurgitated.",
  },
  po: {
    id: "po",
    name: "Po",
    type: "demon",
    alignment: "evil",
    ability:
      "Each night*, you may choose a player: they die. If your last choice was no-one, choose 3 players tonight.",
  },

  // ── Sects & Violets ────────────────────────────────────────────────────────
  clockmaker: {
    id: "clockmaker",
    name: "Clockmaker",
    type: "townsfolk",
    alignment: "good",
    ability: "You start knowing how many steps from the Demon to its nearest Minion.",
  },
  dreamer: {
    id: "dreamer",
    name: "Dreamer",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Each night, choose a player (not yourself or Travellers): you learn 1 good & 1 evil character, 1 of which is correct.",
  },
  snakecharmer: {
    id: "snakecharmer",
    name: "Snake Charmer",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Each night, choose an alive player: a chosen Demon swaps characters & alignments with you & is then poisoned.",
  },
  mathematician: {
    id: "mathematician",
    name: "Mathematician",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Each night, you learn how many players' abilities worked abnormally (since dawn) due to another character's ability.",
  },
  flowergirl: {
    id: "flowergirl",
    name: "Flowergirl",
    type: "townsfolk",
    alignment: "good",
    ability: "Each night*, you learn if a Demon voted today.",
  },
  towncrier: {
    id: "towncrier",
    name: "Town Crier",
    type: "townsfolk",
    alignment: "good",
    ability: "Each night*, you learn if a Minion nominated today.",
  },
  oracle: {
    id: "oracle",
    name: "Oracle",
    type: "townsfolk",
    alignment: "good",
    ability: "Each night*, you learn how many dead players are evil.",
  },
  savant: {
    id: "savant",
    name: "Savant",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Each night*, you learn 2 things: 1 is true and 1 is false.",
  },
  seamstress: {
    id: "seamstress",
    name: "Seamstress",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Once per game, at night, choose 2 players (not yourself): you learn if they are the same alignment.",
  },
  philosopher: {
    id: "philosopher",
    name: "Philosopher",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Once per game, at night, gain a random out-of-play good Townsfolk ability.",
  },
  artist: {
    id: "artist",
    name: "Artist",
    type: "townsfolk",
    alignment: "good",
    ability:
      "Once per game, at night*, choose a player to ask if they are evil.",
  },
  juggler: {
    id: "juggler",
    name: "Juggler",
    type: "townsfolk",
    alignment: "good",
    ability:
      "On your 1st day, publicly guess up to 5 players' characters. That night, you learn how many you got correct.",
  },
  sage: {
    id: "sage",
    name: "Sage",
    type: "townsfolk",
    alignment: "good",
    ability: "If the Demon kills you, you learn that it is 1 of 2 players.",
  },
  mutant: {
    id: "mutant",
    name: "Mutant",
    type: "outsider",
    alignment: "good",
    ability: "If you are 'mad' about being an Outsider, you might be executed.",
  },
  sweetheart: {
    id: "sweetheart",
    name: "Sweetheart",
    type: "outsider",
    alignment: "good",
    ability: "When you die, 1 player is drunk from now on.",
  },
  barber: {
    id: "barber",
    name: "Barber",
    type: "outsider",
    alignment: "good",
    ability: "If you died today or tonight, the Demon may choose 2 players (not another Demon) to swap characters.",
  },
  klutz: {
    id: "klutz",
    name: "Klutz",
    type: "outsider",
    alignment: "good",
    ability:
      "When you learn that you died, publicly choose 1 alive player: if they are evil, your team loses.",
  },
  eviltwin: {
    id: "eviltwin",
    name: "Evil Twin",
    type: "minion",
    alignment: "evil",
    ability:
      "You & an opposing player know each other. If the good player is executed, evil wins. Good can't win if you both live.",
  },
  witch: {
    id: "witch",
    name: "Witch",
    type: "minion",
    alignment: "evil",
    ability:
      "Each night, choose a player: if they nominate tomorrow, they die. If just 3 players live, you lose this ability.",
  },
  cerenovus: {
    id: "cerenovus",
    name: "Cerenovus",
    type: "minion",
    alignment: "evil",
    ability:
      "Each night, choose a player: tomorrow they are 'mad' that they are a different good character, or might be executed.",
  },
  pithag: {
    id: "pithag",
    name: "Pit-Hag",
    type: "minion",
    alignment: "evil",
    ability:
      "Each night*, choose a player: they transform into a different out-of-play character of the same alignment.",
  },
  fanggu: {
    id: "fanggu",
    name: "Fang Gu",
    type: "demon",
    alignment: "evil",
    ability:
      "Each night*, choose a player: they die. The 1st Outsider this kills becomes an evil Fang Gu & you die instead. [+1 Outsider]",
  },
  vigormortis: {
    id: "vigormortis",
    name: "Vigormortis",
    type: "demon",
    alignment: "evil",
    ability:
      "Each night*, choose a player: they die. Minions you kill keep their ability & poison 1 Townsfolk neighbour. [-1 Outsider]",
  },
  nodashii: {
    id: "nodashii",
    name: "No Dashii",
    type: "demon",
    alignment: "evil",
    ability:
      "Each night*, choose a player: they die. Your 2 Townsfolk neighbours are poisoned.",
  },
  vortox: {
    id: "vortox",
    name: "Vortox",
    type: "demon",
    alignment: "evil",
    ability:
      "Each night*, choose a player: they die. Townsfolk abilities yield false info. Each day, if no-one is executed, evil wins.",
  },
  scapegoat: {
    id: "scapegoat",
    name: "Scapegoat",
    type: "traveller",
    alignment: "good",
    ability: "If a player of your alignment is executed, you might be executed instead.",
  },
  gunslinger: {
    id: "gunslinger",
    name: "Gunslinger",
    type: "traveller",
    alignment: "good",
    ability: "Each day, after the 1st vote has been tallied, you may choose a player that voted: they die.",
  },
  bureaucrat: {
    id: "bureaucrat",
    name: "Bureaucrat",
    type: "traveller",
    alignment: "good",
    ability: "Each night, choose a player (not yourself): their vote counts as 3 votes tomorrow.",
  },
  thief: {
    id: "thief",
    name: "Thief",
    type: "traveller",
    alignment: "good",
    ability: "Each night, choose a player (not yourself): their vote counts negatively tomorrow.",
  },
  butcher: {
    id: "butcher",
    name: "Butcher",
    type: "traveller",
    alignment: "good",
    ability: "Each day, after the 1st execution, you may nominate again.",
  },
};

export const TRAVELLER_IDS: RoleId[] = ["scapegoat", "gunslinger", "bureaucrat", "thief", "butcher"];

export const ALL_ROLE_IDS = Object.keys(ROLES) as RoleId[];

export const TOWNSFOLK_IDS = ALL_ROLE_IDS.filter((id) => ROLES[id].type === "townsfolk");
export const OUTSIDER_IDS = ALL_ROLE_IDS.filter((id) => ROLES[id].type === "outsider");
export const MINION_IDS = ALL_ROLE_IDS.filter((id) => ROLES[id].type === "minion");
export const DEMON_IDS = ALL_ROLE_IDS.filter((id) => ROLES[id].type === "demon");
export const GOOD_ROLE_IDS = ALL_ROLE_IDS.filter((id) => ROLES[id].alignment === "good");

export const DISTRIBUTION: Record<
  number,
  { townsfolk: number; outsiders: number; minions: number; demons: number }
> = {
  5: { townsfolk: 3, outsiders: 0, minions: 1, demons: 1 },
  6: { townsfolk: 3, outsiders: 1, minions: 1, demons: 1 },
  7: { townsfolk: 5, outsiders: 0, minions: 1, demons: 1 },
  8: { townsfolk: 5, outsiders: 1, minions: 1, demons: 1 },
  9: { townsfolk: 5, outsiders: 2, minions: 1, demons: 1 },
  10: { townsfolk: 7, outsiders: 0, minions: 2, demons: 1 },
  11: { townsfolk: 7, outsiders: 1, minions: 2, demons: 1 },
  12: { townsfolk: 7, outsiders: 2, minions: 2, demons: 1 },
  13: { townsfolk: 9, outsiders: 0, minions: 3, demons: 1 },
  14: { townsfolk: 9, outsiders: 1, minions: 3, demons: 1 },
  15: { townsfolk: 9, outsiders: 2, minions: 3, demons: 1 },
};

export function roleName(id: RoleId): string {
  return ROLES[id].name;
}

export function roleType(id: RoleId): RoleType {
  return ROLES[id].type;
}

export function roleAlignment(id: RoleId): Alignment {
  return ROLES[id].alignment;
}

export function isGoodRole(id: RoleId): boolean {
  return ROLES[id].alignment === "good";
}

export const FIRST_NIGHT_ORDER: RoleId[] = [
  "poisoner",
  "spy",
  "washerwoman",
  "librarian",
  "investigator",
  "chef",
  "empath",
  "fortuneteller",
  "butler",
];

export const OTHER_NIGHT_ORDER: RoleId[] = [
  "poisoner",
  "monk",
  "spy",
  "scarletwoman",
  "imp",
  "ravenkeeper",
  "undertaker",
  "empath",
  "fortuneteller",
  "butler",
];
