import { makeId } from "./ids";
import {
  exileThreshold,
  isImpaired,
  isTraveller,
  playerAlignment,
  requirePlayer,
  seatedPlayers,
} from "./helpers";
import { addJournal, addJournalAll, addPublicLog } from "./log";
import { chance, pickOne } from "./rng";
import { ROLES, TRAVELLER_IDS, roleName } from "./roles";
import type { Alignment, GameState, NightPrompt, Player, RoleId } from "./types";
import { checkWinCondition, maybeScarletWoman } from "./win";

const SLEEP_PROMPT: NightPrompt = {
  kind: "sleep",
  title: "Night falls",
  body: "No action for you right now — waiting for active roles to finish.",
};

export function travellersAllowed(state: GameState): boolean {
  return state.settings.allowTravellers !== false;
}

export function pickTravellerRole(state: GameState): RoleId {
  const used = new Set(state.players.filter(isTraveller).map((p) => p.role));
  const unused = TRAVELLER_IDS.filter((id) => !used.has(id));
  return pickOne(state, unused.length > 0 ? unused : TRAVELLER_IDS);
}

export function pickTravellerAlignment(state: GameState): Alignment {
  return chance(state, 0.75) ? "good" : "evil";
}

export function addTravellerPlayer(
  state: GameState,
  seat: { id: string; name: string; isBot?: boolean },
): Player {
  if (state.phase === "lobby" || state.phase === "gameover") {
    throw new Error("Travellers can only join a live game");
  }
  if (!travellersAllowed(state)) {
    throw new Error("The host has closed Traveller joins");
  }
  if (state.players.length >= 15) {
    throw new Error("This room is full");
  }
  const role = pickTravellerRole(state);
  const alignment = pickTravellerAlignment(state);
  const player: Player = {
    id: seat.id,
    name: seat.name,
    seat: state.players.length,
    isBot: Boolean(seat.isBot),
    connected: true,
    alive: true,
    ghostVoteAvailable: false,
    role,
    believedRole: role,
    poisoned: false,
    protected: false,
    drunk: false,
    foolUsed: false,
    onceUsed: false,
    zombuulFakeDead: false,
    alignmentOverride: alignment,
    keptAbility: false,
    isTraveller: true,
    exiled: false,
    joinedLate: true,
    masterId: null,
    slayerUsed: false,
    virginAbilityUsed: false,
    nominatedToday: false,
    beenNominatedToday: false,
    hasVotedThisNomination: false,
    currentVote: null,
  };
  state.players.push(player);
  state.journals[player.id] = [
    {
      id: makeId("j"),
      night: state.nightNumber,
      day: state.dayNumber,
      phase: state.phase,
      text: `You are the ${roleName(role)}, a Traveller. ${ROLES[role].ability} Your alignment is ${alignment}.`,
      private: true,
    },
  ];
  addPublicLog(state, `${player.name} joins as the ${roleName(role)}.`);
  addJournalAll(state, `${player.name} joins as the ${roleName(role)}.`);
  addJournal(state, player.id, `You are ${alignment}.`, true);
  if (state.phase === "night") {
    state.nightPrompts[player.id] = SLEEP_PROMPT;
    if (!state.nightReadyIds.includes(player.id)) state.nightReadyIds.push(player.id);
  }
  return player;
}

export function voteWeight(state: GameState, playerId: string): number {
  if (state.thiefTargetId === playerId) return -1;
  if (state.bureaucratTargetId === playerId) return 3;
  return 1;
}

export function tallyYesVotes(state: GameState, yesIds: string[]): number {
  return yesIds.reduce((sum, id) => sum + voteWeight(state, id), 0);
}

export function maybeScapegoatRedirect(state: GameState, condemned: Player): Player {
  if (isTraveller(condemned)) return condemned;
  const alignment = playerAlignment(condemned);
  const scapegoat = state.players.find(
    (p) =>
      p.alive &&
      p.role === "scapegoat" &&
      isTraveller(p) &&
      !isImpaired(p) &&
      playerAlignment(p) === alignment,
  );
  if (!scapegoat) return condemned;
  if (!chance(state, 0.5)) return condemned;
  addPublicLog(state, `The Scapegoat is executed instead of ${condemned.name}.`, "execution");
  addJournalAll(state, `The Scapegoat (${scapegoat.name}) is executed instead of ${condemned.name}.`);
  return scapegoat;
}

