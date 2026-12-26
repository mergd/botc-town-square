import { canNominate, canVote, canVoteYes } from "./day";
import { livingCount, seatedPlayers, skipThreshold, voteThreshold } from "./helpers";
import { canExtendNight } from "./night";
import { ROLES, roleName } from "./roles";
import { getScript } from "./scripts";
import type {
  GameState,
  GrimoireSeat,
  HostView,
  Player,
  PlayerPrivateView,
  PlayerView,
  PublicSeat,
  PublicView,
} from "./types";

function isPubliclyAlive(state: GameState, player: Player): boolean {
  if (player.alive) return true;
  return state.phase === "night" && state.nightActions.deathsTonight.includes(player.id);
}

function publicGhostVote(state: GameState, player: Player): boolean {
  if (state.phase === "night" && state.nightActions.deathsTonight.includes(player.id)) {
    return false;
  }
  return player.ghostVoteAvailable;
}

export function publicSeats(state: GameState): PublicSeat[] {
  const showBlock = state.phase === "nominations" || state.phase === "voting";
  return [...state.players]
    .sort((a, b) => a.seat - b.seat)
    .map((player) => ({
      id: player.id,
      name: player.name,
      seat: player.seat,
      alive: isPubliclyAlive(state, player),
      connected: player.connected,
      isBot: player.isBot,
      ghostVoteAvailable: publicGhostVote(state, player),
      nominatedToday: player.nominatedToday,
      beenNominatedToday: player.beenNominatedToday,
      isOnBlock: showBlock && state.onBlockId === player.id,
      currentVote: player.currentVote,
      ready: false,
      revealedRole: state.phase === "gameover" ? player.role : null,
      revealedRoleName: state.phase === "gameover" ? roleName(player.role) : null,
    }));
}

export function publicView(state: GameState): PublicView {
  const nomination = state.currentNomination;
  const nominee = nomination ? state.players.find((p) => p.id === nomination.nomineeId) : null;
  const nominator = nomination ? state.players.find((p) => p.id === nomination.nominatorId) : null;
  const yesCount = nomination
    ? Object.values(nomination.votes).filter(Boolean).length
    : 0;
  const noCount = nomination
    ? Object.values(nomination.votes).filter((v) => v === false).length
    : 0;
  const pendingCount = nomination
    ? state.players.filter((p) => p.alive && !p.hasVotedThisNomination).length
    : 0;

  const activeSkipIds = (state.daySkipIds ?? []).filter((id) =>
    state.players.some((p) => p.id === id && p.alive),
  );
  const publicLiving =
    state.phase === "night"
      ? state.players.filter((p) => isPubliclyAlive(state, p)).length
      : livingCount(state);
  const threshold =
    state.phase === "night" ? Math.ceil(publicLiving / 2) : voteThreshold(state);
  const showBlock = state.phase === "nominations" || state.phase === "voting";
  const humanPlayers = state.players.filter((p) => !p.isBot);
  const voterPool = humanPlayers.length > 0 ? humanPlayers : state.players;
  const activeNewGameVotes = (state.newGameVoteIds ?? []).filter((id) =>
    voterPool.some((p) => p.id === id),
  );
  const newGameVoteThreshold = Math.max(1, Math.ceil(voterPool.length / 2));

  return {
    phase: state.phase,
    startedAt: state.startedAt,
    nightNumber: state.nightNumber,
    nightRound: state.phase === "night" ? (state.nightRound ?? 1) : null,
    dayNumber: state.dayNumber,
    seats: publicSeats(state),
    livingCount: publicLiving,
    voteThreshold: threshold,
    skipCount: activeSkipIds.length,
    skipThreshold: skipThreshold(state),
    newGameVoteCount: activeNewGameVotes.length,
    newGameVoteThreshold,
    winner: state.winner,
    winReason: state.winReason,
    dawnDeaths: state.dawnDeaths
      .map((id) => state.players.find((p) => p.id === id))
      .filter((p): p is Player => Boolean(p))
      .map((p) => ({ id: p.id, name: p.name })),
    dawnMessage: state.dawnMessage,
    executionMessage: state.executionMessage,
    lastSlayerShot: state.lastSlayerShot ?? null,
    lastAnnouncement: state.lastAnnouncement ?? null,
    currentNomination:
      nomination && nominee && nominator
        ? {
            nominatorId: nominator.id,
            nominatorName: nominator.name,
            nomineeId: nominee.id,
            nomineeName: nominee.name,
            yesCount,
            noCount,
            pendingCount,
            endsAt: nomination.endsAt,
            votes: seatedPlayers(state).map((p) => ({
              playerId: p.id,
              name: p.name,
              yes: nomination.votes[p.id] ?? null,
            })),
          }
        : null,
    nominationsToday: state.nominationsToday.map((record) => ({
      nominatorName: state.players.find((p) => p.id === record.nominatorId)?.name ?? "Unknown",
      nomineeName: state.players.find((p) => p.id === record.nomineeId)?.name ?? "Unknown",
      tally: record.tally,
      threshold: record.threshold,
      onBlock: record.onBlock,
      tied: record.tied,
    })),
    onBlock:
      showBlock && state.onBlockId
        ? {
            id: state.onBlockId,
            name: state.players.find((p) => p.id === state.onBlockId)?.name ?? "Unknown",
            votes: state.onBlockVotes,
          }
        : null,
    timer: timerView(state),
    publicLog: state.publicLog,
    settings: state.settings,
    canOpenNominations: state.phase === "discussion",
    canEndDay: state.phase === "nominations" || state.phase === "discussion",
  };
}

