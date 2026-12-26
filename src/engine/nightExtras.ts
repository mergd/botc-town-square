import {
  aliveNeighbours,
  findActingPlayer,
  isImpaired,
  livingPlayers,
  playerById,
  requirePlayer,
  seatedPlayers,
} from "./helpers";
import { addJournal } from "./log";
import { chance, pickOne, shuffle } from "./rng";
import { shownCharacter } from "./registration";
import { ROLES, roleName } from "./roles";
import { getScript } from "./scripts";
import {
  falseClockmakerDistance,
  falseDreamerRoles,
  falseNumericNudge,
  frameTarget,
  pickTownsfolkBluff,
  shouldShowTrueImpairedInfo,
} from "./storyteller";
import type { GameState, NightPrompt, NightStepId, Player, RoleId } from "./types";

function playerAlignment(player: Player): "good" | "evil" {
  return player.alignmentOverride ?? ROLES[player.role].alignment;
}

function isVortoxInPlay(state: GameState): boolean {
  return state.players.some((p) => p.alive && p.role === "vortox" && !isImpaired(p));
}

function townsfolkInfoIsTruthful(state: GameState, player: Player): boolean {
  if (ROLES[player.role].type === "townsfolk" && isVortoxInPlay(state)) return false;
  if (!isImpaired(player)) return true;
  return shouldShowTrueImpairedInfo(state);
}

function info(title: string, lines: string[]): NightPrompt {
  return { kind: "info", title, body: lines.join(" "), infoLines: lines };
}

function recordWoke(state: GameState, playerId: string) {
  state.nightActions.wokeTonightIds ??= [];
  if (!state.nightActions.wokeTonightIds.includes(playerId)) {
    state.nightActions.wokeTonightIds.push(playerId);
  }
}

function triggerGoonIfNeeded(state: GameState, actor: Player, target: Player): boolean {
  if (target.role !== "goon" || !target.alive || isImpaired(target)) return false;
  if (target.onceUsed) return false;
  target.onceUsed = true;
  actor.drunk = true;
  const actorAlign = playerAlignment(actor);
  target.alignmentOverride = actorAlign;
  state.anomalyCount = (state.anomalyCount ?? 0) + 1;
  addJournal(state, target.id, `Goon: Someone targeted you tonight. You are now ${actorAlign}.`);
  return true;
}

function canDieAtNight(state: GameState, target: Player, ignoreProtection = false): boolean {
  if (!target.alive) return false;
  if (ignoreProtection) return true;
  if (target.protected) return false;
  if (target.role === "soldier" && !isImpaired(target)) return false;
  if (target.role === "sailor" && !isImpaired(target)) return false;
  if (target.role === "fool" && !target.foolUsed && !isImpaired(target)) {
    target.foolUsed = true;
    return false;
  }
  const tl = state.players.find((p) => p.alive && p.role === "tealady" && !isImpaired(p));
  if (tl) {
    const nbrs = aliveNeighbours(state, tl);
    if (
      nbrs.length === 2 &&
      nbrs.some((n) => n.id === target.id) &&
      nbrs.every((n) => playerAlignment(n) === "good")
    ) {
      return false;
    }
  }
  return true;
}

function killNightTarget(
  state: GameState,
  target: Player,
  killFn: (s: GameState, p: Player, cause: "night") => void,
  fromDemon: boolean,
  ignoreProtection = false,
): boolean {
  if (!canDieAtNight(state, target, ignoreProtection)) return false;

  // Zombuul first death fakes death
  if (target.role === "zombuul" && !target.zombuulFakeDead && !isImpaired(target)) {
    target.zombuulFakeDead = true;
    killFn(state, target, "night");
    addJournal(state, target.id, "Zombuul: You appear dead to the town, but you still live.");
    return true;
  }

  killFn(state, target, "night");

  if (fromDemon) {
    state.nightActions.demonKilledIds ??= [];
    state.nightActions.demonKilledIds.push(target.id);
    // Grandmother dies too if Demon kills grandchild
    if (state.grandchildId === target.id) {
      const gm = state.players.find((p) => p.alive && p.role === "grandmother" && !isImpaired(p));
      if (gm) killFn(state, gm, "night");
    }
  }

  return true;
}

export function extraBeginNightReset(
  state: GameState,
  killFn: (s: GameState, p: Player, cause: "night") => void,
): void {
  state.demonVotedToday = false;
  state.minionNominatedToday = false;
  state.anomalyCount = 0;

  // Reset per-night drunk/goon flags (keep Courtier 3-night drunk if active)
  if ((state.courtierDrunkNights ?? 0) > 0) {
    state.courtierDrunkNights = (state.courtierDrunkNights ?? 1) - 1;
    if (state.courtierDrunkNights <= 0) state.courtierDrunkId = null;
  }

  const keepMinstrelDrunk = Boolean(state.minstrelDrunkDay);
  for (const p of state.players) {
    if (p.role === "goon") p.onceUsed = false;
    if (
      !keepMinstrelDrunk &&
      p.id !== state.courtierDrunkId &&
      p.id !== state.sweetheartDrunkId
    ) {
      if (p.role !== "drunk") p.drunk = false;
    }
  }
  if (keepMinstrelDrunk) {
    state.minstrelDrunkDay = false;
  }

  if (state.courtierDrunkId) {
    const cTarget = playerById(state, state.courtierDrunkId);
    if (cTarget) cTarget.drunk = true;
  }
  if (state.sweetheartDrunkId) {
    const sTarget = playerById(state, state.sweetheartDrunkId);
    if (sTarget) sTarget.drunk = true;
  }

  // Re-apply No Dashii permanent poison on 2 nearest Townsfolk neighbours
  const nd = state.players.find((p) => p.alive && p.role === "nodashii" && !isImpaired(p));
  if (nd) {
    const seats = seatedPlayers(state);
    const idx = seats.findIndex((p) => p.id === nd.id);
    for (const dir of [1, -1]) {
      for (let step = 1; step < seats.length; step += 1) {
        const cand = seats[(idx + dir * step + seats.length) % seats.length]!;
        if (ROLES[cand.role].type === "townsfolk") {
          cand.poisoned = true;
          break;
        }
      }
    }
  }

  for (const id of state.vigormortisPoisonIds ?? []) {
    const poisoned = playerById(state, id);
    if (poisoned) poisoned.poisoned = true;
  }

  // Pukka: previously poisoned player dies at night start (Night 2+)
  if (state.nightNumber > 1 && state.pukkaTargetId) {
    const prev = playerById(state, state.pukkaTargetId);
    state.pukkaTargetId = null;
    if (prev) {
      prev.poisoned = false;
      const pukka = state.players.find((p) => p.alive && p.role === "pukka");
      if (pukka && !isImpaired(pukka)) {
        killNightTarget(state, prev, killFn, true);
      }
    }
  }

  // Tinker: small chance (20%) to die on Night 2+
  if (state.nightNumber > 1) {
    const tinker = state.players.find((p) => p.alive && p.role === "tinker" && !isImpaired(p));
    if (tinker && chance(state, 0.2)) {
      killNightTarget(state, tinker, killFn, false);
    }
  }
}

