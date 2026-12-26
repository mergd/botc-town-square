import { makeId } from "./ids";
import { addJournal, addJournalAll, addPublicLog } from "./log";
import {
  livingCount,
  livingPlayers,
  requirePlayer,
  voteThreshold,
} from "./helpers";
import { registersAsDemon, registersAsType } from "./registration";
import { ROLES } from "./roles";
import type { GameState, Player } from "./types";
import { checkWinCondition } from "./win";
import { beginNight, killPlayer } from "./night";

export function openNominations(state: GameState): void {
  if (state.phase !== "discussion" && state.phase !== "nominations") {
    throw new Error("Nominations are not available yet");
  }
  state.phase = "nominations";
  state.discussionPaused = false;
  state.nominationRemainingMs = null;
  state.daySkipIds = [];
  state.nominationEndsAt = Date.now() + state.settings.nominationSeconds * 1000;
  addPublicLog(state, "Nominations are open.", "phase");
}

export function handleSkipPhase(state: GameState, playerId: string): void {
  if (state.phase !== "discussion" && (state.phase !== "nominations" || state.currentNomination)) {
    throw new Error("You cannot skip right now");
  }
  const player = requirePlayer(state, playerId);
  if (!player.alive) throw new Error("Only living players can vote to skip");
  const current = (state.daySkipIds ?? []).filter((id) =>
    state.players.some((p) => p.id === id && p.alive),
  );
  if (current.includes(playerId)) {
    state.daySkipIds = current.filter((id) => id !== playerId);
    return;
  }
  current.push(playerId);
  state.daySkipIds = current;
  const threshold = voteThreshold(state);
  if (current.length >= threshold) {
    if (state.phase === "discussion") {
      openNominations(state);
    } else if (state.phase === "nominations") {
      endDay(state);
    }
  }
}

export function pauseDiscussion(state: GameState): void {
  if (state.phase !== "discussion" || state.discussionPaused) return;
  state.discussionPaused = true;
  state.discussionRemainingMs = Math.max(0, (state.discussionEndsAt ?? Date.now()) - Date.now());
  state.discussionEndsAt = null;
}

export function resumeDiscussion(state: GameState): void {
  if (state.phase !== "discussion" || !state.discussionPaused) return;
  state.discussionPaused = false;
  const remaining = state.discussionRemainingMs ?? state.settings.discussionSeconds * 1000;
  state.discussionEndsAt = Date.now() + remaining;
}

export function addDiscussionMinute(state: GameState): void {
  if (state.phase !== "discussion") return;
  if (state.discussionPaused) {
    state.discussionRemainingMs = (state.discussionRemainingMs ?? 0) + 60_000;
    return;
  }
  state.discussionEndsAt = (state.discussionEndsAt ?? Date.now()) + 60_000;
}

export function handleSlayerShot(state: GameState, slayerId: string, targetId: string): void {
  if (state.phase !== "discussion" && state.phase !== "nominations") {
    throw new Error("The Slayer may only shoot during the day");
  }
  const shooter = requirePlayer(state, slayerId);
  const target = requirePlayer(state, targetId);
  if (!shooter.alive) throw new Error("Dead players cannot use the Slayer");
  if (shooter.slayerUsed) throw new Error("You have already used a Slayer shot");
  shooter.slayerUsed = true;

  const realSlayer = shooter.role === "slayer" && !shooter.poisoned;
  const hitsDemon = registersAsDemon(state, target, "slayer");
  const hit = Boolean(realSlayer && hitsDemon && target.alive);

  state.lastSlayerShot = {
    id: makeId("slay"),
    shooterId: shooter.id,
    shooterName: shooter.name,
    targetId: target.id,
    targetName: target.name,
    hit,
    day: state.dayNumber,
    at: Date.now(),
  };

  if (hit) {
    killByDayAbility(state, target, "slayer");
    addPublicLog(
      state,
      `${shooter.name} claims Slayer and shoots ${target.name} — ${target.name} dies!`,
      "slayer",
    );
    addJournalAll(
      state,
      `${shooter.name} claimed Slayer and shot ${target.name} — ${target.name} died!`,
    );
    maybeScarletWoman(state);
    checkWinCondition(state);
    return;
  }
  addPublicLog(
    state,
    `${shooter.name} claims Slayer and shoots ${target.name} — nothing happens.`,
    "slayer",
  );
  addJournalAll(
    state,
    `${shooter.name} claimed Slayer and shot ${target.name} — nothing happened.`,
  );
}