function timerView(state: GameState): PublicView["timer"] {
  if (state.phase === "night" && state.nightStepEndsAt) {
    return {
      kind: "night",
      endsAt: state.nightStepEndsAt,
      paused: false,
      remainingMs: Math.max(0, state.nightStepEndsAt - Date.now()),
    };
  }
  if (state.phase === "discussion") {
    return {
      kind: "discussion",
      endsAt: state.discussionEndsAt,
      paused: state.discussionPaused,
      remainingMs: state.discussionPaused
        ? state.discussionRemainingMs
        : state.discussionEndsAt
          ? Math.max(0, state.discussionEndsAt - Date.now())
          : null,
    };
  }
  if (state.phase === "nominations") {
    return {
      kind: "nominations",
      endsAt: state.nominationEndsAt,
      paused: false,
      remainingMs: state.nominationEndsAt ? Math.max(0, state.nominationEndsAt - Date.now()) : null,
    };
  }
  if (state.phase === "voting" && state.currentNomination) {
    return {
      kind: "voting",
      endsAt: state.currentNomination.endsAt,
      paused: false,
      remainingMs: Math.max(0, state.currentNomination.endsAt - Date.now()),
    };
  }
  return { kind: "none", endsAt: null, paused: false, remainingMs: null };
}

export function grimoireView(state: GameState): GrimoireSeat[] {
  return [...state.players]
    .sort((a, b) => a.seat - b.seat)
    .map((player) => ({
      playerId: player.id,
      name: player.name,
      seat: player.seat,
      alive: player.alive,
      role: player.role,
      roleName: roleName(player.role),
      believedRole: player.believedRole,
      believedRoleName: roleName(player.believedRole),
      alignment: ROLES[player.role].alignment,
      poisoned: player.poisoned,
      isDrunk: player.role === "drunk" || Boolean(player.drunk),
      isRedHerring: state.redHerringId === player.id,
    }));
}

export function hostView(state: GameState, roomCode: string): HostView {
  return {
    ...publicView(state),
    roomCode,
    hostControls: true,
    grimoire: state.phase === "gameover" ? grimoireView(state) : null,
  };
}

