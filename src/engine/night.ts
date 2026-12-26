import { addJournal, addJournalAll, addPublicLog } from "./log";
import {
  actingRole,
  aliveNeighbours,
  findActingPlayer,
  isDayPhase,
  isImpaired,
  isLegalNightTarget,
  livingMinions,
  livingPlayers,
  playerById,
  requirePlayer,
  seatedPlayers,
} from "./helpers";
import { chance, pickOne, shuffle } from "./rng";
import {
  registersAsDemon,
  registersAsEvil,
  registersAsType,
  shownCharacter,
} from "./registration";
import { ROLES, roleName, TOWNSFOLK_IDS } from "./roles";
import { getScript } from "./scripts";
import {
  extraActorsForStep,
  extraBeginNightReset,
  extraHandleNightChoose,
  extraPromptFor,
  extraStepIsRelevant,
  previewArtistInfo,
} from "./nightExtras";
import { emptyNightActions } from "./setup";
import type { GameState, NightPrompt, NightStepId, Player, RoleId } from "./types";
import { checkWinCondition, maybeScarletWoman } from "./win";

function nightWindowMs(state: GameState): number {
  const value = state.settings.nightSeconds ?? 18;
  return Math.max(10, Math.min(60, Math.round(value))) * 1000;
}

function holdsNightWindow(state: GameState): boolean {
  return state.players.some((player) => !player.isBot);
}

const SLEEP_PROMPT: NightPrompt = {
  kind: "sleep",
  title: "Night falls",
  body: "No action for you right now — wait for the night timer to finish.",
};

const INFO_AFTER_CHOOSE = new Set<NightStepId>([
  "fortuneTeller",
  "ravenkeeper",
  "chambermaid",
  "dreamer",
  "seamstress",
  "artist",
]);

export function buildNightWaves(state: GameState): NightStepId[][] {
  const script = getScript(state.settings.scriptId);
  const first = state.nightNumber === 1;
  const teensy = state.settings.teensyville || state.players.length <= 6;

  const filterWave = (wave: NightStepId[]) =>
    wave.filter((step) => {
      if (teensy && (step === "minionInfo" || step === "demonInfo")) return false;
      return stepIsRelevant(state, step);
    });

  if (first) {
    const hasBarrier = script.firstNightBarrierRoles.some((role) => Boolean(findActingPlayer(state, role)));
    const waves = script.firstNightWaves.map(filterWave).filter((w) => w.length > 0);
    if (!hasBarrier && waves.length > 1) {
      // Collapse independent Night 1 waves into one check-in (keep Chambermaid last so it sees who woke)
      const tail = waves.filter((w) => w.length === 1 && w[0] === "chambermaid");
      const merged = waves.filter((w) => !(w.length === 1 && w[0] === "chambermaid")).flat();
      return [...(merged.length > 0 ? [merged] : []), ...tail];
    }
    return waves;
  }

  return script.otherNightWaves.map(filterWave).filter((w) => w.length > 0);
}

export function buildNightQueue(state: GameState): NightStepId[] {
  return buildNightWaves(state).flat();
}

function stepIsRelevant(state: GameState, step: NightStepId): boolean {
  switch (step) {
    case "minionInfo":
    case "demonInfo":
      return true;
    case "poisoner":
      return Boolean(findActingPlayer(state, "poisoner"));
    case "monk":
      return Boolean(findActingPlayer(state, "monk"));
    case "spy":
      return Boolean(findActingPlayer(state, "spy"));
    case "washerwoman":
      return Boolean(findActingPlayer(state, "washerwoman"));
    case "librarian":
      return Boolean(findActingPlayer(state, "librarian"));
    case "investigator":
      return Boolean(findActingPlayer(state, "investigator"));
    case "chef":
      return Boolean(findActingPlayer(state, "chef"));
    case "empath":
      return Boolean(findActingPlayer(state, "empath"));
    case "fortuneTeller":
      return Boolean(findActingPlayer(state, "fortuneteller"));
    case "butler":
      return Boolean(findActingPlayer(state, "butler"));
    case "scarletWoman":
      return state.pendingScarletWoman;
    case "imp":
      return state.players.some((p) => p.alive && ROLES[p.role].type === "demon");
    case "ravenkeeper":
      return true;
    case "undertaker":
      return Boolean(findActingPlayer(state, "undertaker")) && Boolean(state.nightActions.executedTodayId);
    case "starPass":
      return true;
    default:
      return extraStepIsRelevant(state, step);
  }
}

export function beginNight(state: GameState): void {
  state.phase = "night";
  state.nightNumber += 1;
  state.dayNumber = state.nightNumber === 1 ? 0 : state.dayNumber;
  state.nightActions = {
    ...emptyNightActions(),
    executedTodayId: state.nightActions.executedTodayId,
    executedTodayRole: state.nightActions.executedTodayRole,
    diedTodayIds: state.nightActions.diedTodayIds ?? [],
  };
  for (const player of state.players) {
    player.protected = false;
    player.masterId = player.alive ? player.masterId : null;
  }
  if (state.nightNumber > 1) {
    for (const player of state.players) player.poisoned = false;
  }
  if ((state.settings.scriptId ?? "tb") !== "tb") {
    extraBeginNightReset(state, killPlayer);
  }
  state.nightWaves = buildNightWaves(state);
  state.nightQueue = state.nightWaves.map((w) => w[0]!);
  state.nightWaveSteps = {};
  state.nightIndex = 0;
  state.nightRound = 0;
  state.nightReadyIds = [];
  state.nightPendingPicks = {};
  state.nightChoosePrompts = {};
  state.nightExtendMs = 0;
  state.nightExtendIds = [];
  state.dawnDeaths = [];
  state.dawnMessage = "";
  state.onBlockId = null;
  state.onBlockVotes = 0;
  state.executionMessage = null;
  state.lastSlayerShot = null;
  state.lastAnnouncement = null;
  addPublicLog(state, `Night ${state.nightNumber} begins.`, "phase");
  addJournalAll(state, `Night ${state.nightNumber} begins.`);
  openCurrentNightStep(state);
}