export function handleNominate(state: GameState, nominatorId: string, nomineeId: string): void {
  if (state.phase !== "nominations") throw new Error("Nominations are closed");
  if (state.currentNomination) throw new Error("A vote is already in progress");
  const nominator = requirePlayer(state, nominatorId);
  const nominee = requirePlayer(state, nomineeId);
  if (!nominator.alive) throw new Error("Dead players cannot nominate");
  if (nominator.nominatedToday) throw new Error("You have already nominated today");
  if (nominee.beenNominatedToday) throw new Error("That player has already been nominated today");

  nominator.nominatedToday = true;
  nominee.beenNominatedToday = true;
  addPublicLog(state, `${nominator.name} nominates ${nominee.name}.`, "nomination");

  if (tryVirgin(state, nominator, nominee)) {
    return;
  }

  startVote(state, nominator, nominee);
}

function tryVirgin(state: GameState, nominator: Player, nominee: Player): boolean {
  if (!nominee.alive || nominee.role !== "virgin" || nominee.virginAbilityUsed) return false;
  nominee.virginAbilityUsed = true;
  if (nominee.poisoned) return false;
  const nominatorIsTownsfolk =
    ROLES[nominator.role].type === "townsfolk" ||
    (nominator.role === "spy" && registersAsType(state, nominator, "townsfolk", "undertaker"));
  if (!nominatorIsTownsfolk) return false;
  addPublicLog(state, `${nominee.name} is the Virgin. ${nominator.name} is executed immediately.`, "execution");
  executePlayer(state, nominator, "virgin");
  return true;
}

function startVote(state: GameState, nominator: Player, nominee: Player): void {
  state.nominationRemainingMs = state.nominationEndsAt
    ? Math.max(0, state.nominationEndsAt - Date.now())
    : state.nominationRemainingMs ?? null;
  state.nominationEndsAt = null;
  state.daySkipIds = [];
  state.phase = "voting";
  state.currentNomination = {
    nominatorId: nominator.id,
    nomineeId: nominee.id,
    votes: {},
    endsAt: Date.now() + state.settings.voteSeconds * 1000,
  };
  for (const player of state.players) {
    player.hasVotedThisNomination = false;
    player.currentVote = null;
  }
}

export function handleVote(state: GameState, playerId: string, yes: boolean): void {
  if (state.phase !== "voting" || !state.currentNomination) {
    throw new Error("There is no vote in progress");
  }
  const player = requirePlayer(state, playerId);
  if (player.hasVotedThisNomination) throw new Error("You already voted");
  if (!player.alive && !player.ghostVoteAvailable) {
    throw new Error("You have no ghost vote remaining");
  }
  if (yes && player.alive && player.role === "butler" && !player.poisoned && player.masterId) {
    const master = requirePlayer(state, player.masterId);
    if (master.currentVote !== true) {
      throw new Error("The Butler may only vote if their master is voting");
    }
  }
  player.hasVotedThisNomination = true;
  player.currentVote = yes;
  state.currentNomination.votes[player.id] = yes;
  if (!player.alive && yes) {
    player.ghostVoteAvailable = false;
  }
  if (allEligibleVotesIn(state)) {
    resolveVote(state);
  }
}

function allEligibleVotesIn(state: GameState): boolean {
  return state.players.every((player) => {
    if (player.hasVotedThisNomination) return true;
    if (!player.alive) return true;
    if (player.role === "butler" && !player.poisoned && player.masterId) {
      const master = state.players.find((p) => p.id === player.masterId);
      if (master && master.currentVote !== true) return true;
    }
    return false;
  });
}