export function extraStepIsRelevant(state: GameState, step: NightStepId): boolean {
  switch (step) {
    // BMR
    case "grandmother":
      return Boolean(findActingPlayer(state, "grandmother"));
    case "sailor":
      return Boolean(findActingPlayer(state, "sailor"));
    case "courtier": {
      const p = findActingPlayer(state, "courtier");
      return Boolean(p && !p.onceUsed);
    }
    case "godfather": {
      const gf = findActingPlayer(state, "godfather");
      if (!gf) return false;
      if (state.nightNumber === 1) return true;
      return (state.nightActions.diedTodayIds ?? []).some((id) => {
        const dead = playerById(state, id);
        return Boolean(dead && ROLES[dead.role].type === "outsider");
      });
    }
    case "devilsAdvocate":
      return Boolean(findActingPlayer(state, "devilsadvocate"));
    case "lunatic":
      return Boolean(findActingPlayer(state, "lunatic"));
    case "exorcist":
      return Boolean(findActingPlayer(state, "exorcist"));
    case "innkeeper":
      return Boolean(findActingPlayer(state, "innkeeper"));
    case "gambler":
      return Boolean(findActingPlayer(state, "gambler"));
    case "assassin": {
      const p = findActingPlayer(state, "assassin");
      return Boolean(p && !p.onceUsed);
    }
    case "professor": {
      const p = findActingPlayer(state, "professor");
      return Boolean(p && !p.onceUsed && state.players.some((x) => !x.alive));
    }
    case "chambermaid":
      return Boolean(findActingPlayer(state, "chambermaid"));
    case "zombuul": {
      const z = state.players.find((p) => p.role === "zombuul" && (p.alive || p.zombuulFakeDead));
      return Boolean(z && (state.nightActions.diedTodayIds ?? []).length === 0);
    }
    case "pukka":
      return Boolean(state.players.find((p) => p.alive && p.role === "pukka"));
    case "shabaloth":
      return Boolean(state.players.find((p) => p.alive && p.role === "shabaloth"));
    case "po":
      return Boolean(state.players.find((p) => p.alive && p.role === "po"));

    // S&V
    case "clockmaker":
      return Boolean(findActingPlayer(state, "clockmaker"));
    case "dreamer":
      return Boolean(findActingPlayer(state, "dreamer"));
    case "snakeCharmer":
      return Boolean(findActingPlayer(state, "snakecharmer"));
    case "mathematician":
      return Boolean(findActingPlayer(state, "mathematician"));
    case "flowergirl":
      return Boolean(findActingPlayer(state, "flowergirl"));
    case "townCrier":
      return Boolean(findActingPlayer(state, "towncrier"));
    case "oracle":
      return Boolean(findActingPlayer(state, "oracle"));
    case "savant":
      return Boolean(findActingPlayer(state, "savant"));
    case "seamstress": {
      const p = findActingPlayer(state, "seamstress");
      return Boolean(p && !p.onceUsed);
    }
    case "philosopher": {
      const p = findActingPlayer(state, "philosopher");
      return Boolean(p && !p.onceUsed);
    }
    case "artist": {
      const p = findActingPlayer(state, "artist");
      return Boolean(p && !p.onceUsed);
    }
    case "sage":
      return true; // checked dynamically when wave opens
    case "evilTwin":
      return Boolean(findActingPlayer(state, "eviltwin") && state.evilTwinGoodId);
    case "witch":
      return Boolean(findActingPlayer(state, "witch") && livingPlayers(state).length > 3);
    case "cerenovus":
      return Boolean(findActingPlayer(state, "cerenovus"));
    case "pitHag":
      return Boolean(findActingPlayer(state, "pithag"));
    case "fangGu":
      return Boolean(state.players.find((p) => p.alive && p.role === "fanggu"));
    case "vigormortis":
      return Boolean(state.players.find((p) => p.alive && p.role === "vigormortis"));
    case "noDashii":
      return Boolean(state.players.find((p) => p.alive && p.role === "nodashii"));
    case "vortox":
      return Boolean(state.players.find((p) => p.alive && p.role === "vortox"));
    default:
      return false;
  }
}