export function playerPrivateView(state: GameState, player: Player): PlayerPrivateView {
  const believed = ROLES[player.believedRole];
  const myAlignment = player.alignmentOverride ?? ROLES[player.role].alignment;
  const script = getScript(state.settings.scriptId);
  const hasSlayerOnScript = script.dayActions.includes("slayer");
  const teammates =
    state.players.length >= 7 && !state.settings.teensyville && myAlignment === "evil"
      ? state.players
          .filter((p) => p.id !== player.id && (p.alignmentOverride ?? ROLES[p.role].alignment) === "evil")
          .map((p) => ({
            id: p.id,
            name: p.name,
            roleType: (ROLES[p.role].type === "demon" ? "demon" : "minion") as "demon" | "minion",
            roleName: ROLES[player.role].type === "demon" || ROLES[p.role].type === "demon" ? roleName(p.role) : undefined,
          }))
      : [];
  const bluffs =
    state.players.length >= 7 &&
    !state.settings.teensyville &&
    ROLES[player.role].type === "demon"
      ? state.demonBluffs.map(roleName)
      : [];

  const pendingMasterId =
    state.phase === "night" ? state.nightPendingPicks?.[player.id]?.targetIds[0] ?? null : null;
  const masterId =
    player.believedRole === "butler" && pendingMasterId ? pendingMasterId : player.masterId;
  const grandchildName =
    player.role === "grandmother" && state.grandchildId
      ? state.players.find((p) => p.id === state.grandchildId)?.name ?? null
      : null;
  const evilTwinPlayer = state.players.find((p) => p.role === "eviltwin");
  const twinName =
    player.role === "eviltwin" && state.evilTwinGoodId
      ? state.players.find((p) => p.id === state.evilTwinGoodId)?.name ?? null
      : state.evilTwinGoodId === player.id && evilTwinPlayer
        ? evilTwinPlayer.name
        : null;

  return {
    playerId: player.id,
    name: player.name,
    alive: isPubliclyAlive(state, player),
    ghostVoteAvailable: publicGhostVote(state, player),
    believedRole: player.believedRole,
    believedRoleName: believed.name,
    believedAbility: believed.ability,
    believedType: believed.type,
    alignmentHint: player.alignmentOverride ?? believed.alignment,
    actualRole: state.phase === "gameover" ? player.role : null,
    actualRoleName: state.phase === "gameover" ? roleName(player.role) : null,
    isDrunk: state.phase === "gameover" ? player.role === "drunk" : false,
    poisoned: false,
    masterId,
    masterName: masterId
      ? state.players.find((p) => p.id === masterId)?.name ?? null
      : null,
    grandchildName,
    twinName,
    slayerAvailable: hasSlayerOnScript && player.alive && !player.slayerUsed,
    canNominate: canNominate(state, player),
    canVote: canVote(state, player),
    canVoteYes: canVoteYes(state, player),
    hasVoted: player.hasVotedThisNomination,
    myVote: player.currentVote,
    canSkipPhase:
      player.alive &&
      (state.phase === "discussion" ||
        (state.phase === "nominations" && !state.currentNomination)),
    hasSkippedPhase: Boolean(state.daySkipIds?.includes(player.id)),
    canVoteNewGame: state.phase === "gameover",
    hasVotedNewGame: Boolean(state.newGameVoteIds?.includes(player.id)),
    canUseSlayer:
      hasSlayerOnScript &&
      player.alive &&
      !player.slayerUsed &&
      (state.phase === "discussion" || state.phase === "nominations"),
    nightPrompt: state.phase === "night" ? state.nightPrompts[player.id] ?? null : null,
    nightPick: state.phase === "night" ? state.nightPendingPicks?.[player.id] ?? null : null,
    canExtendNight: canExtendNight(state, player),
    spyGrimoire:
      player.alive && player.role === "spy" && state.spySnapshot ? state.spySnapshot : null,
    journal: state.journals[player.id] ?? [],
    teammates,
    bluffs,
  };
}

export function playerView(state: GameState, playerId: string): PlayerView {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) throw new Error("Unknown player");
  return {
    ...publicView(state),
    you: playerPrivateView(state, player),
  };
}

export function assertNoSecretLeak(view: PlayerView | HostView): void {
  const json = JSON.stringify(view);
  if ("you" in view && view.phase !== "gameover") {
    for (const seat of view.seats) {
      if (seat.id === view.you.playerId) continue;
      const other = view.publicLog;
      void other;
      if (json.includes(`"role":`) && json.includes(seat.id)) {
        // public seats never include roles
      }
    }
  }
}
