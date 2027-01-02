import {
  addDiscussionMinute,
  advanceFromExecution,
  advanceVote,
  extendVoteTurn,
  skipVoteTurn,
  endDay,
  handleCallExile,
  handleExileVote,
  handleGunslingerShot,
  handleNominate,
  handleSkipPhase,
  handleSlayerShot,
  handleVote,
  openNominations,
  pauseDiscussion,
  resolveExile,
  resolveVote,
  resumeDiscussion,
} from "./day";
import { cloneState, requirePlayer } from "./helpers";
import { addJournalAll, addPublicLog } from "./log";
import {
  beginDayFromDawn,
  beginNight,
  DEFAULT_NIGHT_SECONDS,
  handleNightChoose,
  handleNightConfirm,
  handleNightPrePick,
  handleNightReady,
  skipNightWait,
} from "./night";
import { applyDeal, createLobbyState, type LobbySeat } from "./setup";
import { freshSeed } from "./rng";
import type { ClientAction, GameState, RoomSettings } from "./types";
import { checkWinCondition } from "./win";

export const DEFAULT_SETTINGS: RoomSettings = {
  scriptId: "tb",
  nightSeconds: DEFAULT_NIGHT_SECONDS,
  discussionSeconds: 180,
  voteSeconds: 45,
  nominationSeconds: 180,
  teensyville: false,
  skipOutsiders: false,
  nightAutoAdvance: true,
  allowTravellers: true,
};

export function newGame(settings: RoomSettings = DEFAULT_SETTINGS, seed = freshSeed()): GameState {
  return createLobbyState(settings, seed);
}

export function startGame(
  state: GameState,
  seats: LobbySeat[],
  opts?: { allowActiveRestart?: boolean; seed?: number; ratings?: Record<string, number> },
): GameState {
  const next = cloneState(state);
  if (!opts?.allowActiveRestart && next.phase !== "lobby" && next.phase !== "gameover") {
    throw new Error("The game has already started");
  }
  if (seats.length < 5 || seats.length > 15) {
    throw new Error("Need 5 to 15 players");
  }
  const fresh = createLobbyState(
    next.settings,
    opts?.seed ?? (opts?.allowActiveRestart ? freshSeed() : next.rngSeed || freshSeed()),
  );
  applyDeal(fresh, seats, opts?.ratings ?? next.playerRatings);
  fresh.startedAt = Date.now();
  addPublicLog(fresh, "The game begins. Night falls on the town.");
  beginNight(fresh);
  return fresh;
}

export function applyAction(
  state: GameState,
  actor: { kind: "host" } | { kind: "player"; playerId: string },
  action: ClientAction,
): GameState {
  const next = cloneState(state);
  switch (action.type) {
    case "startGame":
      throw new Error("Start the game from the lobby");
    case "nightChoose":
      requirePlayerActor(actor);
      handleNightChoose(next, actor.playerId, action.targetIds);
      break;
    case "nightPrePick":
      requirePlayerActor(actor);
      handleNightPrePick(next, actor.playerId, action.targetIds);
      break;
    case "nightConfirm":
      requirePlayerActor(actor);
      handleNightConfirm(next, actor.playerId);
      break;
    case "nightReady":
      requirePlayerActor(actor);
      handleNightReady(next, actor.playerId);
      break;
    case "slayerShot":
      requirePlayerActor(actor);
      handleSlayerShot(next, actor.playerId, action.targetId);
      break;
    case "nominate":
      requirePlayerActor(actor);
      handleNominate(next, actor.playerId, action.targetId);
      break;
    case "vote":
      requirePlayerActor(actor);
      handleVote(next, actor.playerId, action.yes, action.nomineeId);
      break;
    case "skipVoteTurn":
      requirePlayerActor(actor);
      skipVoteTurn(next, actor.playerId, action.nomineeId);
      break;
    case "extendVoteTurn":
      requirePlayerActor(actor);
      extendVoteTurn(next, actor.playerId, action.nomineeId);
      break;
    case "callExile":
      requirePlayerActor(actor);
      handleCallExile(next, actor.playerId, action.targetId);
      break;
    case "exileVote":
      requirePlayerActor(actor);
      handleExileVote(next, actor.playerId, action.yes);
      break;
    case "gunslingerShot":
      requirePlayerActor(actor);
      handleGunslingerShot(next, actor.playerId, action.targetId);
      break;
    case "skipPhase":
      requirePlayerActor(actor);
      handleSkipPhase(next, actor.playerId);
      break;
    case "sendChat": {
      requirePlayerActor(actor);
      const text = action.text.replace(/\s+/g, " ").trim().slice(0, 180);
      if (!text) throw new Error("Message is empty");
      const sender = next.players.find((p) => p.id === actor.playerId);
      if (!sender) throw new Error("Player not found");
      const line = `${sender.name}: ${text}`;
      addPublicLog(next, line, "chat");
      addJournalAll(next, line);
      break;
    }
    case "setTyping":
      break;
    case "voteNewGame": {
      requirePlayerActor(actor);
      if (next.phase !== "gameover") throw new Error("You can only vote for a new game after the game ends");
      const humans = next.players.filter((p) => !p.isBot);
      const pool = humans.length > 0 ? humans : next.players;
      const current = (next.newGameVoteIds ?? []).filter((id) => pool.some((p) => p.id === id));
      if (current.includes(actor.playerId)) {
        next.newGameVoteIds = current.filter((id) => id !== actor.playerId);
      } else {
        next.newGameVoteIds = [...current, actor.playerId];
      }
      const needed = Math.max(1, Math.ceil(pool.length / 2));
      if (next.newGameVoteIds.length >= needed) {
        return startGame(
          next,
          next.players.map((p) => ({ id: p.id, name: p.name, isBot: p.isBot })),
          { allowActiveRestart: true, seed: freshSeed() },
        );
      }
      break;
    }
    case "pauseDiscussion":
      requireHost(actor);
      pauseDiscussion(next);
      break;
    case "resumeDiscussion":
      requireHost(actor);
      resumeDiscussion(next);
      break;
    case "addDiscussionMinute":
      requireHost(actor);
      addDiscussionMinute(next);
      break;
    case "openNominations":
      requireHost(actor);
      openNominations(next);
      break;
    case "endDay":
      requireHost(actor);
      endDay(next);
      break;
    case "skipNightWait":
      requireHost(actor);
      skipNightWait(next);
      break;
    case "rollbackNight":
      throw new Error("Rollback is handled by the room host");
    case "advancePhase":
      requireHost(actor);
      advancePhase(next);
      break;
    case "playAgain":
      requireHost(actor);
      return resetToLobby(next);
    case "restartGame":
      requireHost(actor);
      return startGame(
        next,
        next.players.map((p) => ({ id: p.id, name: p.name, isBot: p.isBot })),
        { allowActiveRestart: true, seed: freshSeed() },
      );
    case "renamePlayer": {
      requireHost(actor);
      const trimmed = action.name.trim().slice(0, 20);
      if (!trimmed) throw new Error("Enter a name");
      const target = requirePlayer(next, action.playerId);
      const taken = next.players.some(
        (p) => p.id !== target.id && p.name.toLowerCase() === trimmed.toLowerCase(),
      );
      if (taken) throw new Error("That name is already taken");
      target.name = trimmed;
      break;
    }
    default: {
      const exhaustive: never = action;
      throw new Error(`Unknown action ${(exhaustive as ClientAction).type}`);
    }
  }
  tick(next);
  return next;
}