export function resolveVote(state: GameState): void {
  if (!state.currentNomination) return;
  const nomination = state.currentNomination;
  const yesIds: string[] = [];
  const noIds: string[] = [];
  for (const player of state.players) {
    const vote = nomination.votes[player.id];
    if (vote === true) {
      if (player.alive && player.role === "butler" && !player.poisoned && player.masterId) {
        if (nomination.votes[player.masterId] !== true) {
          noIds.push(player.id);
          continue;
        }
      }
      yesIds.push(player.id);
    } else if (vote === false) {
      noIds.push(player.id);
    }
  }
  const tally = yesIds.length;
  const threshold = voteThreshold(state);
  const nominee = requirePlayer(state, nomination.nomineeId);
  const nominator = requirePlayer(state, nomination.nominatorId);
  let onBlock = false;
  let tied = false;
  if (tally >= threshold) {
    if (tally > state.onBlockVotes) {
      state.onBlockId = nominee.id;
      state.onBlockVotes = tally;
      onBlock = true;
    } else if (tally === state.onBlockVotes) {
      state.onBlockId = null;
      state.onBlockVotes = tally;
      tied = true;
    }
  }
  state.nominationsToday.push({
    nominatorId: nominator.id,
    nomineeId: nominee.id,
    yesIds,
    noIds,
    tally,
    threshold,
    onBlock,
    tied,
  });
  addPublicLog(
    state,
    tied
      ? `${nominee.name} tied the vote with ${tally}. The block is cleared.`
      : onBlock
        ? `${nominee.name} is on the block with ${tally} votes.`
        : `${nominee.name} received ${tally} votes (needed ${threshold}).`,
    "vote",
  );
  state.currentNomination = null;
  state.phase = "nominations";
  const remaining = Math.max(
    15_000,
    state.nominationRemainingMs ?? state.settings.nominationSeconds * 1000,
  );
  state.nominationEndsAt = Date.now() + remaining;
  state.nominationRemainingMs = null;
  state.daySkipIds = [];
  for (const player of state.players) {
    player.currentVote = null;
    player.hasVotedThisNomination = false;
  }
}

export function endDay(state: GameState): void {
  if (state.phase !== "nominations" && state.phase !== "discussion" && state.phase !== "voting") {
    throw new Error("The day cannot end right now");
  }
  if (state.phase === "voting") resolveVote(state);
  state.daySkipIds = [];
  if (state.onBlockId) {
    const condemned = requirePlayer(state, state.onBlockId);
    executePlayer(state, condemned, "execution");
    return;
  }
  state.executionMessage = "No one is executed today.";
  addPublicLog(state, state.executionMessage, "execution");
  state.nightActions.executedTodayId = null;
  state.nightActions.executedTodayRole = null;
  if (checkWinCondition(state, { mayorCheck: true })) return;
  beginNightAfterDay(state);
}

function executePlayer(state: GameState, player: Player, cause: "execution" | "virgin"): void {
  const saint = player.role === "saint" && !player.poisoned;
  state.executionMessage = `${player.name} is executed.`;
  addPublicLog(state, state.executionMessage, "execution");
  state.nightActions.executedTodayId = player.id;
  state.nightActions.executedTodayRole = player.role;
  killPlayer(state, player, cause);
  maybeScarletWoman(state);
  if (checkWinCondition(state, { saintExecuted: saint })) return;
  if (cause === "virgin") {
    beginNightAfterDay(state);
    return;
  }
  if (checkWinCondition(state)) return;
  beginNightAfterDay(state);
}

function killByDayAbility(state: GameState, player: Player, cause: "slayer"): void {
  killPlayer(state, player, cause);
}

function maybeScarletWoman(state: GameState): void {
  const demonDead = !state.players.some((p) => p.alive && ROLES[p.role].type === "demon");
  if (!demonDead) return;
  const aliveWhenDemonDied = livingCount(state) + 1;
  if (aliveWhenDemonDied < 5) return;
  const sw = state.players.find((p) => p.alive && p.role === "scarletwoman" && !p.poisoned);
  if (!sw) return;
  sw.role = "imp";
  sw.believedRole = "imp";
  state.pendingScarletWoman = true;
  addJournal(state, sw.id, "Scarlet Woman: the Demon died. You are now the Imp.");
}

function beginNightAfterDay(state: GameState): void {
  state.phase = "execution";
  state.discussionEndsAt = Date.now() + 7000;
  state.nominationEndsAt = null;
  state.nominationRemainingMs = null;
  state.onBlockId = null;
  state.onBlockVotes = 0;
  state.daySkipIds = [];
}

export function advanceFromExecution(state: GameState): void {
  if (state.phase !== "execution") return;
  if (checkWinCondition(state)) return;
  beginNight(state);
}

export function canVote(state: GameState, player: Player): boolean {
  if (state.phase !== "voting" || !state.currentNomination) return false;
  if (player.hasVotedThisNomination) return false;
  if (!player.alive && !player.ghostVoteAvailable) return false;
  return true;
}

export function canVoteYes(state: GameState, player: Player): boolean {
  if (!canVote(state, player)) return false;
  if (player.alive && player.role === "butler" && !player.poisoned && player.masterId) {
    const nomination = state.currentNomination!;
    if (nomination.votes[player.masterId] !== true) return false;
  }
  return true;
}

export function canNominate(state: GameState, player: Player): boolean {
  return (
    state.phase === "nominations" &&
    !state.currentNomination &&
    player.alive &&
    !player.nominatedToday
  );
}

