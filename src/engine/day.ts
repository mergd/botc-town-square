import { extendTurn, shortenTurn, voteTurns } from "./voteClock";
import { makeId } from "./ids";
import { addJournal, addJournalAll, addPublicLog } from "./log";
import {
  isImpaired,
  isTraveller,
  livingCount,
  requirePlayer,
  seatedPlayers,
  skipThreshold,
  voteThreshold,
} from "./helpers";
import {
  canCallExile,
  handleCallExile,
  handleExileVote,
  maybeOpenButcherNomination,
  maybeScapegoatRedirect,
  resetDailyTravellerFlags,
  resolveExile,
  tallyYesVotes,
  assertGunslingerShot,
} from "./travellers";
import { registersAsDemon, registersAsType } from "./registration";
import { ROLES } from "./roles";
import { getScript } from "./scripts";
import type { GameState, Player } from "./types";
import { checkWinCondition, maybeScarletWoman } from "./win";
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
  addJournalAll(state, "Nominations are open.");
}

export function handleSkipPhase(state: GameState, playerId: string): void {
  if (state.currentExile) throw new Error("An exile vote is in progress");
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
  const threshold = skipThreshold(state);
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
  if (state.phase === "nominations") {
    state.nominationEndsAt = (state.nominationEndsAt ?? Date.now()) + 60_000;
    return;
  }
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
  if (!getScript(state.settings.scriptId).dayActions.includes("slayer")) {
    throw new Error("The Slayer is not on this script");
  }
  const shooter = requirePlayer(state, slayerId);
  const target = requirePlayer(state, targetId);
  if (!shooter.alive) throw new Error("Dead players cannot use the Slayer");
  if (shooter.slayerUsed) throw new Error("You have already used a Slayer shot");
  if (!target.alive) throw new Error("You can only shoot a living player");
  shooter.slayerUsed = true;

  const realSlayer = shooter.role === "slayer" && !isImpaired(shooter);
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
  state.lastAnnouncement = {
    id: state.lastSlayerShot.id,
    kind: hit ? "slayer-hit" : "slayer-miss",
    title: hit ? "Slayer Shot — Direct Hit" : "Slayer Claim",
    detail: hit
      ? `${shooter.name} shot ${target.name} — ${target.name} drops dead!`
      : `${shooter.name} shot at ${target.name} — nothing happens.`,
    role: "slayer",
    at: state.lastSlayerShot.at,
  };

  if (hit) {
    const died = killByDayAbility(state, target);
    if (died) {
      addPublicLog(
        state,
        `${shooter.name} claims Slayer and shoots ${target.name} — ${target.name} dies!`,
        "slayer",
      );
      addJournalAll(
        state,
        `${shooter.name} claimed Slayer and shot ${target.name} — ${target.name} died!`,
      );
    } else {
      state.lastSlayerShot = { ...state.lastSlayerShot!, hit: false };
      state.lastAnnouncement = {
        id: state.lastSlayerShot.id,
        kind: "slayer-miss",
        title: "Slayer Claim",
        detail: `${shooter.name} shot at ${target.name} — nothing happens.`,
        role: "slayer",
        at: state.lastSlayerShot.at,
      };
      addPublicLog(
        state,
        `${shooter.name} claims Slayer and shoots ${target.name} — nothing happens.`,
        "slayer",
      );
      addJournalAll(
        state,
        `${shooter.name} claimed Slayer and shot ${target.name} — nothing happened.`,
      );
      return;
    }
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
  if (state.currentExile) throw new Error("An exile vote is in progress");
  const nominator = requirePlayer(state, nominatorId);
  const nominee = requirePlayer(state, nomineeId);
  if (!nominator.alive) throw new Error("Dead players cannot nominate");
  if (nominator.nominatedToday) throw new Error("You have already nominated today");
  if (isTraveller(nominee)) throw new Error("Travellers are exiled, not nominated");
  if (!nominee.alive && !getScript(state.settings.scriptId).allowDeadNominations) {
    throw new Error("Dead players cannot be nominated on this script");
  }
  if (nominee.beenNominatedToday) throw new Error("That player has already been nominated today");
  if (state.butcherExtraOpen && nominator.role !== "butcher") {
    throw new Error("Only the Butcher may nominate after the first execution");
  }

  nominator.nominatedToday = true;
  nominee.beenNominatedToday = true;
  if (ROLES[nominator.role].type === "minion") {
    state.minionNominatedToday = true;
  }
  addPublicLog(state, `${nominator.name} nominates ${nominee.name}.`, "nomination");
  addJournalAll(state, `${nominator.name} nominates ${nominee.name}.`);

  // Witch curse: if cursed player nominates while more than 3 players live, they die immediately
  const witch = state.players.find((p) => (p.alive || p.keptAbility) && p.role === "witch" && !isImpaired(p));
  if (witch && state.nightActions.witchCursedId === nominator.id && livingCount(state) > 3) {
    state.nightActions.witchCursedId = null;
    killPlayer(state, nominator, "execution");
    addPublicLog(state, `A curse strikes ${nominator.name} dead upon nominating!`, "death");
    addJournalAll(state, `A curse strikes ${nominator.name} dead upon nominating!`);
    state.lastAnnouncement = {
      id: makeId("ann"),
      kind: "witch",
      title: "Witch's Curse",
      detail: `${nominator.name} nominated while cursed and drops dead!`,
      role: "witch",
      at: Date.now(),
    };
    if (checkWinCondition(state)) return;
  }

  if (tryVirgin(state, nominator, nominee)) {
    return;
  }

  startVote(state, nominator, nominee);
}

function tryVirgin(state: GameState, nominator: Player, nominee: Player): boolean {
  if (!nominee.alive || nominee.role !== "virgin" || nominee.virginAbilityUsed) return false;
  nominee.virginAbilityUsed = true;
  if (isImpaired(nominee)) return false;
  const nominatorIsTownsfolk =
    ROLES[nominator.role].type === "townsfolk" ||
    (nominator.role === "spy" && registersAsType(state, nominator, "townsfolk", "undertaker"));
  if (!nominatorIsTownsfolk) return false;
  addPublicLog(state, `${nominee.name} is the Virgin. ${nominator.name} is executed immediately.`, "execution");
  addJournalAll(state, `${nominee.name} is the Virgin. ${nominator.name} is executed immediately.`);
  state.lastAnnouncement = {
    id: makeId("ann"),
    kind: "virgin",
    title: "Virgin Triggered",
    detail: `${nominator.name} nominated ${nominee.name} (Virgin) and is executed immediately!`,
    role: "virgin",
    at: Date.now(),
  };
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
  const turns = voteTurns(seatedPlayers(state), nominee.id, Date.now(), state.settings.voteSeconds * 1000);
  state.currentNomination = {
    turns,
    nominatorId: nominator.id,
    nomineeId: nominee.id,
    votes: {},
    endsAt: turns.at(-1)!.endsAt,
  };
  for (const player of state.players) {
    player.hasVotedThisNomination = false;
    player.currentVote = null;
  }
  // Have alive bots vote automatically for smooth QA testing
  for (const player of state.players) {
    if (state.phase !== "voting" || !state.currentNomination) break;
    if (!player.isBot || !player.alive) continue;
    const yes = ((state.rngSeed + state.dayNumber + player.seat + state.nominationsToday.length) % 2) === 0;
    const allowedYes = canVoteYes(state, player);
    handleVote(state, player.id, yes && allowedYes);
  }
}

export function handleVote(state: GameState, playerId: string, yes: boolean, nomineeId?: string): void {
  if (nomineeId !== undefined && nomineeId !== state.currentNomination?.nomineeId) {
    throw new Error("That nomination has ended");
  }
  if (state.currentExile) {
    handleExileVote(state, playerId, yes);
    return;
  }
  if (state.phase !== "voting" || !state.currentNomination) {
    throw new Error("There is no vote in progress");
  }
  const player = requirePlayer(state, playerId);
  const turn = state.currentNomination.turns?.find((t) => t.playerId === playerId);
  if (Date.now() >= (turn?.endsAt ?? state.currentNomination.endsAt)) {
    throw new Error("The hand has passed your seat");
  }
  if (player.hasVotedThisNomination) throw new Error("You already voted");
  if (!player.alive && !player.ghostVoteAvailable) {
    throw new Error("You have no ghost vote remaining");
  }
  if (yes && player.alive && player.role === "butler" && !isImpaired(player) && player.masterId) {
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
  if (turn && state.currentNomination.turns) {
    shortenTurn(state.currentNomination.turns, turn, Date.now());
    state.currentNomination.endsAt = state.currentNomination.turns.at(-1)!.endsAt;
  }
  if (allEligibleVotesIn(state)) resolveVote(state);
}

function allEligibleVotesIn(state: GameState): boolean {
  return state.players.every((p) => p.hasVotedThisNomination || (!p.alive && (!p.ghostVoteAvailable || p.isBot)));
}

export function skipVoteTurn(state: GameState, playerId: string, nomineeId: string): void {
  const nomination = state.currentNomination;
  if (state.phase !== "voting" || !nomination?.turns || nomination.nomineeId !== nomineeId) {
    throw new Error("That nomination has ended");
  }
  const turn = nomination.turns.find((t) => t.playerId === playerId);
  if (!turn || nomination.votes[playerId] === undefined) throw new Error("Lock your vote first");
  shortenTurn(nomination.turns, turn, Date.now());
  nomination.endsAt = nomination.turns.at(-1)!.endsAt;
}

export function extendVoteTurn(state: GameState, playerId: string, nomineeId: string): void {
  const nomination = state.currentNomination;
  if (state.phase !== "voting" || !nomination?.turns || nomination.nomineeId !== nomineeId) {
    throw new Error("That nomination has ended");
  }
  const turn = nomination.turns.find((t) => t.playerId === playerId);
  if (!turn) throw new Error("You are not in the vote order");
  if (nomination.votes[playerId] !== undefined) throw new Error("Your vote is already locked");
  if (!extendTurn(nomination.turns, turn, Date.now(), 5000)) {
    throw new Error("Extension already used");
  }
  nomination.endsAt = nomination.turns.at(-1)!.endsAt;
}

// Process every crossed seat, including after a delayed alarm or reconnect.
export function advanceVote(state: GameState, now: number): boolean {
  const nomination = state.currentNomination;
  if (!nomination) return false;
  let changed = false;
  for (const turn of nomination.turns ?? []) {
    if (turn.endsAt > now) break;
    const p = requirePlayer(state, turn.playerId);
    if (p.hasVotedThisNomination || (!p.alive && (!p.ghostVoteAvailable || p.isBot))) continue;
    p.hasVotedThisNomination = true;
    p.currentVote = false;
    nomination.votes[p.id] = false;
    changed = true;
  }
  if (now >= nomination.endsAt || allEligibleVotesIn(state)) {
    resolveVote(state);
    return true;
  }
  return changed;
}

export function resolveVote(state: GameState): void {
  if (!state.currentNomination) return;
  const nomination = state.currentNomination;
  const yesIds: string[] = [];
  const noIds: string[] = [];
  for (const player of state.players) {
    const vote = nomination.votes[player.id];
    if (vote === true) {
      if (player.alive && player.role === "butler" && !isImpaired(player) && player.masterId) {
        if (nomination.votes[player.masterId] !== true) {
          noIds.push(player.id);
          continue;
        }
      }
      yesIds.push(player.id);
      if (ROLES[player.role].type === "demon") {
        state.demonVotedToday = true;
      }
    } else if (vote === false) {
      noIds.push(player.id);
    }
  }
  const tally = tallyYesVotes(state, yesIds);
  const threshold = voteThreshold(state);
  state.firstVoteTallied = true;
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
  const count = state.nominationsToday.length;
  const maxAfterCap = count >= 3 ? 15_000 : count === 2 ? 30_000 : 60_000;
  const savedRemaining = state.nominationRemainingMs ?? state.settings.nominationSeconds * 1000;
  const remaining = Math.max(15_000, Math.min(savedRemaining, maxAfterCap));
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
  if (state.currentExile) resolveExile(state);
  if (state.phase === "voting") resolveVote(state);
  state.daySkipIds = [];
  if (state.onBlockId) {
    const condemned = requirePlayer(state, state.onBlockId);
    executePlayer(state, condemned, "execution");
    return;
  }
  state.executionMessage = "No one is executed today.";
  addPublicLog(state, state.executionMessage, "execution");
  addJournalAll(state, state.executionMessage);
  state.nightActions.executedTodayId = null;
  state.nightActions.executedTodayRole = null;
  if (state.mastermindDay) {
    state.mastermindDay = false;
    if (checkWinCondition(state)) return;
  }
  if (checkWinCondition(state, { mayorCheck: true, vortoxNoExec: true })) return;
  beginNightAfterDay(state);
}

function teaLadyProtects(state: GameState, target: Player): boolean {
  const tl = state.players.find((p) => p.alive && p.role === "tealady" && !isImpaired(p));
  if (!tl) return false;
  const alive = state.players.filter((p) => p.alive);
  const idx = alive.findIndex((p) => p.id === tl.id);
  if (idx < 0 || alive.length < 3) return false;
  const left = alive[(idx - 1 + alive.length) % alive.length]!;
  const right = alive[(idx + 1) % alive.length]!;
  if (left.id !== target.id && right.id !== target.id) return false;
  return (
    (left.alignmentOverride ?? ROLES[left.role].alignment) === "good" &&
    (right.alignmentOverride ?? ROLES[right.role].alignment) === "good"
  );
}

function executePlayer(state: GameState, player: Player, cause: "execution" | "virgin"): void {
  player = maybeScapegoatRedirect(state, player);
  const alignment = player.alignmentOverride ?? ROLES[player.role].alignment;

  // Check execution survival abilities (BMR)
  const daProtected = state.nightActions.daProtectedId === player.id;
  const foolSaves = player.role === "fool" && !player.foolUsed && !isImpaired(player);
  const sailorSaves = player.role === "sailor" && !isImpaired(player);
  const teaLadySaves = teaLadyProtects(state, player);
  const pacifistSaves =
    alignment === "good" &&
    state.players.some((p) => p.alive && p.role === "pacifist" && !isImpaired(p)) &&
    ((state.rngSeed + state.dayNumber) % 2 === 0);

  if (daProtected || foolSaves || sailorSaves || teaLadySaves || pacifistSaves) {
    if (foolSaves) player.foolUsed = true;
    state.executionMessage = `${player.name} is executed, but does not die!`;
    addPublicLog(state, state.executionMessage, "execution");
    addJournalAll(state, state.executionMessage);
    state.lastAnnouncement = {
      id: makeId("ann"),
      kind: "survived",
      title: "Execution Survived",
      detail: `${player.name} was executed, but did not die!`,
      at: Date.now(),
    };
    state.nightActions.executedTodayId = player.id;
    state.nightActions.executedTodayRole = player.role;
    state.executionsToday = (state.executionsToday ?? 0) + 1;
    if (maybeOpenButcherNomination(state)) return;
    beginNightAfterDay(state);
    return;
  }

  const saint = player.role === "saint" && !isImpaired(player);
  const goodTwin =
    state.evilTwinGoodId === player.id &&
    state.players.some((p) => p.alive && p.role === "eviltwin" && !isImpaired(p));

  state.executionMessage = `${player.name} is executed.`;
  addPublicLog(state, state.executionMessage, "execution");
  addJournalAll(state, state.executionMessage);
  if (cause !== "virgin") {
    state.lastAnnouncement = {
      id: makeId("ann"),
      kind: "execution",
      title: "Execution",
      detail: `${player.name} has been executed.`,
      at: Date.now(),
    };
  }
  state.nightActions.executedTodayId = player.id;
  state.nightActions.executedTodayRole = player.role;
  state.executionsToday = (state.executionsToday ?? 0) + 1;

  // Mastermind day execution resolves immediately
  if (state.mastermindDay) {
    state.mastermindDay = false;
    killPlayer(state, player, cause);
    if (checkWinCondition(state, { mastermindExecutedAlignment: alignment })) return;
    beginNightAfterDay(state);
    return;
  }

  // Zombuul first death: appears dead while secretly still alive
  if (player.role === "zombuul" && !player.zombuulFakeDead && !isImpaired(player)) {
    player.zombuulFakeDead = true;
    killPlayer(state, player, cause);
    addJournal(state, player.id, "Zombuul: You appear dead to the town, but you still live.");
    beginNightAfterDay(state);
    return;
  }

  killPlayer(state, player, cause);

  // Minstrel: executing a Minion makes everyone else drunk until dusk tomorrow
  if (
    ROLES[player.role].type === "minion" &&
    state.players.some((p) => p.alive && p.role === "minstrel" && !isImpaired(p))
  ) {
    state.minstrelDrunkDay = true;
    for (const p of state.players) {
      if (p.id !== player.id) p.drunk = true;
    }
  }

  // Mastermind: if Demon died by execution and Mastermind is alive, play 1 more day
  if (
    ROLES[player.role].type === "demon" &&
    cause === "execution" &&
    state.players.some((p) => p.alive && p.role === "mastermind" && !isImpaired(p))
  ) {
    state.mastermindDay = true;
  }

  maybeScarletWoman(state);
  if (checkWinCondition(state, { saintExecuted: saint, goodTwinExecuted: goodTwin })) return;
  if (maybeOpenButcherNomination(state)) return;
  if (cause === "virgin") {
    beginNightAfterDay(state);
    return;
  }
  if (checkWinCondition(state)) return;
  beginNightAfterDay(state);
}

function killByDayAbility(state: GameState, player: Player): boolean {
  if (player.role === "fool" && !player.foolUsed && !isImpaired(player)) {
    player.foolUsed = true;
    return false;
  }
  if (player.role === "sailor" && !isImpaired(player)) return false;
  if (teaLadyProtects(state, player)) return false;
  if (player.role === "zombuul" && !player.zombuulFakeDead && !isImpaired(player)) {
    player.zombuulFakeDead = true;
    killPlayer(state, player, "slayer");
    addJournal(state, player.id, "Zombuul: You appear dead to the town, but you still live.");
    return true;
  }
  killPlayer(state, player, "slayer");
  return true;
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
  if (state.currentExile) return canExileVoteNow(state, player);
  if (state.phase !== "voting" || !state.currentNomination) return false;
  if (player.hasVotedThisNomination) return false;
  if (!player.alive && !player.ghostVoteAvailable) return false;
  return true;
}

function canExileVoteNow(state: GameState, player: Player): boolean {
  return Boolean(state.currentExile) && state.currentExile!.votes[player.id] === undefined;
}

export function canVoteYes(state: GameState, player: Player): boolean {
  if (!canVote(state, player)) return false;
  if (state.currentExile) return true;
  if (player.alive && player.role === "butler" && !isImpaired(player) && player.masterId) {
    const nomination = state.currentNomination!;
    if (nomination.votes[player.masterId] !== true) return false;
  }
  return true;
}

export function canNominate(state: GameState, player: Player): boolean {
  if (state.butcherExtraOpen && player.role !== "butcher") return false;
  return (
    state.phase === "nominations" &&
    !state.currentNomination &&
    !state.currentExile &&
    player.alive &&
    !player.nominatedToday
  );
}

export function handleGunslingerShot(state: GameState, shooterId: string, targetId: string): void {
  const { shooter, target } = assertGunslingerShot(state, shooterId, targetId);
  state.gunslingerUsedToday = true;
  killPlayer(state, target, "gunslinger");
  addPublicLog(state, `${shooter.name} (Gunslinger) shoots ${target.name} — ${target.name} dies!`, "death");
  addJournalAll(state, `${shooter.name} (Gunslinger) shot ${target.name}. ${target.name} died.`);
  state.lastAnnouncement = {
    id: makeId("ann"),
    kind: "slayer-hit",
    title: "Gunslinger",
    detail: `${shooter.name} shot ${target.name}. ${target.name} drops dead!`,
    role: "gunslinger",
    at: Date.now(),
  };
  maybeScarletWoman(state);
  checkWinCondition(state);
}

export { handleCallExile, handleExileVote, canCallExile, resolveExile, resetDailyTravellerFlags };