export function tick(state: GameState, now = Date.now()): boolean {
  let changed = false;
  if (state.phase === "night" && state.nightStepEndsAt && now >= state.nightStepEndsAt) {
    skipNightWait(state);
    changed = true;
  }
  if (state.phase === "dawn" && state.discussionEndsAt && now >= state.discussionEndsAt) {
    beginDayFromDawn(state);
    changed = true;
  }
  if (state.phase === "execution" && state.discussionEndsAt && now >= state.discussionEndsAt) {
    advanceFromExecution(state);
    changed = true;
  }
  if (
    state.phase === "discussion" &&
    !state.discussionPaused &&
    state.discussionEndsAt &&
    now >= state.discussionEndsAt
  ) {
    openNominations(state);
    changed = true;
  }
  if (state.phase === "voting" && advanceVote(state, now)) changed = true;
  if (state.currentExile && now >= state.currentExile.endsAt) {
    resolveExile(state);
    changed = true;
  }
  if (
    state.phase === "nominations" &&
    !state.currentNomination &&
    state.nominationEndsAt &&
    now >= state.nominationEndsAt
  ) {
    endDay(state);
    changed = true;
  }
  if (state.phase !== "lobby" && state.phase !== "gameover" && state.phase !== "night") {
    checkWinCondition(state);
  }
  return changed;
}

function advancePhase(state: GameState): void {
  switch (state.phase) {
    case "night":
      skipNightWait(state);
      break;
    case "dawn":
      beginDayFromDawn(state);
      break;
    case "discussion":
      if (state.currentExile) resolveExile(state);
      else openNominations(state);
      break;
    case "nominations":
      if (state.currentExile) resolveExile(state);
      else endDay(state);
      break;
    case "voting":
      resolveVote(state);
      break;
    case "execution":
      advanceFromExecution(state);
      break;
    case "lobby":
    case "gameover":
      break;
    default: {
      const exhaustive: never = state.phase;
      throw new Error(`Unhandled phase ${exhaustive}`);
    }
  }
}

function resetToLobby(state: GameState): GameState {
  const lobby = createLobbyState(state.settings, freshSeed());
  addPublicLog(lobby, "The room is ready for another game.");
  return lobby;
}

function requireHost(actor: { kind: "host" } | { kind: "player"; playerId: string }): asserts actor is { kind: "host" } {
  if (actor.kind !== "host") throw new Error("Only the host can do that");
}

function requirePlayerActor(
  actor: { kind: "host" } | { kind: "player"; playerId: string },
): asserts actor is { kind: "player"; playerId: string } {
  if (actor.kind !== "player") throw new Error("Only a seated player can do that");
}

export function markDawn(state: GameState): void {
  if ((state.phase === "dawn" || state.phase === "execution") && !state.discussionEndsAt) {
    state.discussionEndsAt = Date.now() + 7000;
  }
}

export { requirePlayer };