export function extraActorsForStep(state: GameState, step: NightStepId): Player[] {
  if (step === "evilTwin") {
    const et = findActingPlayer(state, "eviltwin");
    const gt = state.evilTwinGoodId ? playerById(state, state.evilTwinGoodId) : undefined;
    return [et, gt].filter((p): p is Player => Boolean(p && p.alive));
  }
  if (step === "zombuul") {
    if (state.nightActions.demonExorcised || (state.nightActions.diedTodayIds ?? []).length > 0) return [];
    const z = state.players.find((p) => p.role === "zombuul" && (p.alive || p.zombuulFakeDead));
    return z ? [z] : [];
  }
  if (step === "sage") {
    const sage = state.players.find(
      (p) => p.role === "sage" && (state.nightActions.demonKilledIds ?? []).includes(p.id),
    );
    return sage ? [sage] : [];
  }
  if (
    state.nightActions.demonExorcised &&
    ["pukka", "shabaloth", "po", "fangGu", "vigormortis", "noDashii", "vortox"].includes(step)
  ) {
    return [];
  }
  const map: Partial<Record<NightStepId, RoleId>> = {
    grandmother: "grandmother",
    sailor: "sailor",
    courtier: "courtier",
    godfather: "godfather",
    devilsAdvocate: "devilsadvocate",
    lunatic: "lunatic",
    exorcist: "exorcist",
    innkeeper: "innkeeper",
    gambler: "gambler",
    assassin: "assassin",
    professor: "professor",
    chambermaid: "chambermaid",
    pukka: "pukka",
    shabaloth: "shabaloth",
    po: "po",
    clockmaker: "clockmaker",
    dreamer: "dreamer",
    snakeCharmer: "snakecharmer",
    mathematician: "mathematician",
    flowergirl: "flowergirl",
    townCrier: "towncrier",
    oracle: "oracle",
    savant: "savant",
    seamstress: "seamstress",
    philosopher: "philosopher",
    artist: "artist",
    witch: "witch",
    cerenovus: "cerenovus",
    pitHag: "pithag",
    fangGu: "fanggu",
    vigormortis: "vigormortis",
    noDashii: "nodashii",
    vortox: "vortox",
  };
  const roleId = map[step];
  if (!roleId) return [];
  const p = findActingPlayer(state, roleId);
  return p ? [p] : [];
}