export function canCallExile(state: GameState, player: Player): boolean {
  if (!player.alive) return false;
  if (state.currentNomination || state.currentExile) return false;
  if (state.phase !== "discussion" && state.phase !== "nominations") return false;
  return state.players.some((p) => p.alive && isTraveller(p));
}

export function handleCallExile(state: GameState, callerId: string, targetId: string): void {
  const caller = requirePlayer(state, callerId);
  const target = requirePlayer(state, targetId);
  if (!canCallExile(state, caller)) throw new Error("You cannot call an exile right now");
  if (!target.alive || !isTraveller(target)) throw new Error("Only a living Traveller can be exiled");
  if (state.phase === "nominations") {
    state.nominationRemainingMs = state.nominationEndsAt
      ? Math.max(0, state.nominationEndsAt - Date.now())
      : state.nominationRemainingMs ?? null;
    state.nominationEndsAt = null;
  }
  if (state.phase === "discussion") {
    state.discussionPaused = true;
    state.discussionRemainingMs = Math.max(0, (state.discussionEndsAt ?? Date.now()) - Date.now());
    state.discussionEndsAt = null;
  }
  state.currentExile = {
    callerId: caller.id,
    travellerId: target.id,
    votes: {},
    endsAt: Date.now() + state.settings.voteSeconds * 1000,
  };
  addPublicLog(state, `${caller.name} calls for the exile of ${target.name}.`, "exile");
  addJournalAll(state, `${caller.name} calls for the exile of ${target.name}.`);
  for (const player of state.players) {
    if (!player.isBot) continue;
    const yes = ((state.rngSeed + player.seat + state.dayNumber) % 2) === 0;
    handleExileVote(state, player.id, yes);
    if (!state.currentExile) return;
  }
}

export function canExileVote(state: GameState, player: Player): boolean {
  if (!state.currentExile) return false;
  if (state.currentExile.votes[player.id] !== undefined) return false;
  return true;
}

export function handleExileVote(state: GameState, playerId: string, yes: boolean): void {
  if (!state.currentExile) throw new Error("There is no exile vote in progress");
  const player = requirePlayer(state, playerId);
  if (!canExileVote(state, player)) throw new Error("You already voted on this exile");
  state.currentExile.votes[player.id] = yes;
  const yesCount = Object.values(state.currentExile.votes).filter(Boolean).length;
  const allConnectedVoted = state.players.every(
    (p) => !p.connected || state.currentExile!.votes[p.id] !== undefined,
  );
  if (allConnectedVoted || yesCount >= exileThreshold(state)) {
    resolveExile(state);
  }
}

export function resolveExile(state: GameState): void {
  if (!state.currentExile) return;
  const exile = state.currentExile;
  const traveller = requirePlayer(state, exile.travellerId);
  const yesCount = Object.values(exile.votes).filter(Boolean).length;
  const threshold = exileThreshold(state);
  const passed = yesCount >= threshold && traveller.alive;
  state.currentExile = null;
  if (state.phase === "discussion") {
    state.discussionPaused = false;
    const remaining = state.discussionRemainingMs ?? state.settings.discussionSeconds * 1000;
    state.discussionEndsAt = Date.now() + remaining;
    state.discussionRemainingMs = null;
  }
  if (state.phase === "nominations") {
    const remaining = Math.max(
      15_000,
      state.nominationRemainingMs ?? state.settings.nominationSeconds * 1000,
    );
    state.nominationEndsAt = Date.now() + remaining;
    state.nominationRemainingMs = null;
  }
  if (passed) {
    traveller.exiled = true;
    traveller.alive = false;
    traveller.ghostVoteAvailable = true;
    traveller.keptAbility = false;
    state.nightActions.diedTodayIds ??= [];
    if (!state.nightActions.diedTodayIds.includes(traveller.id)) {
      state.nightActions.diedTodayIds.push(traveller.id);
    }
    state.executionMessage = `${traveller.name} is exiled.`;
    addPublicLog(state, `${traveller.name} is exiled.`, "exile");
    addJournalAll(state, `${traveller.name} is exiled.`);
    state.lastAnnouncement = {
      id: makeId("ann"),
      kind: "exile",
      title: "Exile",
      detail: `${traveller.name} has been exiled.`,
      role: traveller.role,
      at: Date.now(),
    };
    maybeScarletWoman(state);
    checkWinCondition(state);
    return;
  }
  addPublicLog(state, `${traveller.name} is not exiled (${yesCount} of ${threshold} needed).`, "exile");
  addJournalAll(state, `${traveller.name} is not exiled.`);
}

