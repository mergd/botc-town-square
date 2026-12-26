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
import { ROLES, roleName } from "./roles";
import { getScript } from "./scripts";
import {
  ensureStorytellerState,
  falseChefPairs,
  falseEmpathCount,
  falseFortuneTellerYes,
  falseInvestigatorPair,
  falseLibrarianResult,
  falseShownCharacter,
  falseWasherwomanPair,
  mayorBounceChance,
  pickMayorBounceTarget,
  refreshStorytellerNarrative,
  shouldShowTrueImpairedInfo,
  spyPersonaRole,
} from "./storyteller";
import {
  extraActorsForStep,
  extraBeginNightReset,
  extraChoosePromptFor,
  extraHandleNightChoose,
  extraPromptFor,
  extraStepIsRelevant,
} from "./nightExtras";
import { emptyNightActions } from "./setup";
import { applyTravellerNightChoice, travellerNightPrompt } from "./travellers";
import type { GameState, NightPrompt, NightStepId, Player, RoleId } from "./types";
import { checkWinCondition, maybeScarletWoman } from "./win";

export const DEFAULT_NIGHT_SECONDS = 20;

const SLEEP_PROMPT: NightPrompt = {
  kind: "sleep",
  title: "Night falls",
  body: "Browse your Journal or Town notes until dawn.",
};

function nightWindowMs(state: GameState): number {
  const secs = state.settings.nightSeconds ?? DEFAULT_NIGHT_SECONDS;
  return Math.max(5, Math.min(120, secs)) * 1000;
}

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
      return withTravellerWave(state, [...(merged.length > 0 ? [merged] : []), ...tail]);
    }
    return withTravellerWave(state, waves);
  }

  const waves = script.otherNightWaves.map(filterWave).filter((w) => w.length > 0);
  return withTravellerWave(state, waves);
}