export function currentNightWave(state: GameState): NightStepId[] | null {
  if (state.nightWaves && state.nightWaves.length > 0) {
    return state.nightWaves[state.nightIndex] ?? null;
  }
  const single = state.nightQueue[state.nightIndex];
  return single ? [single] : null;
}

export function currentNightStep(state: GameState): NightStepId | null {
  const wave = currentNightWave(state);
  return wave?.[0] ?? null;
}

export function openCurrentNightStep(state: GameState): void {
  const wave = currentNightWave(state);
  state.nightReadyIds = [];
  state.nightPrompts = {};
  state.nightWaveSteps = {};
  state.nightPendingPicks = {};
  state.nightChoosePrompts = {};
  state.nightStepEndsAt = null;
  if (!wave || wave.length === 0) {
    finishNight(state);
    return;
  }

  let hasAnyActor = false;
  for (const step of wave) {
    if (step === "ravenkeeper" && !ravenkeeperDiedTonight(state)) continue;
    if (step === "scarletWoman" && !scarletWomanJustTurned(state)) continue;
    if (step === "starPass" && !state.nightActions.starPassTargetId) continue;
    if (step === "undertaker" && !state.nightActions.executedTodayId) continue;

    if (step === "scarletWoman") {
      state.pendingScarletWoman = false;
    }

    const actors = actorsForStep(state, step);
    for (const actor of actors) {
      if (state.nightWaveSteps[actor.id]) continue;
      state.nightWaveSteps[actor.id] = step;
      const prompt = promptFor(state, actor, step);
      state.nightPrompts[actor.id] = prompt;
      if (prompt.kind === "choose") {
        state.nightChoosePrompts[actor.id] = prompt;
        if (prompt.allowSkip) {
          state.nightPendingPicks[actor.id] = { targetIds: [], skipped: true };
        }
      }
      hasAnyActor = true;
    }
  }

  if (!hasAnyActor) {
    advanceNightStep(state);
    return;
  }

  // Counted apart from nightIndex, whose gaps would reveal which roles were skipped.
  state.nightRound = (state.nightRound ?? 0) + 1;
  for (const player of state.players) {
    if (!state.nightPrompts[player.id]) {
      state.nightPrompts[player.id] = SLEEP_PROMPT;
      state.nightReadyIds.push(player.id);
    } else if (state.nightPrompts[player.id]?.kind !== "choose") {
      state.nightReadyIds.push(player.id);
    }
  }
  if (holdsNightWindow(state)) {
    state.nightStepEndsAt = Date.now() + nightWindowMs(state);
  }
  autoActBots(state);
}

function autoActBots(state: GameState): void {
  const round = state.nightRound;
  for (const player of state.players) {
    if (state.phase !== "night" || state.nightRound !== round) return;
    if (!player.isBot) continue;
    const prompt = state.nightChoosePrompts?.[player.id] ?? state.nightPrompts[player.id];
    if (!prompt || prompt.kind === "sleep" || prompt.kind === "ready") {
      if (!state.nightReadyIds.includes(player.id)) state.nightReadyIds.push(player.id);
      continue;
    }
    if (prompt.kind === "choose") {
      const candidates = state.players.filter((p) => isLegalNightTarget(prompt, player.id, p));
      const needed = prompt.chooseCount ?? 1;
      if (candidates.length < needed && prompt.allowSkip) {
        handleNightChoose(state, player.id, []);
      } else if (candidates.length >= needed) {
        const picks = shuffle(state, candidates).slice(0, needed);
        handleNightChoose(state, player.id, picks.map((p) => p.id));
      }
      continue;
    }
    if (!state.nightReadyIds.includes(player.id)) state.nightReadyIds.push(player.id);
  }
  if (state.phase === "night" && state.nightRound === round) {
    if (!holdsNightWindow(state)) resolveNightWindow(state);
    else maybeAdvanceNight(state);
  }
}

function firstNightMinionEvilInfo(state: GameState, player: Player) {
  const teensy = state.settings.teensyville || state.players.length <= 6;
  if (state.nightNumber !== 1 || teensy || ROLES[player.role].type !== "minion") {
    return undefined;
  }
  const demon = state.players.find((p) => ROLES[p.role].type === "demon");
  const minions = state.players.filter((p) => ROLES[p.role].type === "minion" && p.id !== player.id);
  addJournal(
    state,
    player.id,
    `You are evil. The Demon is ${demon?.name ?? "unknown"}. Fellow Minions: ${minions.map((m) => m.name).join(", ") || "none"}.`,
  );
  return {
    demonName: demon?.name,
    minionNames: minions.map((m) => m.name),
  };
}