/** Pure choose-prompt builder for BMR & S&V roles (no side effects or journal writes). */
export function extraChoosePromptFor(
  state: GameState,
  player: Player,
  step: NightStepId,
  upcomingNightNumber = state.nightNumber,
): NightPrompt | null {
  switch (step) {
    case "sailor":
      return {
        kind: "choose",
        title: "Sailor",
        body: "Choose an alive player to drink with. Either you or they becomes drunk until dusk.",
        chooseCount: 1,
        allowSelf: true,
      };
    case "courtier":
      return player.onceUsed
        ? null
        : {
            kind: "choose",
            title: "Courtier",
            body: "Once per game, choose a player to make drunk for 3 nights & 3 days — or leave blank to skip.",
            chooseCount: 1,
            allowSelf: false,
            allowDead: true,
            allowSkip: true,
            forbiddenIds: [player.id],
          };
    case "godfather":
      if (upcomingNightNumber === 1) return null;
      return {
        kind: "choose",
        title: "Godfather",
        body: "An Outsider died today. Choose a player to kill tonight.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    case "devilsAdvocate":
      return {
        kind: "choose",
        title: "Devil's Advocate",
        body: "Choose a living player (different from last night) to survive execution tomorrow.",
        chooseCount: 1,
        allowSelf: true,
        forbiddenIds: state.lastDaTargetId ? [state.lastDaTargetId] : [],
      };
    case "lunatic":
      if (upcomingNightNumber === 1) return null;
      return {
        kind: "choose",
        title: roleName(player.believedRole),
        body: "Choose a player to attack tonight.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    case "exorcist":
      return {
        kind: "choose",
        title: "Exorcist",
        body: "Choose a player (different from last night). If it's the Demon, they don't wake tonight.",
        chooseCount: 1,
        allowSelf: false,
        allowDead: true,
        forbiddenIds: [player.id, ...(state.lastExorcistTargetId ? [state.lastExorcistTargetId] : [])],
      };
    case "innkeeper":
      return {
        kind: "choose",
        title: "Innkeeper",
        body: "Choose 2 players to protect tonight. One of them will become drunk until dusk.",
        chooseCount: 2,
        allowSelf: true,
        allowDead: true,
      };
    case "gambler":
      return {
        kind: "choose",
        title: "Gambler",
        body: "Choose a player to gamble is Good. If they are Evil, you die.",
        chooseCount: 1,
        allowSelf: false,
        allowDead: true,
        forbiddenIds: [player.id],
      };
    case "assassin":
      return player.onceUsed
        ? null
        : {
            kind: "choose",
            title: "Assassin",
            body: "Once per game, choose a player to kill (ignores protection) — or leave blank to skip.",
            chooseCount: 1,
            allowSelf: true,
            allowDead: true,
            allowSkip: true,
          };
    case "professor":
      if (player.onceUsed || !state.players.some((x) => !x.alive)) return null;
      return {
        kind: "choose",
        title: "Professor",
        body: "Once per game, choose a dead player to resurrect if they are a Townsfolk — or leave blank to skip.",
        chooseCount: 1,
        allowSelf: false,
        allowDead: true,
        allowSkip: true,
        forbiddenIds: livingPlayers(state).map((p) => p.id),
      };
    case "chambermaid":
      return {
        kind: "choose",
        title: "Chambermaid",
        body: "Choose 2 alive players (not yourself) to learn how many woke tonight.",
        chooseCount: 2,
        allowSelf: false,
        forbiddenIds: [player.id],
      };
    case "zombuul":
      return {
        kind: "choose",
        title: "Zombuul",
        body: "No one died today. Choose a player to kill.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    case "pukka":
      return {
        kind: "choose",
        title: "Pukka",
        body: "Choose a player to poison tonight. They will die on the following night.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    case "shabaloth":
      return {
        kind: "choose",
        title: "Shabaloth",
        body: "Choose 2 players to kill tonight.",
        chooseCount: 2,
        allowSelf: true,
        allowDead: true,
      };
    case "po":
      return state.poCharged
        ? {
            kind: "choose",
            title: "Po (Charged!)",
            body: "You charged last night. Choose 3 players to kill tonight.",
            chooseCount: 3,
            allowSelf: true,
            allowDead: true,
          }
        : {
            kind: "choose",
            title: "Po",
            body: "Choose 1 player to kill, or leave blank to charge for 3 kills next night.",
            chooseCount: 1,
            allowSelf: true,
            allowDead: true,
            allowSkip: true,
          };
    case "dreamer":
      return {
        kind: "choose",
        title: "Dreamer",
        body: "Choose a player (not yourself) to learn 1 Good & 1 Evil character.",
        chooseCount: 1,
        allowSelf: false,
        allowDead: true,
        forbiddenIds: [player.id],
      };
    case "snakeCharmer":
      return {
        kind: "choose",
        title: "Snake Charmer",
        body: "Choose an alive player. If they are the Demon, you swap roles & alignments.",
        chooseCount: 1,
        allowSelf: false,
        forbiddenIds: [player.id],
      };
    case "seamstress":
      return player.onceUsed
        ? null
        : {
            kind: "choose",
            title: "Seamstress",
            body: "Once per game, choose 2 players (not yourself) to learn if they share an alignment — or leave blank to skip.",
            chooseCount: 2,
            allowSelf: false,
            allowDead: true,
            allowSkip: true,
            forbiddenIds: [player.id],
          };
    case "philosopher":
      return player.onceUsed
        ? null
        : {
            kind: "choose",
            title: "Philosopher",
            body: "Once per game, choose any player to gain a random out-of-play Townsfolk role — or leave blank to skip.",
            chooseCount: 1,
            allowSelf: true,
            allowDead: true,
            allowSkip: true,
          };
    case "artist":
      return player.onceUsed
        ? null
        : {
            kind: "choose",
            title: "Artist",
            body: "Once per game, choose a player to ask if they are evil — or leave blank to skip.",
            chooseCount: 1,
            allowSelf: false,
            allowDead: true,
            allowSkip: true,
            forbiddenIds: [player.id],
          };
    case "witch":
      return {
        kind: "choose",
        title: "Witch",
        body: "Choose a player to curse. If they nominate tomorrow, they die.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    case "cerenovus":
      return {
        kind: "choose",
        title: "Cerenovus",
        body: "Choose a player to make 'mad' that they are a different good character tomorrow.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    case "pitHag":
      return {
        kind: "choose",
        title: "Pit-Hag",
        body: "Choose a player to transform into a different out-of-play character of the same alignment.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    case "fangGu":
    case "vigormortis":
    case "noDashii":
    case "vortox":
      return {
        kind: "choose",
        title: roleName(player.role),
        body: "Choose a player to kill tonight.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    default:
      return null;
  }
}

export function extraPromptFor(state: GameState, player: Player, step: NightStepId): NightPrompt {
  recordWoke(state, player.id);
  const script = getScript(state.settings.scriptId);
  const truthful = townsfolkInfoIsTruthful(state, player);
  const lie = !truthful;

  switch (step) {
    // ── Bad Moon Rising ──────────────────────────────────────────────────────
    case "grandmother": {
      const gc = state.grandchildId ? playerById(state, state.grandchildId) : null;
      const shownRole = gc
        ? lie
          ? pickTownsfolkBluff(state, gc)
          : shownCharacter(state, gc, "undertaker")
        : pickOne(state, script.townsfolk);
      const line = gc
        ? `Your grandchild is ${gc.name} (${roleName(shownRole)}).`
        : "You have no grandchild.";
      addJournal(state, player.id, line);
      return info("Grandmother", [line]);
    }
    case "sailor":
      return {
        kind: "choose",
        title: "Sailor",
        body: "Choose an alive player to drink with. Either you or they becomes drunk until dusk.",
        chooseCount: 1,
        allowSelf: true,
      };
    case "courtier":
      return {
        kind: "choose",
        title: "Courtier",
        body: "Once per game, choose a player to make drunk for 3 nights & 3 days — or skip.",
        chooseCount: 1,
        allowSelf: false,
        allowDead: true,
        allowSkip: true,
        forbiddenIds: [player.id],
      };
    case "godfather": {
      if (state.nightNumber === 1) {
        const outs = state.players.filter((p) => ROLES[p.role].type === "outsider").map((p) => roleName(p.role));
        const line =
          outs.length > 0 ? `Outsiders in play: ${outs.join(", ")}.` : "There are no Outsiders in play.";
        addJournal(state, player.id, line);
        return info("Godfather", [line]);
      }
      return {
        kind: "choose",
        title: "Godfather",
        body: "An Outsider died today. Choose a player to kill tonight.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    }
    case "devilsAdvocate":
      return {
        kind: "choose",
        title: "Devil's Advocate",
        body: "Choose a living player (different from last night) to survive execution tomorrow.",
        chooseCount: 1,
        allowSelf: true,
        forbiddenIds: state.lastDaTargetId ? [state.lastDaTargetId] : [],
      };
    case "lunatic": {
      if (state.nightNumber === 1) {
        const fakeMinions = shuffle(
          state,
          state.players.filter((p) => p.id !== player.id),
        )
          .slice(0, 1)
          .map((p) => p.name);
        const fakeBluffs = shuffle(state, script.townsfolk).slice(0, 3).map(roleName);
        return {
          kind: "evilInfo",
          title: "Demon info",
          body: "You learn your Minions and three good characters not in play.",
          evilInfo: { minionNames: fakeMinions, bluffs: fakeBluffs },
        };
      }
      return {
        kind: "choose",
        title: roleName(player.believedRole),
        body: "Choose a player to attack tonight.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    }
    case "exorcist":
      return {
        kind: "choose",
        title: "Exorcist",
        body: "Choose a player (different from last night). If it's the Demon, they don't wake tonight.",
        chooseCount: 1,
        allowSelf: false,
        allowDead: true,
        forbiddenIds: [player.id, ...(state.lastExorcistTargetId ? [state.lastExorcistTargetId] : [])],
      };
    case "innkeeper":
      return {
        kind: "choose",
        title: "Innkeeper",
        body: "Choose 2 players to protect tonight. One of them will become drunk until dusk.",
        chooseCount: 2,
        allowSelf: true,
        allowDead: true,
      };
    case "gambler":
      return {
        kind: "choose",
        title: "Gambler",
        body: "Choose a player to gamble is Good. If they are Evil, you die.",
        chooseCount: 1,
        allowSelf: false,
        allowDead: true,
        forbiddenIds: [player.id],
      };
    case "assassin":
      return {
        kind: "choose",
        title: "Assassin",
        body: "Once per game, choose a player to kill (ignores protection) — or skip.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
        allowSkip: true,
      };
    case "professor":
      return {
        kind: "choose",
        title: "Professor",
        body: "Once per game, choose a dead player to resurrect if they are a Townsfolk — or skip.",
        chooseCount: 1,
        allowSelf: false,
        allowDead: true,
        allowSkip: true,
        forbiddenIds: livingPlayers(state).map((p) => p.id),
      };
    case "chambermaid": {
      const picks = state.nightActions.chambermaidPicks ?? [];
      if (picks.length < 2) {
        return {
          kind: "choose",
          title: "Chambermaid",
          body: "Choose 2 alive players (not yourself) to learn how many woke tonight.",
          chooseCount: 2,
          allowSelf: false,
          forbiddenIds: [player.id],
        };
      }
      const wokeSet = new Set(state.nightActions.wokeTonightIds ?? []);
      let count = picks.filter((id) => wokeSet.has(id)).length;
      if (lie) count = falseNumericNudge(count, 2);
      const line = `${count} of your chosen players woke tonight due to their ability.`;
      addJournal(state, player.id, line);
      return info("Chambermaid", [line]);
    }
    case "zombuul":
      return {
        kind: "choose",
        title: "Zombuul",
        body: "No one died today. Choose a player to kill.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    case "pukka":
      return {
        kind: "choose",
        title: "Pukka",
        body: "Choose a player to poison tonight. They will die on the following night.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    case "shabaloth":
      return {
        kind: "choose",
        title: "Shabaloth",
        body: "Choose 2 players to kill tonight.",
        chooseCount: 2,
        allowSelf: true,
        allowDead: true,
      };
    case "po":
      return state.poCharged
        ? {
            kind: "choose",
            title: "Po (Charged!)",
            body: "You charged last night. Choose 3 players to kill tonight.",
            chooseCount: 3,
            allowSelf: true,
            allowDead: true,
          }
        : {
            kind: "choose",
            title: "Po",
            body: "Choose 1 player to kill, or skip to charge for 3 kills next night.",
            chooseCount: 1,
            allowSelf: true,
            allowDead: true,
            allowSkip: true,
          };

    // ── Sects & Violets ──────────────────────────────────────────────────────
    case "clockmaker": {
      const seats = seatedPlayers(state);
      const dIdx = seats.findIndex((p) => ROLES[p.role].type === "demon");
      const mIdxs = seats.map((p, i) => (ROLES[p.role].type === "minion" ? i : -1)).filter((i) => i >= 0);
      let dist = 1;
      if (dIdx >= 0 && mIdxs.length > 0) {
        dist = Math.min(
          ...mIdxs.map((m) => {
            const raw = Math.abs(dIdx - m);
            return Math.min(raw, seats.length - raw);
          }),
        );
      }
      if (lie) dist = falseClockmakerDistance(state, dist);
      const line = `The Demon is ${dist} seat${dist === 1 ? "" : "s"} from its nearest Minion.`;
      addJournal(state, player.id, line);
      return info("Clockmaker", [line]);
    }
    case "dreamer": {
      if (!state.nightActions.dreamerTargetId) {
        return {
          kind: "choose",
          title: "Dreamer",
          body: "Choose a player (not yourself) to learn 1 Good & 1 Evil character.",
          chooseCount: 1,
          allowSelf: false,
          allowDead: true,
          forbiddenIds: [player.id],
        };
      }
      const target = requirePlayer(state, state.nightActions.dreamerTargetId);
      const goodPool = [...script.townsfolk, ...script.outsiders];
      const evilPool = [...script.minions, ...script.demons];
      const shown = shownCharacter(state, target, "dreamer");
      const isGoodShown = ROLES[shown].alignment === "good";
      let goodRole: RoleId = isGoodShown ? shown : pickOne(state, goodPool);
      let evilRole: RoleId = !isGoodShown ? shown : pickOne(state, evilPool);
      if (lie) {
        const fake = falseDreamerRoles(state, target);
        goodRole = fake.goodRole;
        evilRole = fake.evilRole;
      }
      const line = `${target.name} is either the ${roleName(goodRole)} or the ${roleName(evilRole)}.`;
      addJournal(state, player.id, line);
      return info("Dreamer", [line]);
    }
    case "snakeCharmer":
      return {
        kind: "choose",
        title: "Snake Charmer",
        body: "Choose an alive player. If they are the Demon, you swap roles & alignments.",
        chooseCount: 1,
        allowSelf: false,
        forbiddenIds: [player.id],
      };
    case "mathematician": {
      let n = state.anomalyCount ?? 0;
      if (lie) n = falseNumericNudge(n, Math.max(1, state.players.length));
      const line = `${n} player${n === 1 ? "'s ability" : "s' abilities"} worked abnormally since dawn.`;
      addJournal(state, player.id, line);
      return info("Mathematician", [line]);
    }
    case "flowergirl": {
      let voted = Boolean(state.demonVotedToday);
      if (lie) voted = !voted;
      const line = voted ? "A Demon voted today." : "No Demon voted today.";
      addJournal(state, player.id, line);
      return info("Flowergirl", [line]);
    }
    case "townCrier": {
      let nom = Boolean(state.minionNominatedToday);
      if (lie) nom = !nom;
      const line = nom ? "A Minion nominated today." : "No Minion nominated today.";
      addJournal(state, player.id, line);
      return info("Town Crier", [line]);
    }
    case "oracle": {
      let deadEvil = state.players.filter((p) => !p.alive && playerAlignment(p) === "evil").length;
      if (lie) deadEvil = falseNumericNudge(deadEvil, Math.max(1, state.players.filter((p) => !p.alive).length));
      const line = `${deadEvil} dead player${deadEvil === 1 ? " is" : "s are"} evil.`;
      addJournal(state, player.id, line);
      return info("Oracle", [line]);
    }
    case "savant": {
      const evilCount = state.players.filter((p) => playerAlignment(p) === "evil").length;
      const demonAliveCount = state.players.filter((p) => p.alive && ROLES[p.role].type === "demon").length;
      const trueStmt = `There are ${evilCount} evil players in total.`;
      const falseStmt = `There are ${demonAliveCount + 1} living Demons in play.`;
      const framed = frameTarget(state);
      const framedStmt = framed
        ? `${framed.name} is evil.`
        : `There are ${evilCount + 1} evil players in total.`;
      const lines = lie ? [falseStmt, framedStmt] : shuffle(state, [trueStmt, falseStmt]);
      addJournal(state, player.id, `Savant (1 true, 1 false): ${lines.join(" / ")}`);
      return info("Savant", lines);
    }
    case "seamstress": {
      const picks = state.nightActions.seamstressPicks ?? [];
      if (picks.length < 2) {
        return {
          kind: "choose",
          title: "Seamstress",
          body: "Once per game, choose 2 players (not yourself) to learn if they share an alignment — or skip.",
          chooseCount: 2,
          allowSelf: false,
          allowDead: true,
          allowSkip: true,
          forbiddenIds: [player.id],
        };
      }
      const [a, b] = picks.map((id) => requirePlayer(state, id)) as [Player, Player];
      let same = playerAlignment(a) === playerAlignment(b);
      if (lie) {
        const framed = frameTarget(state);
        if (framed && (a.id === framed.id || b.id === framed.id)) {
          const other = a.id === framed.id ? b : a;
          same = playerAlignment(other) === "evil";
        } else {
          same = !same;
        }
      }
      const line = same
        ? `${a.name} and ${b.name} are the SAME alignment.`
        : `${a.name} and ${b.name} are DIFFERENT alignments.`;
      addJournal(state, player.id, line);
      return info("Seamstress", [line]);
    }
    case "philosopher":
      return {
        kind: "choose",
        title: "Philosopher",
        body: "Once per game, choose any player to gain a random out-of-play Townsfolk role — or skip.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
        allowSkip: true,
      };
    case "artist":
      return {
        kind: "choose",
        title: "Artist",
        body: "Once per game, choose a player to ask if they are evil — or skip.",
        chooseCount: 1,
        allowSelf: false,
        allowDead: true,
        allowSkip: true,
        forbiddenIds: [player.id],
      };
    case "sage": {
      const demon = state.players.find((p) => ROLES[p.role].type === "demon");
      const others = state.players.filter((p) => p.id !== player.id && p.id !== demon?.id);
      const decoy = others.length > 0 ? pickOne(state, others) : null;
      const framed = frameTarget(state);
      const pair =
        demon && decoy && !lie
          ? shuffle(state, [demon.name, decoy.name])
          : framed && framed.id !== player.id
            ? shuffle(
                state,
                [
                  framed.name,
                  (state.players.find(
                    (p) => p.id !== player.id && p.id !== framed.id && ROLES[p.role].type !== "demon",
                  ) ?? framed).name,
                ],
              )
            : shuffle(state, state.players.filter((p) => p.id !== player.id).map((p) => p.name)).slice(0, 2);
      const line = `The Demon who killed you is either ${pair[0] ?? "unknown"} or ${pair[1] ?? "unknown"}.`;
      addJournal(state, player.id, line);
      return info("Sage", [line]);
    }
    case "evilTwin": {
      const et = state.players.find((p) => p.role === "eviltwin");
      const gt = state.evilTwinGoodId ? playerById(state, state.evilTwinGoodId) : null;
      const line =
        player.role === "eviltwin"
          ? `Your Good Twin is ${gt?.name ?? "unknown"} (${gt ? roleName(gt.role) : "unknown"}).`
          : `You are paired with the Evil Twin: ${et?.name ?? "unknown"}.`;
      addJournal(state, player.id, line);
      return info("Evil Twin", [line]);
    }
    case "witch":
      return {
        kind: "choose",
        title: "Witch",
        body: "Choose a player to curse. If they nominate tomorrow, they die.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    case "cerenovus":
      return {
        kind: "choose",
        title: "Cerenovus",
        body: "Choose a player to make 'mad' that they are a different good character tomorrow.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    case "pitHag":
      return {
        kind: "choose",
        title: "Pit-Hag",
        body: "Choose a player to transform into a different out-of-play character of the same alignment.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    case "fangGu":
    case "vigormortis":
    case "noDashii":
    case "vortox":
      return {
        kind: "choose",
        title: roleName(player.role),
        body: "Choose a player to kill tonight.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    default:
      return info(roleName(player.believedRole), ["Keep a straight face. Confirm when you are ready."]);
  }
}

export function extraHandleNightChoose(
  state: GameState,
  step: NightStepId,
  actor: Player,
  targetIds: string[],
  killFn: (s: GameState, p: Player, cause: "night") => void,
): "info" | "done" {
  const unique = [...new Set(targetIds)];
  const prompt = state.nightPrompts[actor.id];

  // Handle optional skip (0 targets)
  if (unique.length === 0 && prompt?.allowSkip) {
    if (step === "po") {
      state.poCharged = true;
      addJournal(state, actor.id, "Po: You chose no one and charged for 3 kills next night.");
    } else {
      addJournal(state, actor.id, `${prompt.title}: You chose not to use your ability tonight.`);
    }
    return "done";
  }

  const required = prompt?.chooseCount ?? 1;
  if (unique.length !== required) {
    throw new Error(`Choose ${required} player${required === 1 ? "" : "s"}`);
  }
  const targets = unique.map((id) => requirePlayer(state, id));
  for (const t of targets) {
    if (triggerGoonIfNeeded(state, actor, t)) break;
  }

  const script = getScript(state.settings.scriptId);

  switch (step) {
    // ── Bad Moon Rising ──────────────────────────────────────────────────────
    case "sailor": {
      const target = targets[0]!;
      if (!isImpaired(actor)) {
        if (playerAlignment(target) === "evil" || chance(state, 0.5)) {
          actor.drunk = true;
        } else {
          target.drunk = true;
        }
      }
      addJournal(state, actor.id, `Sailor: You drank with ${target.name}.`);
      return "done";
    }
    case "courtier": {
      const target = targets[0]!;
      actor.onceUsed = true;
      if (!isImpaired(actor)) {
        state.courtierDrunkId = target.id;
        state.courtierDrunkNights = 3;
        target.drunk = true;
      }
      addJournal(state, actor.id, `Courtier: You made ${target.name} drunk for 3 nights.`);
      return "done";
    }
    case "godfather": {
      const target = targets[0]!;
      if (!isImpaired(actor)) killNightTarget(state, target, killFn, false);
      addJournal(state, actor.id, `Godfather: You attacked ${target.name}.`);
      return "done";
    }
    case "devilsAdvocate": {
      const target = targets[0]!;
      state.lastDaTargetId = target.id;
      if (!isImpaired(actor)) state.nightActions.daProtectedId = target.id;
      addJournal(state, actor.id, `Devil's Advocate: You protected ${target.name} from execution tomorrow.`);
      return "done";
    }
    case "lunatic": {
      const target = targets[0]!;
      state.nightActions.lunaticTargetId = target.id;
      addJournal(state, actor.id, `You attacked ${target.name}.`);
      const realDemon = state.players.find((p) => p.alive && ROLES[p.role].type === "demon");
      if (realDemon) {
        addJournal(state, realDemon.id, `The Lunatic (${actor.name}) chose ${target.name} tonight.`);
      }
      return "done";
    }
    case "exorcist": {
      const target = targets[0]!;
      state.lastExorcistTargetId = target.id;
      if (!isImpaired(actor) && ROLES[target.role].type === "demon") {
        state.nightActions.demonExorcised = true;
        addJournal(state, target.id, `Exorcist: ${actor.name} exorcised you — you do not wake tonight.`);
      }
      addJournal(state, actor.id, `Exorcist: You chose ${target.name}.`);
      return "done";
    }
    case "innkeeper": {
      if (!isImpaired(actor)) {
        for (const t of targets) t.protected = true;
        pickOne(state, targets).drunk = true;
      }
      addJournal(state, actor.id, `Innkeeper: You protected ${targets.map((t) => t.name).join(" and ")}.`);
      return "done";
    }
    case "gambler": {
      const target = targets[0]!;
      if (!isImpaired(actor) && playerAlignment(target) === "evil") {
        killNightTarget(state, actor, killFn, false);
      }
      addJournal(state, actor.id, `Gambler: You gambled on ${target.name}.`);
      return "done";
    }
    case "assassin": {
      const target = targets[0]!;
      actor.onceUsed = true;
      if (!isImpaired(actor)) killNightTarget(state, target, killFn, false, true);
      addJournal(state, actor.id, `Assassin: You assassinated ${target.name}.`);
      return "done";
    }
    case "professor": {
      const target = targets[0]!;
      actor.onceUsed = true;
      if (!isImpaired(actor) && !target.alive && ROLES[target.role].type === "townsfolk") {
        target.alive = true;
        target.ghostVoteAvailable = false;
        addJournal(state, target.id, "Professor: You have been resurrected!");
      }
      addJournal(state, actor.id, `Professor: You attempted to resurrect ${target.name}.`);
      return "done";
    }
    case "chambermaid": {
      state.nightActions.chambermaidPicks = unique;
      state.nightPrompts[actor.id] = extraPromptFor(state, actor, "chambermaid");
      return "info";
    }
    case "zombuul": {
      const target = targets[0]!;
      if (!isImpaired(actor)) killNightTarget(state, target, killFn, true);
      addJournal(state, actor.id, `Zombuul: You attacked ${target.name}.`);
      return "done";
    }
    case "pukka": {
      const target = targets[0]!;
      if (!isImpaired(actor)) {
        target.poisoned = true;
        state.pukkaTargetId = target.id;
      }
      addJournal(state, actor.id, `Pukka: You poisoned ${target.name}.`);
      return "done";
    }
    case "shabaloth": {
      if (!isImpaired(actor)) {
        // Small chance to regurgitate a victim from last night
        const prev = (state.lastShabalothVictims ?? [])
          .map((id) => playerById(state, id))
          .filter((p): p is Player => Boolean(p && !p.alive));
        if (prev.length > 0 && chance(state, 0.25)) {
          const revived = pickOne(state, prev);
          revived.alive = true;
          revived.ghostVoteAvailable = false;
        }
        state.lastShabalothVictims = targets.map((t) => t.id);
        for (const t of targets) killNightTarget(state, t, killFn, true);
      }
      addJournal(state, actor.id, `Shabaloth: You attacked ${targets.map((t) => t.name).join(" and ")}.`);
      return "done";
    }
    case "po": {
      state.poCharged = false;
      if (!isImpaired(actor)) {
        for (const t of targets) killNightTarget(state, t, killFn, true);
      }
      addJournal(state, actor.id, `Po: You attacked ${targets.map((t) => t.name).join(", ")}.`);
      return "done";
    }

    // ── Sects & Violets ──────────────────────────────────────────────────────
    case "dreamer": {
      state.nightActions.dreamerTargetId = unique[0]!;
      state.nightPrompts[actor.id] = extraPromptFor(state, actor, "dreamer");
      return "info";
    }
    case "snakeCharmer": {
      const target = targets[0]!;
      if (!isImpaired(actor) && ROLES[target.role].type === "demon") {
        const demonRole = target.role;
        target.role = "snakecharmer";
        target.believedRole = "snakecharmer";
        target.alignmentOverride = "good";
        target.poisoned = true;
        actor.role = demonRole;
        actor.believedRole = demonRole;
        actor.alignmentOverride = "evil";
        addJournal(state, actor.id, `Snake Charmer: You charmed ${target.name}! You are now the evil ${roleName(demonRole)}.`);
        addJournal(state, target.id, `Snake Charmer: ${actor.name} charmed you! You are now a good, poisoned Snake Charmer.`);
      } else {
        addJournal(state, actor.id, `Snake Charmer: You chose ${target.name} — nothing happened.`);
      }
      return "done";
    }
    case "seamstress": {
      actor.onceUsed = true;
      state.nightActions.seamstressPicks = unique;
      state.nightPrompts[actor.id] = extraPromptFor(state, actor, "seamstress");
      return "info";
    }
    case "philosopher": {
      actor.onceUsed = true;
      const inPlay = new Set(state.players.map((p) => p.role));
      const pool = script.townsfolk.filter((r) => !inPlay.has(r) && r !== "philosopher");
      if (!isImpaired(actor) && pool.length > 0) {
        const gained = pickOne(state, pool);
        actor.role = gained;
        actor.believedRole = gained;
        addJournal(state, actor.id, `Philosopher: You gained the ${roleName(gained)} ability.`);
      }
      return "done";
    }
    case "artist": {
      const target = targets[0]!;
      actor.onceUsed = true;
      let isEvil = playerAlignment(target) === "evil";
      if (!townsfolkInfoIsTruthful(state, actor)) {
        const framed = frameTarget(state);
        isEvil = framed?.id === target.id ? true : !isEvil;
      }
      const line = `Artist: ${target.name} is ${isEvil ? "EVIL" : "GOOD"}.`;
      addJournal(state, actor.id, line);
      state.nightPrompts[actor.id] = info("Artist", [line]);
      return "info";
    }
    case "witch": {
      const target = targets[0]!;
      if (!isImpaired(actor)) state.nightActions.witchCursedId = target.id;
      addJournal(state, actor.id, `Witch: You cursed ${target.name}.`);
      return "done";
    }
    case "cerenovus": {
      const target = targets[0]!;
      const madRole = pickOne(state, script.townsfolk);
      addJournal(state, actor.id, `Cerenovus: You made ${target.name} mad that they are the ${roleName(madRole)}.`);
      if (!isImpaired(actor)) {
        addJournal(state, target.id, `Cerenovus: Tomorrow, be "mad" that you are the ${roleName(madRole)}!`);
      }
      return "done";
    }
    case "pitHag": {
      const target = targets[0]!;
      if (!isImpaired(actor) && ROLES[target.role].type !== "demon") {
        const inPlay = new Set(state.players.map((p) => p.role));
        const pool = (
          playerAlignment(target) === "good" ? script.townsfolk : script.minions
        ).filter((r) => !inPlay.has(r));
        if (pool.length > 0) {
          const nextRole = pickOne(state, pool);
          target.role = nextRole;
          target.believedRole = nextRole;
          addJournal(state, target.id, `Pit-Hag: You have been transformed into the ${roleName(nextRole)}!`);
          addJournal(state, actor.id, `Pit-Hag: You transformed ${target.name} into the ${roleName(nextRole)}.`);
          return "done";
        }
      }
      addJournal(state, actor.id, `Pit-Hag: You targeted ${target.name}.`);
      return "done";
    }
    case "fangGu": {
      const target = targets[0]!;
      if (!isImpaired(actor)) {
        if (!state.fangGuJumped && ROLES[target.role].type === "outsider" && target.alive) {
          state.fangGuJumped = true;
          target.role = "fanggu";
          target.believedRole = "fanggu";
          target.alignmentOverride = "evil";
          killNightTarget(state, actor, killFn, true, true);
          addJournal(state, target.id, "Fang Gu: You have become the evil Fang Gu!");
          addJournal(state, actor.id, `Fang Gu: You jumped to ${target.name} and died.`);
          return "done";
        }
        killNightTarget(state, target, killFn, true);
      }
      addJournal(state, actor.id, `Fang Gu: You attacked ${target.name}.`);
      return "done";
    }
    case "vigormortis": {
      const target = targets[0]!;
      if (!isImpaired(actor)) {
        const killed = killNightTarget(state, target, killFn, true);
        if (killed && ROLES[target.role].type === "minion") {
          target.keptAbility = true;
          const nbrs = aliveNeighbours(state, target).filter((n) => ROLES[n.role].type === "townsfolk");
          if (nbrs.length > 0) {
            const poisoned = pickOne(state, nbrs);
            poisoned.poisoned = true;
            state.vigormortisPoisonIds ??= [];
            if (!state.vigormortisPoisonIds.includes(poisoned.id)) {
              state.vigormortisPoisonIds.push(poisoned.id);
            }
          }
        }
      }
      addJournal(state, actor.id, `Vigormortis: You attacked ${target.name}.`);
      return "done";
    }
    case "noDashii":
    case "vortox": {
      const target = targets[0]!;
      if (!isImpaired(actor)) killNightTarget(state, target, killFn, true);
      addJournal(state, actor.id, `${roleName(actor.role)}: You attacked ${target.name}.`);
      return "done";
    }
    default:
      throw new Error("Unsupported night step");
  }
}