export function firstVoteVoterIds(state: GameState): string[] {
  const first = state.nominationsToday[0];
  if (!first) return [];
  return [...first.yesIds, ...first.noIds];
}

export function canUseGunslinger(state: GameState, player: Player): boolean {
  if (!player.alive || player.role !== "gunslinger" || isImpaired(player)) return false;
  if (!state.firstVoteTallied || state.gunslingerUsedToday) return false;
  if (state.phase !== "discussion" && state.phase !== "nominations") return false;
  if (state.currentNomination || state.currentExile) return false;
  return firstVoteVoterIds(state).some((id) => {
    const target = state.players.find((p) => p.id === id);
    return Boolean(target?.alive);
  });
}

export function assertGunslingerShot(state: GameState, shooterId: string, targetId: string): {
  shooter: Player;
  target: Player;
} {
  const shooter = requirePlayer(state, shooterId);
  const target = requirePlayer(state, targetId);
  if (!canUseGunslinger(state, shooter)) throw new Error("The Gunslinger cannot shoot right now");
  if (!firstVoteVoterIds(state).includes(target.id)) {
    throw new Error("The Gunslinger may only shoot a player who voted");
  }
  if (!target.alive) throw new Error("You can only shoot a living player");
  return { shooter, target };
}

export function maybeOpenButcherNomination(state: GameState): boolean {
  if ((state.executionsToday ?? 0) !== 1) return false;
  const butcher = state.players.find(
    (p) => p.alive && p.role === "butcher" && isTraveller(p) && !isImpaired(p),
  );
  if (!butcher) return false;
  butcher.nominatedToday = false;
  state.butcherExtraOpen = true;
  state.phase = "nominations";
  state.discussionEndsAt = null;
  state.onBlockId = null;
  state.onBlockVotes = 0;
  state.currentNomination = null;
  state.daySkipIds = [];
  const remaining = Math.max(
    15_000,
    state.nominationRemainingMs ?? state.settings.nominationSeconds * 1000,
  );
  state.nominationEndsAt = Date.now() + remaining;
  addPublicLog(state, `${butcher.name} (Butcher) may nominate again.`, "phase");
  addJournalAll(state, `${butcher.name} (Butcher) may nominate again.`);
  return true;
}

export function travellerNightPrompt(player: Player, step: "bureaucrat" | "thief"): NightPrompt {
  if (step === "bureaucrat") {
    return {
      kind: "choose",
      title: "Bureaucrat",
      body: "Choose a player other than yourself: their vote counts as 3 tomorrow.",
      chooseCount: 1,
      allowSelf: false,
      allowDead: true,
      forbiddenIds: [player.id],
    };
  }
  return {
    kind: "choose",
    title: "Thief",
    body: "Choose a player other than yourself: their vote counts negatively tomorrow.",
    chooseCount: 1,
    allowSelf: false,
    allowDead: true,
    forbiddenIds: [player.id],
  };
}

export function applyTravellerNightChoice(
  state: GameState,
  step: "bureaucrat" | "thief",
  actor: Player,
  target: Player,
): void {
  if (step === "bureaucrat") {
    state.bureaucratTargetId = target.id;
    addJournal(state, actor.id, `Bureaucrat: ${target.name}'s vote counts as 3 tomorrow.`);
    return;
  }
  state.thiefTargetId = target.id;
  addJournal(state, actor.id, `Thief: ${target.name}'s vote counts negatively tomorrow.`);
}

export function resetDailyTravellerFlags(state: GameState): void {
  state.firstVoteTallied = false;
  state.gunslingerUsedToday = false;
  state.executionsToday = 0;
  state.butcherExtraOpen = false;
  state.currentExile = null;
}

export function publicExileView(state: GameState) {
  const exile = state.currentExile;
  if (!exile) return null;
  const caller = state.players.find((p) => p.id === exile.callerId);
  const traveller = state.players.find((p) => p.id === exile.travellerId);
  if (!caller || !traveller) return null;
  const yesCount = Object.values(exile.votes).filter(Boolean).length;
  const noCount = Object.values(exile.votes).filter((v) => v === false).length;
  return {
    callerId: caller.id,
    callerName: caller.name,
    travellerId: traveller.id,
    travellerName: traveller.name,
    yesCount,
    noCount,
    pendingCount: state.players.filter((p) => exile.votes[p.id] === undefined).length,
    threshold: exileThreshold(state),
    endsAt: exile.endsAt,
    votes: seatedPlayers(state).map((p) => ({
      playerId: p.id,
      name: p.name,
      yes: exile.votes[p.id] ?? null,
    })),
  };
}