function promptFor(state: GameState, player: Player, step: NightStepId): NightPrompt {
  if (!player.alive && !player.keptAbility && step !== "ravenkeeper" && step !== "sage" && step !== "zombuul") {
    return SLEEP_PROMPT;
  }

  switch (step) {
    case "minionInfo":
      return minionInfoPrompt(state, player);
    case "demonInfo":
      return demonInfoPrompt(state);
    case "poisoner": {
      const evilInfo = firstNightMinionEvilInfo(state, player);
      return {
        kind: "choose",
        title: "Poisoner",
        body: "Choose a player to poison until dusk.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
        ...(evilInfo ? { evilInfo } : {}),
      };
    }
    case "monk":
      return {
        kind: "choose",
        title: "Monk",
        body: "Choose a player other than yourself to protect from the Demon.",
        chooseCount: 1,
        allowSelf: false,
        allowDead: true,
        forbiddenIds: [player.id],
      };
    case "spy": {
      const evilInfo = firstNightMinionEvilInfo(state, player);
      state.spySnapshot = { night: state.nightNumber, seats: grimoireForSpy(state) };
      return {
        kind: "grimoire",
        title: "Spy",
        body: "The Grimoire is open to you.",
        grimoire: grimoireForSpy(state),
        ...(evilInfo ? { evilInfo } : {}),
      };
    }
    case "washerwoman":
      return infoPrompt("Washerwoman", washerwomanInfo(state, player));
    case "librarian":
      return infoPrompt("Librarian", librarianInfo(state, player));
    case "investigator":
      return infoPrompt("Investigator", investigatorInfo(state, player));
    case "chef":
      return infoPrompt("Chef", chefInfo(state, player));
    case "empath":
      return infoPrompt("Empath", empathInfo(state, player));
    case "fortuneTeller":
      if (state.nightActions.fortuneTellerPicks.length < 2) {
        return {
          kind: "choose",
          title: "Fortune Teller",
          body: "Choose 2 players. You will learn if either is a Demon.",
          chooseCount: 2,
          allowSelf: true,
          allowDead: true,
        };
      }
      return infoPrompt("Fortune Teller", fortuneTellerInfo(state, player));
    case "butler":
      return {
        kind: "choose",
        title: "Butler",
        body: "Choose a master other than yourself. Tomorrow you may only vote if they vote.",
        chooseCount: 1,
        allowSelf: false,
        allowDead: true,
        forbiddenIds: [player.id],
      };
    case "scarletWoman":
      return {
        kind: "info",
        title: "You are the Imp",
        body: "The Demon has died. You are now the Imp.",
        infoLines: ["You are now the Imp."],
      };
    case "imp":
      return {
        kind: "choose",
        title: "Imp",
        body: "Choose a player to kill. Choosing yourself passes the Imp to a Minion.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    case "starPass":
      return {
        kind: "info",
        title: "You are the Imp",
        body: "The previous Imp killed themselves. You are now the Imp.",
        infoLines: ["You are now the Imp."],
      };
    case "ravenkeeper":
      if (!state.nightActions.ravenkeeperTargetId) {
        return {
          kind: "choose",
          title: "Ravenkeeper",
          body: "You died tonight. Choose a player to learn their character.",
          chooseCount: 1,
          allowSelf: true,
          allowDead: true,
        };
      }
      return infoPrompt("Ravenkeeper", ravenkeeperInfo(state, player));
    case "undertaker":
      return infoPrompt("Undertaker", undertakerInfo(state, player));
    default:
      return extraPromptFor(state, player, step);
  }
}

function infoPrompt(title: string, lines: string[]): NightPrompt {
  return {
    kind: "info",
    title,
    body: lines.join(" "),
    infoLines: lines,
  };
}

function actorsForStep(state: GameState, step: NightStepId): Player[] {
  if (step === "minionInfo") {
    // Poisoner and Spy receive their Night 1 evilInfo bundled directly onto their role prompts
    return state.players.filter(
      (p) => p.alive && ROLES[p.role].type === "minion" && p.role !== "poisoner" && p.role !== "spy",
    );
  }
  const single = actorForStep(state, step);
  if (single) return [single];
  return extraActorsForStep(state, step);
}

function actorForStep(state: GameState, step: NightStepId): Player | undefined {
  switch (step) {
    case "minionInfo":
      return state.players.find((p) => p.alive && ROLES[p.role].type === "minion");
    case "demonInfo":
      return state.players.find((p) => p.alive && ROLES[p.role].type === "demon");
    case "poisoner":
      return findActingPlayer(state, "poisoner");
    case "monk":
      return findActingPlayer(state, "monk");
    case "spy":
      return findActingPlayer(state, "spy");
    case "washerwoman":
      return findActingPlayer(state, "washerwoman");
    case "librarian":
      return findActingPlayer(state, "librarian");
    case "investigator":
      return findActingPlayer(state, "investigator");
    case "chef":
      return findActingPlayer(state, "chef");
    case "empath":
      return findActingPlayer(state, "empath");
    case "fortuneTeller":
      return findActingPlayer(state, "fortuneteller");
    case "butler":
      return findActingPlayer(state, "butler");
    case "scarletWoman":
      return state.players.find((p) => p.alive && p.role === "imp");
    case "imp":
      return state.players.find((p) => p.alive && ROLES[p.role].type === "demon");
    case "starPass":
      return state.players.find((p) => p.alive && p.role === "imp" && state.nightActions.starPassTargetId === p.id);
    case "ravenkeeper":
      return state.players.find((p) => actingRole(p) === "ravenkeeper" && state.nightActions.deathsTonight.includes(p.id));
    case "undertaker":
      return findActingPlayer(state, "undertaker");
    default:
      return undefined;
  }
}

function minionInfoPrompt(state: GameState, player: Player): NightPrompt {
  const demon = state.players.find((p) => ROLES[p.role].type === "demon");
  const minions = state.players.filter((p) => ROLES[p.role].type === "minion" && p.id !== player.id);
  addJournal(
    state,
    player.id,
    `You are evil. The Demon is ${demon?.name ?? "unknown"}. Fellow Minions: ${minions.map((m) => m.name).join(", ") || "none"}.`,
  );
  return {
    kind: "evilInfo",
    title: "Minion info",
    body: "You learn the Demon and your fellow Minions.",
    evilInfo: {
      demonName: demon?.name,
      minionNames: minions.map((m) => m.name),
    },
  };
}

function demonInfoPrompt(state: GameState): NightPrompt {
  const demon = state.players.find((p) => ROLES[p.role].type === "demon");
  const minions = state.players.filter((p) => ROLES[p.role].type === "minion");
  const bluffs = state.demonBluffs.map(roleName);
  if (demon) {
    addJournal(
      state,
      demon.id,
      `Your Minions: ${minions.map((m) => m.name).join(", ") || "none"}. Bluffs: ${bluffs.join(", ")}.`,
    );
  }
  return {
    kind: "evilInfo",
    title: "Demon info",
    body: "You learn your Minions and three good characters not in play.",
    evilInfo: {
      minionNames: minions.map((m) => m.name),
      bluffs,
    },
  };
}

function washerwomanInfo(state: GameState, player: Player): string[] {
  const truthful = !isImpaired(player);
  const othersAll = state.players.filter((p) => p.id !== player.id);
  const pool = truthful
    ? othersAll.filter(
        (p) =>
          ROLES[p.role].type === "townsfolk" ||
          (p.role === "spy" && registersAsType(state, p, "townsfolk", "washerwoman")),
      )
    : othersAll;
  const subject = pool.length > 0 ? pickOne(state, pool) : pickOne(state, othersAll);
  const shown: RoleId = truthful
    ? ROLES[subject.role].type === "townsfolk"
      ? subject.role
      : pickOne(state, TOWNSFOLK_IDS.filter((id) => id !== "washerwoman"))
    : pickOne(state, TOWNSFOLK_IDS);
  const others = othersAll.filter((p) => p.id !== subject.id);
  const decoy = pickOne(state, others);
  const pair = shuffle(state, [subject, decoy]);
  const lines = [
    `One of ${pair[0]!.name} or ${pair[1]!.name} is the ${roleName(shown)}.`,
  ];
  addJournal(state, player.id, lines[0]!);
  return lines;
}

function librarianInfo(state: GameState, player: Player): string[] {
  const truthful = !isImpaired(player);
  const othersAll = state.players.filter((p) => p.id !== player.id);
  const outsiders = othersAll.filter((p) => {
    if (p.role === "drunk") return true;
    if (p.role === "spy") return registersAsType(state, p, "outsider", "librarian");
    return ROLES[p.role].type === "outsider" || (p.role === "recluse" && registersAsType(state, p, "outsider", "librarian"));
  });
  if (truthful && outsiders.length === 0) {
    const lines = ["Zero Outsiders are in play."];
    addJournal(state, player.id, lines[0]!);
    return lines;
  }
  if (!truthful && chance(state, 0.35)) {
    const lines = ["Zero Outsiders are in play."];
    addJournal(state, player.id, lines[0]!);
    return lines;
  }
  const subject = outsiders.length > 0 && truthful ? pickOne(state, outsiders) : pickOne(state, othersAll);
  const shown: RoleId =
    truthful && (subject.role === "drunk" || ROLES[subject.role].type === "outsider")
      ? subject.role === "drunk"
        ? "drunk"
        : subject.role
      : pickOne(state, ["butler", "drunk", "recluse", "saint"]);
  const decoy = pickOne(
    state,
    othersAll.filter((p) => p.id !== subject.id),
  );
  const pair = shuffle(state, [subject, decoy]);
  const lines = [`One of ${pair[0]!.name} or ${pair[1]!.name} is the ${roleName(shown)}.`];
  addJournal(state, player.id, lines[0]!);
  return lines;
}

function investigatorInfo(state: GameState, player: Player): string[] {
  const truthful = !isImpaired(player);
  const othersAll = state.players.filter((p) => p.id !== player.id);
  const minions = othersAll.filter((p) => {
    if (ROLES[p.role].type === "minion") {
      if (p.role === "spy" && truthful) return !registersAsType(state, p, "townsfolk", "investigator") || chance(state, 0.4);
      return true;
    }
    if (p.role === "recluse" && truthful) return registersAsType(state, p, "minion", "investigator");
    return false;
  });
  const fallbackMinions = othersAll.filter((p) => ROLES[p.role].type === "minion");
  const truthfulPool = minions.length > 0 ? minions : fallbackMinions;
  const subject = truthful && truthfulPool.length > 0 ? pickOne(state, truthfulPool) : pickOne(state, othersAll);
  const shown: RoleId =
    truthful && ROLES[subject.role].type === "minion"
      ? subject.role
      : pickOne(state, ["poisoner", "spy", "scarletwoman", "baron"]);
  const decoy = pickOne(
    state,
    othersAll.filter((p) => p.id !== subject.id),
  );
  const pair = shuffle(state, [subject, decoy]);
  const lines = [`One of ${pair[0]!.name} or ${pair[1]!.name} is the ${roleName(shown)}.`];
  addJournal(state, player.id, lines[0]!);
  return lines;
}

function chefInfo(state: GameState, player: Player): string[] {
  const truthful = !isImpaired(player);
  const seats = seatedPlayers(state);
  const evilFlags = seats.map((seat) => (truthful ? registersAsEvil(state, seat, "chef") : chance(state, 0.5)));
  let pairs = 0;
  for (let i = 0; i < seats.length; i += 1) {
    if (evilFlags[i] && evilFlags[(i + 1) % seats.length]) pairs += 1;
  }
  if (!truthful) {
    pairs = Math.max(0, Math.min(seats.length, pairs + (chance(state, 0.5) ? 1 : -1)));
  }
  const lines = [`There ${pairs === 1 ? "is" : "are"} ${pairs} pair${pairs === 1 ? "" : "s"} of evil players.`];
  addJournal(state, player.id, lines[0]!);
  return lines;
}

function empathInfo(state: GameState, player: Player): string[] {
  const truthful = !isImpaired(player);
  const neighbours = aliveNeighbours(state, player);
  let evil = 0;
  for (const neighbour of neighbours) {
    if (truthful ? registersAsEvil(state, neighbour, "empath") : chance(state, 0.5)) evil += 1;
  }
  if (!truthful && evil === neighbours.filter((n) => ROLES[n.role].alignment === "evil").length) {
    evil = (evil + 1) % 3;
  }
  const lines = [`${evil} of your alive neighbours ${evil === 1 ? "is" : "are"} evil.`];
  addJournal(state, player.id, lines[0]!);
  return lines;
}

function fortuneTellerInfo(state: GameState, player: Player): string[] {
  const truthful = !isImpaired(player);
  const picks = state.nightActions.fortuneTellerPicks.map((id) => requirePlayer(state, id));
  const yes = truthful
    ? picks.some((p) => registersAsDemon(state, p, "fortuneteller"))
    : !picks.some((p) => ROLES[p.role].type === "demon" || p.id === state.redHerringId) || chance(state, 0.5);
  const names = picks.map((p) => p.name).join(" and ");
  const lines = [yes ? `Yes. ${names} ping as a Demon.` : `No. Neither ${names} is a Demon.`];
  addJournal(state, player.id, lines[0]!);
  return lines;
}

function ravenkeeperInfo(state: GameState, player: Player): string[] {
  const target = requirePlayer(state, state.nightActions.ravenkeeperTargetId!);
  const truthful = !isImpaired(player);
  const shown = truthful ? shownCharacter(state, target, "ravenkeeper") : pickOne(state, Object.keys(ROLES) as RoleId[]);
  const lines = [`${target.name} is the ${roleName(shown)}.`];
  addJournal(state, player.id, lines[0]!);
  return lines;
}

function undertakerInfo(state: GameState, player: Player): string[] {
  const executed = requirePlayer(state, state.nightActions.executedTodayId!);
  const truthful = !isImpaired(player);
  const shown = truthful
    ? shownCharacter(state, executed, "undertaker")
    : pickOne(state, Object.keys(ROLES) as RoleId[]);
  const lines = [`${executed.name} was executed and is the ${roleName(shown)}.`];
  addJournal(state, player.id, lines[0]!);
  return lines;
}

function grimoireForSpy(state: GameState) {
  return seatedPlayers(state).map((p) => ({
    playerId: p.id,
    name: p.name,
    seat: p.seat,
    alive: p.alive,
    role: p.role,
    roleName: roleName(p.role),
    believedRole: p.believedRole,
    believedRoleName: roleName(p.believedRole),
    alignment: ROLES[p.role].alignment,
    poisoned: p.poisoned,
    isDrunk: p.role === "drunk" || Boolean(p.drunk),
    isRedHerring: state.redHerringId === p.id,
  }));
}

function ravenkeeperDiedTonight(state: GameState): boolean {
  return state.players.some(
    (p) => actingRole(p) === "ravenkeeper" && state.nightActions.deathsTonight.includes(p.id),
  );
}

function scarletWomanJustTurned(state: GameState): boolean {
  return state.pendingScarletWoman;
}

export function handleNightChoose(state: GameState, playerId: string, targetIds: string[]): void {
  if (state.phase !== "night") throw new Error("It is not night");
  if (state.nightStepEndsAt && Date.now() >= state.nightStepEndsAt && holdsNightWindow(state)) {
    throw new Error("Night actions are locked");
  }
  const step = state.nightWaveSteps?.[playerId] ?? currentNightStep(state);
  if (!step) throw new Error("No night step");
  const actor = playerById(state, playerId);
  const prompt = state.nightChoosePrompts?.[playerId] ?? state.nightPrompts[playerId];
  if (!actor || !prompt || prompt.kind !== "choose") {
    throw new Error("It is not your night action");
  }
  const unique = [...new Set(targetIds)];
  const needed = prompt.chooseCount ?? 1;
  if (unique.length > needed) throw new Error(`Choose ${needed} player${needed === 1 ? "" : "s"}`);
  assertLegalNightChoice(state, actor, prompt, unique);
  saveNightPick(state, actor, step, prompt, unique);
  markReady(state, playerId);
}

function saveNightPick(
  state: GameState,
  actor: Player,
  step: NightStepId,
  prompt: NightPrompt,
  targetIds: string[],
): void {
  const skipped = targetIds.length === 0 && Boolean(prompt.allowSkip);
  const needed = prompt.chooseCount ?? 1;
  state.nightPendingPicks ??= {};
  state.nightPendingPicks[actor.id] = { targetIds, skipped };
  state.nightChoosePrompts ??= {};
  state.nightChoosePrompts[actor.id] = prompt;

  if (step === "fortuneTeller") {
    state.nightActions.fortuneTellerPicks = targetIds.length === 2 ? targetIds : [];
  } else if (step === "ravenkeeper") {
    state.nightActions.ravenkeeperTargetId = targetIds[0] ?? null;
  } else if (step === "poisoner") {
    state.nightActions.poisonTargetId = targetIds[0] ?? null;
  } else if (step === "monk") {
    state.nightActions.monkTargetId = targetIds[0] ?? null;
  } else if (step === "butler") {
    state.nightActions.butlerMasterId = targetIds[0] ?? null;
  } else if (step === "imp") {
    state.nightActions.impTargetId = targetIds[0] ?? null;
  } else if (step === "chambermaid") {
    state.nightActions.chambermaidPicks = targetIds.length === 2 ? targetIds : [];
  } else if (step === "dreamer") {
    state.nightActions.dreamerTargetId = targetIds[0] ?? null;
  } else if (step === "seamstress") {
    state.nightActions.seamstressPicks = targetIds.length === 2 ? targetIds : [];
  }

  if (!skipped && targetIds.length === needed && INFO_AFTER_CHOOSE.has(step)) {
    previewChooseInfo(state, actor, step, prompt);
    return;
  }
  state.nightPrompts[actor.id] = prompt;
}

function previewChooseInfo(state: GameState, actor: Player, step: NightStepId, prompt: NightPrompt): void {
  const journal = state.journals[actor.id] ?? [];
  const before = journal.length;
  let infoLines: string[] | undefined;
  if (step === "artist") {
    const targetId = state.nightPendingPicks?.[actor.id]?.targetIds[0];
    if (targetId) infoLines = previewArtistInfo(state, actor, targetId);
  } else {
    const next = promptFor(state, actor, step);
    if (next.kind === "info") infoLines = next.infoLines;
  }
  state.journals[actor.id] = (state.journals[actor.id] ?? []).slice(0, before);
  state.nightPrompts[actor.id] = infoLines ? { ...prompt, infoLines, body: infoLines.join(" ") } : prompt;
}

function applySavedNightChoice(state: GameState, playerId: string, targetIds: string[]): void {
  const step = state.nightWaveSteps?.[playerId] ?? currentNightStep(state);
  if (!step) throw new Error("No night step");
  const actor = playerById(state, playerId);
  const prompt = state.nightChoosePrompts?.[playerId] ?? state.nightPrompts[playerId];
  if (!actor || !prompt || prompt.kind !== "choose") {
    throw new Error("It is not your night action");
  }
  const unique = [...new Set(targetIds)];
  assertLegalNightChoice(state, actor, prompt, unique);
  if (step === "fortuneTeller") {
    if (unique.length !== 2) throw new Error("Choose two players");
    state.nightActions.fortuneTellerPicks = unique;
    addJournal(state, playerId, `You checked ${unique.map((id) => requirePlayer(state, id).name).join(" and ")}.`);
    state.nightPrompts[playerId] = promptFor(state, actor, step);
    return;
  }
  if (step === "poisoner" || step === "monk" || step === "butler" || step === "imp" || step === "ravenkeeper") {
    if (unique.length !== 1) throw new Error("Choose one player");
    const target = requirePlayer(state, unique[0]!);
    applyNightChoice(state, step, actor, target);
    return;
  }
  extraHandleNightChoose(state, step, actor, unique, killPlayer);
}

function assertLegalNightChoice(
  state: GameState,
  actor: Player,
  prompt: NightPrompt,
  targetIds: string[],
): void {
  if (targetIds.length === 0 && prompt.allowSkip) return;
  if (targetIds.length === 0) return;
  for (const id of targetIds) {
    const target = requirePlayer(state, id);
    if (!isLegalNightTarget(prompt, actor.id, target)) {
      throw new Error("That player cannot be chosen");
    }
  }
}

function applyNightChoice(state: GameState, step: NightStepId, actor: Player, target: Player): void {
  switch (step) {
    case "poisoner":
      state.nightActions.poisonTargetId = target.id;
      addJournal(state, actor.id, `You poisoned ${target.name}.`);
      return;
    case "monk":
      state.nightActions.monkTargetId = target.id;
      addJournal(state, actor.id, `You protected ${target.name}.`);
      return;
    case "butler":
      state.nightActions.butlerMasterId = target.id;
      actor.masterId = target.id;
      addJournal(state, actor.id, `Your master is ${target.name}.`);
      return;
    case "imp":
      state.nightActions.impTargetId = target.id;
      resolveImpAttack(state, actor, target);
      return;
    case "ravenkeeper":
      state.nightActions.ravenkeeperTargetId = target.id;
      state.nightPrompts[actor.id] = promptFor(state, actor, "ravenkeeper");
      return;
    default:
      throw new Error("This night step does not take a choice");
  }
}

function finalizeCurrentWave(state: GameState): void {
  const wave = currentNightWave(state);
  if (!wave) return;
  // Apply Poisoner BEFORE Monk regardless of which player tapped first in Wave 1.
  if (wave.includes("poisoner") && state.nightActions.poisonTargetId) {
    const poisoner = findActingPlayer(state, "poisoner");
    const target = playerById(state, state.nightActions.poisonTargetId);
    if (poisoner && target && !isImpaired(poisoner) && poisoner.role === "poisoner") {
      target.poisoned = true;
    }
  }
  if (wave.includes("monk") && state.nightActions.monkTargetId) {
    const monk = findActingPlayer(state, "monk");
    const target = playerById(state, state.nightActions.monkTargetId);
    if (monk && target && !isImpaired(monk) && monk.role === "monk") {
      target.protected = true;
    }
  }
}

function resolveImpAttack(state: GameState, imp: Player, target: Player): void {
  if (isImpaired(imp) || ROLES[imp.role].type !== "demon") {
    addJournal(state, imp.id, `You chose ${target.name}.`);
    return;
  }
  if (target.protected) {
    addJournal(state, imp.id, `You attacked ${target.name}, but they survived.`);
    return;
  }
  if (target.id === imp.id) {
    killPlayer(state, imp, "night");
    const heirs = livingMinions(state);
    if (heirs.length > 0) {
      const heir = heirs.find((p) => p.role === "scarletwoman") ?? pickOne(state, heirs);
      heir.role = "imp";
      heir.believedRole = "imp";
      state.nightActions.starPassTargetId = heir.id;
      addJournal(state, heir.id, "You are now the Imp.");
      addJournal(state, imp.id, "You killed yourself. A Minion becomes the Imp.");
    } else {
      addJournal(state, imp.id, "You killed yourself.");
    }
    return;
  }
  if (target.role === "soldier" && !isImpaired(target)) {
    addJournal(state, imp.id, `You attacked ${target.name}, but they survived.`);
    return;
  }
  if (target.role === "mayor" && !isImpaired(target) && chance(state, 0.5)) {
    const bouncePool = livingPlayers(state).filter(
      (p) => p.id !== target.id && p.id !== imp.id && !p.protected && !(p.role === "soldier" && !isImpaired(p)),
    );
    if (bouncePool.length > 0) {
      const bounced = pickOne(state, bouncePool);
      killPlayer(state, bounced, "night");
      addJournal(state, imp.id, `You attacked ${target.name}.`);
      return;
    }
    addJournal(state, imp.id, `You attacked ${target.name}, but they survived.`);
    return;
  }
  killPlayer(state, target, "night");
  addJournal(state, imp.id, `You killed ${target.name}.`);
}

export function killPlayer(state: GameState, player: Player, cause: "night" | "execution" | "slayer" | "virgin"): void {
  if (!player.alive) return;
  player.alive = false;
  player.ghostVoteAvailable = true;
  if (player.role === "poisoner") {
    for (const p of state.players) p.poisoned = false;
  }
  if (cause === "night") {
    state.nightActions.deathsTonight.push(player.id);
  }
  if (isDayPhase(state.phase) || cause === "execution" || cause === "slayer" || cause === "virgin") {
    state.nightActions.diedTodayIds ??= [];
    if (!state.nightActions.diedTodayIds.includes(player.id)) {
      state.nightActions.diedTodayIds.push(player.id);
    }
  }
  applyDeathAbilities(state, player);
}

function applyDeathAbilities(state: GameState, player: Player): void {
  if (player.role === "sweetheart" && !isImpaired(player)) {
    const others = livingPlayers(state).filter((p) => p.id !== player.id);
    if (others.length > 0) {
      const drunked = others[state.rngSeed % others.length]!;
      drunked.drunk = true;
      state.sweetheartDrunkId = drunked.id;
    }
  }
}

export function handleNightConfirm(state: GameState, playerId: string): void {
  const prompt = state.nightPrompts[playerId];
  if (!prompt) throw new Error("No prompt");
  markReady(state, playerId);
}

export function handleNightReady(state: GameState, playerId: string): void {
  markReady(state, playerId);
}

export const NIGHT_EXTEND_MS = 5_000;
export const NIGHT_EXTEND_CAP_MS = 10_000;

export function canExtendNight(state: GameState, player: Player): boolean {
  if (state.phase !== "night" || !player.alive || !state.nightStepEndsAt) return false;
  if ((state.nightExtendMs ?? 0) >= NIGHT_EXTEND_CAP_MS) return false;
  if ((state.nightExtendIds ?? []).includes(player.id)) return false;
  return true;
}

export function handleNightExtend(state: GameState, playerId: string): void {
  const player = requirePlayer(state, playerId);
  if (!canExtendNight(state, player)) {
    throw new Error("Night timer cannot be extended");
  }
  const remainingCap = NIGHT_EXTEND_CAP_MS - (state.nightExtendMs ?? 0);
  const added = Math.min(NIGHT_EXTEND_MS, remainingCap);
  state.nightStepEndsAt = (state.nightStepEndsAt ?? Date.now()) + added;
  state.nightExtendMs = (state.nightExtendMs ?? 0) + added;
  state.nightExtendIds = [...(state.nightExtendIds ?? []), playerId];
}

export function markReady(state: GameState, playerId: string): void {
  if (!state.nightReadyIds.includes(playerId)) state.nightReadyIds.push(playerId);
  maybeAdvanceNight(state);
}

function isKnownGhost(state: GameState, player: Player): boolean {
  if (player.role === "zombuul" && player.zombuulFakeDead) return false;
  if (player.keptAbility) return false;
  return !player.alive && !state.nightActions.deathsTonight.includes(player.id);
}

export function maybeAdvanceNight(state: GameState): void {
  if (state.phase !== "night") return;
  for (const player of state.players) {
    const prompt = state.nightPrompts[player.id];
    const isSleeping = !prompt || prompt.kind === "sleep" || prompt.kind === "ready";
    if ((isSleeping || isKnownGhost(state, player)) && !state.nightReadyIds.includes(player.id)) {
      state.nightReadyIds.push(player.id);
    }
  }
  if (holdsNightWindow(state)) return;
  const waiting = state.players.filter((p) => !state.nightReadyIds.includes(p.id));
  if (waiting.length === 0) {
    resolveNightWindow(state);
  }
}

export function skipNightWait(state: GameState): void {
  if (state.phase !== "night") return;
  resolveNightWindow(state);
}

function resolveNightWindow(state: GameState): void {
  if (state.phase !== "night") return;
  const wave = currentNightWave(state);
  const round = state.nightRound;
  if (!wave) {
    finishNight(state);
    return;
  }
  autoFillNightPicks(state);
  commitNightPicks(state);
  if (state.phase !== "night" || state.nightRound !== round) return;
  for (const player of state.players) {
    if (!state.nightReadyIds.includes(player.id)) state.nightReadyIds.push(player.id);
  }
  state.nightStepEndsAt = null;
  advanceNightStep(state);
}

function autoFillNightPicks(state: GameState): void {
  for (const [playerId, prompt] of Object.entries(state.nightChoosePrompts ?? {})) {
    const pending = state.nightPendingPicks?.[playerId];
    const needed = prompt.chooseCount ?? 1;
    if (pending?.skipped || (pending && pending.targetIds.length === needed)) continue;
    if (prompt.allowSkip && (!pending || pending.targetIds.length === 0)) {
      saveNightPick(state, requirePlayer(state, playerId), state.nightWaveSteps![playerId]!, prompt, []);
      continue;
    }
    const kept = (pending?.targetIds ?? []).filter((id) => {
      const target = playerById(state, id);
      return Boolean(target && isLegalNightTarget(prompt, playerId, target));
    });
    const candidates = shuffle(
      state,
      state.players.filter(
        (p) => isLegalNightTarget(prompt, playerId, p) && !kept.includes(p.id),
      ),
    );
    const filled = [...kept, ...candidates.map((p) => p.id)].slice(0, needed);
    if (filled.length < needed) {
      if (prompt.allowSkip) {
        saveNightPick(state, requirePlayer(state, playerId), state.nightWaveSteps![playerId]!, prompt, []);
      }
      continue;
    }
    saveNightPick(state, requirePlayer(state, playerId), state.nightWaveSteps![playerId]!, prompt, filled);
  }
}

function commitNightPicks(state: GameState): void {
  const wave = currentNightWave(state) ?? [];
  for (const step of wave) {
    for (const [playerId, actorStep] of Object.entries(state.nightWaveSteps ?? {})) {
      if (actorStep !== step) continue;
      const prompt = state.nightChoosePrompts?.[playerId];
      if (!prompt) continue;
      const pending = state.nightPendingPicks?.[playerId];
      const targetIds = pending?.skipped ? [] : pending?.targetIds ?? [];
      applySavedNightChoice(state, playerId, targetIds);
    }
  }
}

export function advanceNightStep(state: GameState): void {
  if (state.phase !== "night") return;
  finalizeCurrentWave(state);
  state.nightIndex += 1;
  const total = state.nightWaves && state.nightWaves.length > 0 ? state.nightWaves.length : state.nightQueue.length;
  if (state.nightIndex >= total) {
    finishNight(state);
    return;
  }
  openCurrentNightStep(state);
}

export function finishNight(state: GameState): void {
  const deaths = state.nightActions.deathsTonight
    .map((id) => playerById(state, id))
    .filter((p): p is Player => Boolean(p));
  state.dawnDeaths = deaths.map((p) => p.id);
  state.dawnMessage =
    deaths.length === 0 ? "No one died in the night." : `${deaths.map((p) => p.name).join(", ")} died in the night.`;
  addPublicLog(state, state.dawnMessage, deaths.length > 0 ? "death" : "phase", "dawn");
  for (const player of state.players) {
    addJournal(state, player.id, state.dawnMessage, false, "dawn");
  }
  state.phase = "dawn";
  state.nightPrompts = {};
  state.nightStepEndsAt = null;
  state.discussionEndsAt = Date.now() + 7000;
  maybeScarletWoman(state);
  checkWinCondition(state);
}

export function beginDayFromDawn(state: GameState): void {
  if (state.phase !== "dawn") return;
  if (checkWinCondition(state)) return;
  state.phase = "discussion";
  state.dayNumber += 1;
  state.discussionPaused = false;
  state.discussionRemainingMs = state.settings.discussionSeconds * 1000;
  state.discussionEndsAt = Date.now() + state.discussionRemainingMs;
  state.nominationsToday = [];
  state.onBlockId = null;
  state.onBlockVotes = 0;
  state.currentNomination = null;
  state.executionMessage = null;
  state.daySkipIds = [];
  state.nightActions.diedTodayIds = [];
  for (const player of state.players) {
    player.nominatedToday = false;
    player.beenNominatedToday = false;
    player.hasVotedThisNomination = false;
    player.currentVote = null;
  }
  addPublicLog(state, `Day ${state.dayNumber} discussion begins.`, "phase");
  addJournalAll(state, `Day ${state.dayNumber} discussion begins.`);
}