function withTravellerWave(state: GameState, waves: NightStepId[][]): NightStepId[][] {
  const travellerSteps = (["bureaucrat", "thief"] as NightStepId[]).filter((step) =>
    stepIsRelevant(state, step),
  );
  if (travellerSteps.length === 0) return waves;
  return [travellerSteps, ...waves];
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
    case "bureaucrat":
      return state.players.some((p) => p.alive && p.role === "bureaucrat" && !isImpaired(p));
    case "thief":
      return state.players.some((p) => p.alive && p.role === "thief" && !isImpaired(p));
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
  state.bureaucratTargetId = null;
  state.thiefTargetId = null;
  state.currentExile = null;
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
  state.nightRound = 1;
  state.nightReadyIds = [];
  state.nightDrafts = {};
  state.dawnDeaths = [];
  state.dawnMessage = "";
  state.onBlockId = null;
  state.onBlockVotes = 0;
  state.executionMessage = null;
  state.lastSlayerShot = null;
  state.lastAnnouncement = null;
  ensureStorytellerState(state);
  addPublicLog(state, `Night ${state.nightNumber} begins.`, "phase");
  addJournalAll(state, `Night ${state.nightNumber} begins.`);
  openFixedNightWindow(state);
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

/** Pure choose-prompt builder (never mutates state or writes journal entries). */
export function choosePromptFor(
  state: GameState,
  player: Player,
  step: NightStepId,
  upcomingNightNumber = state.nightNumber,
): NightPrompt | null {
  switch (step) {
    case "poisoner":
      return {
        kind: "choose",
        title: "Poisoner",
        body: "Choose a player to poison until dusk.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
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
    case "fortuneTeller":
      return {
        kind: "choose",
        title: "Fortune Teller",
        body: "Choose 2 players. You will learn if either is a Demon at dawn.",
        chooseCount: 2,
        allowSelf: true,
        allowDead: true,
      };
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
    case "imp":
      return {
        kind: "choose",
        title: "Imp",
        body: "Choose a player to kill. Choosing yourself passes the Imp to a Minion.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    case "ravenkeeper":
      return {
        kind: "choose",
        title: "Ravenkeeper",
        body: "If you die tonight, choose a player to learn their character at dawn.",
        chooseCount: 1,
        allowSelf: true,
        allowDead: true,
      };
    case "bureaucrat":
      return travellerNightPrompt(player, "bureaucrat");
    case "thief":
      return travellerNightPrompt(player, "thief");
    default:
      return extraChoosePromptFor(state, player, step, upcomingNightNumber);
  }
}

function draftActorsForStep(state: GameState, step: NightStepId): Player[] {
  // Ravenkeeper picks a contingency target during the fixed window before Demon kills resolve.
  if (step === "ravenkeeper") {
    const rk = findActingPlayer(state, "ravenkeeper");
    return rk ? [rk] : [];
  }
  return actorsForStep(state, step);
}

/** Pure helper returning the upcoming night's choose prompt during daytime, if this player has one. */
export function dayPrePickPromptFor(state: GameState, player: Player): NightPrompt | null {
  if (state.phase !== "discussion" && state.phase !== "nominations") return null;
  if (!player.alive && !player.keptAbility && !(player.role === "zombuul" && player.zombuulFakeDead)) {
    return null;
  }
  const script = getScript(state.settings.scriptId);
  const nextNight = state.nightNumber + 1;
  const travellerSteps: NightStepId[] = ["bureaucrat", "thief"];
  const allSteps = [...travellerSteps, ...script.otherNightWaves.flat()];

  for (const step of allSteps) {
    if (step === "godfather") {
      const diedIds = state.nightActions.diedTodayIds ?? [];
      const outsiderDied = diedIds.some((id) => {
        const p = playerById(state, id);
        return Boolean(p && ROLES[p.role].type === "outsider");
      });
      if (!outsiderDied) continue;
    }
    if (step === "zombuul" && (state.nightActions.diedTodayIds ?? []).length > 0) {
      continue;
    }
    const actors = draftActorsForStep(state, step);
    if (!actors.some((a) => a.id === player.id)) continue;
    const prompt = choosePromptFor(state, player, step, nextNight);
    if (prompt && prompt.kind === "choose") return prompt;
  }
  return null;
}

function buildFirstNightEvilInfo(state: GameState): Record<string, NightPrompt["evilInfo"]> {
  const result: Record<string, NightPrompt["evilInfo"]> = {};
  const teensy = state.settings.teensyville || state.players.length <= 6;
  if (state.nightNumber !== 1) return result;
  const script = getScript(state.settings.scriptId);

  if (!teensy) {
    const demon = state.players.find((p) => p.alive && ROLES[p.role].type === "demon");
    const allMinions = state.players.filter((p) => ROLES[p.role].type === "minion");
    const bluffs = state.demonBluffs.map(roleName);

    if (demon) {
      addJournal(
        state,
        demon.id,
        `Your Minions: ${allMinions.map((m) => m.name).join(", ") || "none"}. Bluffs: ${bluffs.join(", ")}.`,
      );
      result[demon.id] = {
        minionNames: allMinions.map((m) => m.name),
        bluffs,
      };
    }

    for (const minion of allMinions) {
      if (!minion.alive) continue;
      const fellows = allMinions.filter((m) => m.id !== minion.id);
      addJournal(
        state,
        minion.id,
        `You are evil. The Demon is ${demon?.name ?? "unknown"}. Fellow Minions: ${fellows.map((m) => m.name).join(", ") || "none"}.`,
      );
      result[minion.id] = {
        demonName: demon?.name,
        minionNames: fellows.map((m) => m.name),
      };
    }
  }

  // Lunatic believes they are the Demon on Night 1 and sees fake Minions & bluffs.
  const lunatic = findActingPlayer(state, "lunatic");
  if (lunatic && !result[lunatic.id]) {
    const fakeMinions = shuffle(
      state,
      state.players.filter((p) => p.id !== lunatic.id),
    )
      .slice(0, 1)
      .map((p) => p.name);
    const fakeBluffs = shuffle(state, script.townsfolk).slice(0, 3).map(roleName);
    result[lunatic.id] = { minionNames: fakeMinions, bluffs: fakeBluffs };
  }

  return result;
}

export function openFixedNightWindow(state: GameState): void {
  state.nightReadyIds = [];
  state.nightPrompts = {};
  state.nightWaveSteps = {};
  state.nightDrafts = {};
  state.nightStepEndsAt = Date.now() + nightWindowMs(state);

  if (state.pendingScarletWoman) {
    state.pendingScarletWoman = false;
    const newImp = state.players.find((p) => p.alive && p.role === "imp");
    if (newImp) {
      addJournal(state, newImp.id, "The Demon has died. You are now the Imp.");
    }
  }

  const firstNightEvil = buildFirstNightEvilInfo(state);
  const prePicks = state.dayPrePicks ?? {};
  const waves = state.nightWaves ?? [];

  for (const wave of waves) {
    for (const step of wave) {
      const actors = draftActorsForStep(state, step);
      for (const actor of actors) {
        if (state.nightWaveSteps[actor.id]) continue;
        const prompt = choosePromptFor(state, actor, step);
        if (!prompt) continue;
        const evilInfo = firstNightEvil[actor.id];
        state.nightWaveSteps[actor.id] = step;
        state.nightPrompts[actor.id] = evilInfo ? { ...prompt, evilInfo } : prompt;

        // Seed night draft from optional day-time pre-pick if still legal
        const saved = prePicks[actor.id];
        if (saved && saved.length > 0) {
          const valid = [...new Set(saved)].filter((id) => {
            const target = playerById(state, id);
            return Boolean(target && isLegalNightTarget(prompt, actor.id, target));
          });
          if (valid.length > 0 && valid.length <= (prompt.chooseCount ?? 1)) {
            state.nightDrafts[actor.id] = valid;
          }
        }
      }
    }
  }

  state.dayPrePicks = {};

  for (const player of state.players) {
    if (!state.nightPrompts[player.id]) {
      const evilInfo = firstNightEvil[player.id];
      state.nightPrompts[player.id] = evilInfo
        ? {
            kind: "evilInfo",
            title: ROLES[player.role].type === "minion" ? "Minion info" : "Demon info",
            body:
              ROLES[player.role].type === "minion"
                ? "You learn the Demon and your fellow Minions."
                : "You learn your Minions and three good characters not in play.",
            evilInfo,
          }
        : SLEEP_PROMPT;
    }
  }
}

export function openCurrentNightStep(state: GameState): void {
  openFixedNightWindow(state);
}

function firstNightMinionEvilInfo(state: GameState, player: Player) {
  const teensy = state.settings.teensyville || state.players.length <= 6;
  if (state.nightNumber !== 1 || teensy || ROLES[player.role].type !== "minion") {
    return undefined;
  }
  const demon = state.players.find((p) => ROLES[p.role].type === "demon");
  const minions = state.players.filter((p) => ROLES[p.role].type === "minion" && p.id !== player.id);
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
    case "bureaucrat":
      return travellerNightPrompt(player, "bureaucrat");
    case "thief":
      return travellerNightPrompt(player, "thief");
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
    case "bureaucrat":
      return state.players.find((p) => p.alive && p.role === "bureaucrat" && !isImpaired(p));
    case "thief":
      return state.players.find((p) => p.alive && p.role === "thief" && !isImpaired(p));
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
  const impaired = isImpaired(player);
  const truthful = !impaired || shouldShowTrueImpairedInfo(state);
  const script = getScript(state.settings.scriptId);
  const othersAll = state.players.filter((p) => p.id !== player.id);
  if (!truthful) {
    const fake = falseWasherwomanPair(state, player);
    const pair = shuffle(state, [fake.subject, fake.decoy]);
    const lines = [`One of ${pair[0]!.name} or ${pair[1]!.name} is the ${roleName(fake.shown)}.`];
    addJournal(state, player.id, lines[0]!);
    return lines;
  }
  const pool = othersAll.filter(
    (p) =>
      ROLES[p.role].type === "townsfolk" ||
      (p.role === "spy" && registersAsType(state, p, "townsfolk", "washerwoman")),
  );
  const subject = pool.length > 0 ? pickOne(state, pool) : pickOne(state, othersAll);
  const shown: RoleId =
    ROLES[subject.role].type === "townsfolk"
      ? subject.role
      : subject.role === "spy"
        ? spyPersonaRole(state)
        : pickOne(
            state,
            script.townsfolk.filter((id) => id !== "washerwoman"),
          );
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
  const impaired = isImpaired(player);
  const truthful = !impaired || shouldShowTrueImpairedInfo(state);
  const script = getScript(state.settings.scriptId);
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
  if (!truthful) {
    const fake = falseLibrarianResult(state, player);
    if (fake.kind === "zero") {
      const lines = ["Zero Outsiders are in play."];
      addJournal(state, player.id, lines[0]!);
      return lines;
    }
    const pair = shuffle(state, [fake.subject, fake.decoy]);
    const lines = [`One of ${pair[0]!.name} or ${pair[1]!.name} is the ${roleName(fake.shown)}.`];
    addJournal(state, player.id, lines[0]!);
    return lines;
  }
  const subject = outsiders.length > 0 ? pickOne(state, outsiders) : pickOne(state, othersAll);
  const shown: RoleId =
    subject.role === "drunk" || ROLES[subject.role].type === "outsider"
      ? subject.role === "drunk"
        ? "drunk"
        : subject.role
      : subject.role === "spy"
        ? spyPersonaRole(state)
        : pickOne(state, script.outsiders);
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
  const impaired = isImpaired(player);
  const truthful = !impaired || shouldShowTrueImpairedInfo(state);
  const script = getScript(state.settings.scriptId);
  const othersAll = state.players.filter((p) => p.id !== player.id);
  if (!truthful) {
    const fake = falseInvestigatorPair(state, player);
    const pair = shuffle(state, [fake.subject, fake.decoy]);
    const lines = [`One of ${pair[0]!.name} or ${pair[1]!.name} is the ${roleName(fake.shown)}.`];
    addJournal(state, player.id, lines[0]!);
    return lines;
  }
  const minions = othersAll.filter((p) => {
    if (ROLES[p.role].type === "minion") {
      if (p.role === "spy") return !registersAsType(state, p, "townsfolk", "investigator") || chance(state, 0.4);
      return true;
    }
    if (p.role === "recluse") return registersAsType(state, p, "minion", "investigator");
    return false;
  });
  const fallbackMinions = othersAll.filter((p) => ROLES[p.role].type === "minion");
  const truthfulPool = minions.length > 0 ? minions : fallbackMinions;
  const subject = truthfulPool.length > 0 ? pickOne(state, truthfulPool) : pickOne(state, othersAll);
  const shown: RoleId =
    ROLES[subject.role].type === "minion" ? subject.role : pickOne(state, script.minions);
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
  const impaired = isImpaired(player);
  const truthful = !impaired || shouldShowTrueImpairedInfo(state);
  const seats = seatedPlayers(state);
  const evilFlags = seats.map((seat) => registersAsEvil(state, seat, "chef"));
  let pairs = 0;
  for (let i = 0; i < seats.length; i += 1) {
    if (evilFlags[i] && evilFlags[(i + 1) % seats.length]) pairs += 1;
  }
  if (!truthful) pairs = falseChefPairs(state, pairs);
  const lines = [`There ${pairs === 1 ? "is" : "are"} ${pairs} pair${pairs === 1 ? "" : "s"} of evil players.`];
  addJournal(state, player.id, lines[0]!);
  return lines;
}

function empathInfo(state: GameState, player: Player): string[] {
  const impaired = isImpaired(player);
  const truthful = !impaired || shouldShowTrueImpairedInfo(state);
  const neighbours = aliveNeighbours(state, player);
  let evil = 0;
  if (truthful) {
    for (const neighbour of neighbours) {
      if (registersAsEvil(state, neighbour, "empath")) evil += 1;
    }
  } else {
    evil = falseEmpathCount(state, player, neighbours);
  }
  const lines = [`${evil} of your alive neighbours ${evil === 1 ? "is" : "are"} evil.`];
  addJournal(state, player.id, lines[0]!);
  return lines;
}

function fortuneTellerInfo(state: GameState, player: Player): string[] {
  const impaired = isImpaired(player);
  const truthful = !impaired || shouldShowTrueImpairedInfo(state);
  const picks = state.nightActions.fortuneTellerPicks.map((id) => requirePlayer(state, id));
  const yes = truthful
    ? picks.some((p) => registersAsDemon(state, p, "fortuneteller"))
    : falseFortuneTellerYes(state, picks);
  const names = picks.map((p) => p.name).join(" and ");
  const lines = [yes ? `Yes. ${names} ping as a Demon.` : `No. Neither ${names} is a Demon.`];
  addJournal(state, player.id, lines[0]!);
  return lines;
}

function ravenkeeperInfo(state: GameState, player: Player): string[] {
  const target = requirePlayer(state, state.nightActions.ravenkeeperTargetId!);
  const impaired = isImpaired(player);
  const truthful = !impaired || shouldShowTrueImpairedInfo(state);
  const shown = truthful ? shownCharacter(state, target, "ravenkeeper") : falseShownCharacter(state, target);
  const lines = [`${target.name} is the ${roleName(shown)}.`];
  addJournal(state, player.id, lines[0]!);
  return lines;
}

function undertakerInfo(state: GameState, player: Player): string[] {
  const executed = requirePlayer(state, state.nightActions.executedTodayId!);
  const impaired = isImpaired(player);
  const truthful = !impaired || shouldShowTrueImpairedInfo(state);
  const shown = truthful
    ? shownCharacter(state, executed, "undertaker")
    : falseShownCharacter(state, executed);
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
    alignment: p.alignmentOverride ?? ROLES[p.role].alignment,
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

/** Auto-saves the player's target selection for the current fixed night window (never finishes night early). */
export function handleNightChoose(state: GameState, playerId: string, targetIds: string[]): void {
  if (state.phase !== "night") throw new Error("It is not night");
  const actor = playerById(state, playerId);
  const prompt = state.nightPrompts[playerId];
  if (!actor || !prompt || prompt.kind !== "choose") {
    throw new Error("It is not your night action");
  }
  const unique = [...new Set(targetIds)];
  state.nightDrafts ??= {};
  if (unique.length === 0) {
    if (prompt.allowSkip) {
      state.nightDrafts[playerId] = [];
    } else {
      delete state.nightDrafts[playerId];
    }
    return;
  }
  const maxCount = prompt.chooseCount ?? 1;
  if (unique.length > maxCount) {
    throw new Error(`Choose at most ${maxCount} player${maxCount === 1 ? "" : "s"}`);
  }
  assertLegalNightChoice(state, actor, prompt, unique);
  state.nightDrafts[playerId] = unique;
}

/** Saves or clears an optional day-time pre-pick for the upcoming night. */
export function handleNightPrePick(state: GameState, playerId: string, targetIds: string[]): void {
  if (state.phase !== "discussion" && state.phase !== "nominations") {
    throw new Error("Pre-picking is only available during the day");
  }
  const actor = playerById(state, playerId);
  if (!actor) throw new Error("Unknown player");
  const prompt = dayPrePickPromptFor(state, actor);
  if (!prompt || prompt.kind !== "choose") {
    throw new Error("You don't have a night target to pre-pick");
  }
  const unique = [...new Set(targetIds)];
  state.dayPrePicks ??= {};
  if (unique.length === 0) {
    delete state.dayPrePicks[playerId];
    return;
  }
  const maxCount = prompt.chooseCount ?? 1;
  if (unique.length > maxCount) {
    throw new Error(`Choose at most ${maxCount} player${maxCount === 1 ? "" : "s"}`);
  }
  assertLegalNightChoice(state, actor, prompt, unique);
  state.dayPrePicks[playerId] = unique;
}

function assertLegalNightChoice(
  state: GameState,
  actor: Player,
  prompt: NightPrompt,
  targetIds: string[],
): void {
  if (targetIds.length === 0 && prompt.allowSkip) return;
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
  if (target.role === "mayor" && !isImpaired(target) && chance(state, mayorBounceChance(state))) {
    const bounced = pickMayorBounceTarget(state, target, imp);
    if (bounced) {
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

export function killPlayer(
  state: GameState,
  player: Player,
  cause: "night" | "execution" | "slayer" | "virgin" | "exile" | "gunslinger",
): void {
  if (!player.alive) return;
  player.alive = false;
  player.ghostVoteAvailable = true;
  if (player.role === "poisoner") {
    for (const p of state.players) p.poisoned = false;
  }
  if (cause === "night") {
    state.nightActions.deathsTonight.push(player.id);
  }
  if (
    isDayPhase(state.phase) ||
    cause === "execution" ||
    cause === "slayer" ||
    cause === "virgin" ||
    cause === "exile" ||
    cause === "gunslinger"
  ) {
    state.nightActions.diedTodayIds ??= [];
    if (!state.nightActions.diedTodayIds.includes(player.id)) {
      state.nightActions.diedTodayIds.push(player.id);
    }
  }
  applyDeathAbilities(state, player);
  refreshStorytellerNarrative(state);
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

export function handleNightConfirm(_state: GameState, _playerId: string): void {
  // Fixed night window: no confirm tap required; night resolves automatically at 0:00.
}

export function handleNightReady(_state: GameState, _playerId: string): void {
  // Fixed night window: no ready tap required; night resolves automatically at 0:00.
}

export function markReady(_state: GameState, _playerId: string): void {
  // Fixed night window never finishes early.
}

export function maybeAdvanceNight(_state: GameState): void {
  // Fixed night window never finishes early.
}

function recordWokeInNight(state: GameState, playerId: string): void {
  state.nightActions.wokeTonightIds ??= [];
  if (!state.nightActions.wokeTonightIds.includes(playerId)) {
    state.nightActions.wokeTonightIds.push(playerId);
  }
}

function executeResolvedChoice(
  state: GameState,
  step: NightStepId,
  actor: Player,
  picks: string[],
): void {
  recordWokeInNight(state, actor.id);
  if (step === "fortuneTeller") {
    if (picks.length !== 2) return;
    state.nightActions.fortuneTellerPicks = picks;
    addJournal(state, actor.id, `You checked ${picks.map((id) => requirePlayer(state, id).name).join(" and ")}.`);
    fortuneTellerInfo(state, actor);
    return;
  }
  if (step === "ravenkeeper") {
    if (picks.length !== 1) return;
    state.nightActions.ravenkeeperTargetId = picks[0]!;
    ravenkeeperInfo(state, actor);
    return;
  }
  if (step === "bureaucrat" || step === "thief") {
    if (picks.length !== 1) return;
    applyTravellerNightChoice(state, step, actor, requirePlayer(state, picks[0]!));
    return;
  }
  if (step === "poisoner" || step === "monk" || step === "butler" || step === "imp") {
    if (picks.length !== 1) return;
    applyNightChoice(state, step, actor, requirePlayer(state, picks[0]!));
    return;
  }
  extraHandleNightChoose(state, step, actor, picks, killPlayer);
}

/** Locks in all auto-saved drafts (with safe fallbacks) and resolves all waves in BotC order. */
export function resolveNight(state: GameState): void {
  if (state.phase !== "night") return;
  state.nightStepEndsAt = null;
  const waves =
    state.nightWaves && state.nightWaves.length > 0
      ? state.nightWaves
      : state.nightQueue.map((step) => [step]);
  const drafts = state.nightDrafts ?? {};

  for (let i = 0; i < waves.length; i += 1) {
    state.nightIndex = i;
    const wave = waves[i] ?? [];
    for (const step of wave) {
      if (step === "minionInfo" || step === "demonInfo" || step === "scarletWoman") continue;
      if (step === "ravenkeeper" && !ravenkeeperDiedTonight(state)) continue;
      if (step === "starPass" && !state.nightActions.starPassTargetId) continue;
      if (step === "undertaker" && !state.nightActions.executedTodayId) continue;
      if (step === "lunatic" && state.nightNumber === 1) continue;

      const actors = actorsForStep(state, step);
      for (const actor of actors) {
        const choosePrompt = choosePromptFor(state, actor, step);
        if (!choosePrompt) {
          recordWokeInNight(state, actor.id);
          promptFor(state, actor, step);
          continue;
        }

        // Ensure extraHandleNightChoose sees the prompt metadata (allowSkip, chooseCount, title)
        state.nightPrompts[actor.id] = choosePrompt;
        const needed = choosePrompt.chooseCount ?? 1;
        const rawDraft = drafts[actor.id];
        const validDraft = (rawDraft ?? []).filter((id) => {
          const target = playerById(state, id);
          return Boolean(target && isLegalNightTarget(choosePrompt, actor.id, target));
        });

        let finalized: string[] | null = null;
        if (rawDraft !== undefined && rawDraft.length === 0 && choosePrompt.allowSkip) {
          finalized = [];
        } else if (validDraft.length === needed) {
          finalized = validDraft;
        } else if (choosePrompt.allowSkip && !actor.isBot && validDraft.length === 0) {
          // Humans who leave an optional once-per-game / charge ability blank skip rather than burning it randomly.
          finalized = [];
        } else {
          const remaining = state.players.filter(
            (p) => !validDraft.includes(p.id) && isLegalNightTarget(choosePrompt, actor.id, p),
          );
          const filler = shuffle(state, remaining)
            .slice(0, Math.max(0, needed - validDraft.length))
            .map((p) => p.id);
          const combined = [...validDraft, ...filler];
          if (combined.length === needed) {
            finalized = combined;
          } else if (choosePrompt.allowSkip) {
            finalized = [];
          }
        }

        if (finalized !== null) {
          executeResolvedChoice(state, step, actor, finalized);
        }
      }
    }
    finalizeCurrentWave(state);
  }

  state.nightDrafts = {};
  state.nightWaveSteps = {};
  state.nightReadyIds = [];
  finishNight(state);
}

export function skipNightWait(state: GameState): void {
  resolveNight(state);
}

export function advanceNightStep(state: GameState): void {
  resolveNight(state);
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
  state.nightDrafts = {};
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
  state.currentExile = null;
  state.executionMessage = null;
  state.daySkipIds = [];
  state.firstVoteTallied = false;
  state.gunslingerUsedToday = false;
  state.executionsToday = 0;
  state.butcherExtraOpen = false;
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
