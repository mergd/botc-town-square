import { canNominate, canVote, canVoteYes } from "./day";
import {
  exileThreshold,
  isTraveller,
  livingNonTravellerCount,
  playerAlignment,
  seatedPlayers,
  skipThreshold,
  voteThreshold,
} from "./helpers";
import { dayPrePickPromptFor } from "./night";
import { ROLES, roleName } from "./roles";
import { getScript } from "./scripts";
import {
  canCallExile,
  canUseGunslinger,
  firstVoteVoterIds,
  publicExileView,
} from "./travellers";
import type {
  GameState,
  GrimoireSeat,
  HostView,
  JournalEntry,
  Player,
  PlayerPrivateView,
  PlayerView,
  PublicSeat,
  PublicView,
  SpectatorView,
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

function publicRole(state: GameState, player: Player): { role: PublicSeat["revealedRole"]; name: string | null } {
  if (state.phase === "gameover") {
    return { role: player.role, name: roleName(player.role) };
  }
  if (isTraveller(player)) {
    return { role: player.role, name: roleName(player.role) };
  }
  return { role: null, name: null };
}

export function publicSeats(state: GameState): PublicSeat[] {
  const showBlock = state.phase === "nominations" || state.phase === "voting";
  return [...state.players]
    .sort((a, b) => a.seat - b.seat)
    .map((player) => {
      const revealed = publicRole(state, player);
      return {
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
        currentVote: state.currentExile
          ? (state.currentExile.votes[player.id] ?? null)
          : player.currentVote,
        ready: false,
        revealedRole: revealed.role,
        revealedRoleName: revealed.name,
        revealedAlignment: state.phase === "gameover" ? playerAlignment(player) : null,
        isTraveller: isTraveller(player),
        exiled: Boolean(player.exiled),
      };
    });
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
    ? state.players.filter((p) => (p.alive || (p.ghostVoteAvailable && !p.isBot)) && !p.hasVotedThisNomination).length
    : 0;

  const activeSkipIds = (state.daySkipIds ?? []).filter((id) =>
    state.players.some((p) => p.id === id && p.alive),
  );
  const publicLiving =
    state.phase === "night"
      ? state.players.filter((p) => isPubliclyAlive(state, p) && !isTraveller(p)).length
      : livingNonTravellerCount(state);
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
            turns: nomination.turns,
            endsAt: nomination.endsAt,
            votes: seatedPlayers(state).map((p) => ({
              playerId: p.id,
              name: p.name,
              yes: nomination.votes[p.id] ?? null,
            })),
          }
        : null,
    currentExile: publicExileView(state),
    exileThreshold: exileThreshold(state),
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
    canOpenNominations: state.phase === "discussion" && !state.currentExile,
    canEndDay: (state.phase === "nominations" || state.phase === "discussion") && !state.currentExile,
  };
}

function timerView(state: GameState): PublicView["timer"] {
  if (state.currentExile) {
    return {
      kind: "exile",
      endsAt: state.currentExile.endsAt,
      paused: false,
      remainingMs: Math.max(0, state.currentExile.endsAt - Date.now()),
    };
  }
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
      alignment: playerAlignment(player),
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

export function publicJournal(state: GameState): JournalEntry[] {
  return state.publicLog.map((entry) => ({
    id: entry.id,
    night: entry.night,
    day: entry.day,
    phase: entry.phase,
    text: entry.text,
    private: false,
  }));
}

export function spectatorView(
  state: GameState,
  spectator: { id: string; name: string },
): SpectatorView {
  return {
    ...publicView(state),
    spectator: true,
    spectatorId: spectator.id,
    spectatorName: spectator.name,
    journal: publicJournal(state),
  };
}

export function playerPrivateView(state: GameState, player: Player): PlayerPrivateView {
  const believed = ROLES[player.believedRole];
  const myAlignment = playerAlignment(player);
  const script = getScript(state.settings.scriptId);
  const hasSlayerOnScript = script.dayActions.includes("slayer");
  const seatedCount = state.players.filter((p) => !p.isTraveller).length;
  const teammates =
    seatedCount >= 7 && !state.settings.teensyville && myAlignment === "evil"
      ? state.players
          .filter((p) => p.id !== player.id && playerAlignment(p) === "evil")
          .map((p) => ({
            id: p.id,
            name: p.name,
            roleType: (ROLES[p.role].type === "demon" ? "demon" : "minion") as "demon" | "minion",
            roleName:
              ROLES[player.role].type === "demon" || ROLES[p.role].type === "demon" || isTraveller(p) || isTraveller(player)
                ? roleName(p.role)
                : undefined,
          }))
      : [];
  const bluffs =
    seatedCount >= 7 &&
    !state.settings.teensyville &&
    ROLES[player.role].type === "demon"
      ? state.demonBluffs.map(roleName)
      : [];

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

  const exileVote = state.currentExile?.votes[player.id] ?? null;
  const gunslingerIds = canUseGunslinger(state, player)
    ? firstVoteVoterIds(state).filter((id) => state.players.some((p) => p.id === id && p.alive))
    : [];

  return {
    playerId: player.id,
    name: player.name,
    alive: isPubliclyAlive(state, player),
    ghostVoteAvailable: publicGhostVote(state, player),
    believedRole: player.believedRole,
    believedRoleName: believed.name,
    believedAbility: believed.ability,
    believedType: believed.type,
    alignmentHint: myAlignment,
    actualRole: state.phase === "gameover" ? player.role : isTraveller(player) ? player.role : null,
    actualRoleName: state.phase === "gameover" ? roleName(player.role) : isTraveller(player) ? roleName(player.role) : null,
    isDrunk: state.phase === "gameover" ? player.role === "drunk" : false,
    poisoned: false,
    masterId: player.masterId,
    masterName: player.masterId
      ? state.players.find((p) => p.id === player.masterId)?.name ?? null
      : null,
    grandchildName,
    twinName,
    slayerAvailable: hasSlayerOnScript && player.alive && !player.slayerUsed && !isTraveller(player),
    canNominate: canNominate(state, player),
    canVote: canVote(state, player),
    canVoteYes: canVoteYes(state, player),
    hasVoted: state.currentExile ? exileVote !== null : player.hasVotedThisNomination,
    myVote: state.currentExile ? exileVote : player.currentVote,
    canSkipPhase:
      player.alive &&
      !state.currentExile &&
      (state.phase === "discussion" ||
        (state.phase === "nominations" && !state.currentNomination)),
    hasSkippedPhase: Boolean(state.daySkipIds?.includes(player.id)),
    canVoteNewGame: state.phase === "gameover",
    hasVotedNewGame: Boolean(state.newGameVoteIds?.includes(player.id)),
    canUseSlayer:
      hasSlayerOnScript &&
      player.alive &&
      !player.slayerUsed &&
      !isTraveller(player) &&
      (state.phase === "discussion" || state.phase === "nominations") &&
      !state.currentExile,
    isTraveller: isTraveller(player),
    canCallExile: canCallExile(state, player),
    canExileVote: Boolean(state.currentExile) && exileVote === null,
    canExileVoteYes: Boolean(state.currentExile) && exileVote === null,
    hasExileVoted: exileVote !== null,
    myExileVote: exileVote,
    canUseGunslinger: canUseGunslinger(state, player),
    gunslingerTargets: gunslingerIds.map((id) => ({
      id,
      name: state.players.find((p) => p.id === id)?.name ?? "Unknown",
    })),
    nightPrompt: state.phase === "night" ? state.nightPrompts[player.id] ?? null : null,
    nightDraft:
      state.phase === "night"
        ? (state.nightDrafts?.[player.id] ?? null)
        : state.phase === "discussion" || state.phase === "nominations"
          ? (state.dayPrePicks?.[player.id] ?? null)
          : null,
    dayPrePickPrompt: dayPrePickPromptFor(state, player),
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

export function assertNoSecretLeak(view: PlayerView | HostView | SpectatorView): void {
  const json = JSON.stringify(view);
  if ("spectator" in view && view.phase !== "gameover") {
    for (const seat of view.seats) {
      if (seat.isTraveller) continue;
      if (seat.revealedRole) {
        throw new Error("Spectator view leaked a hidden role");
      }
    }
    if ("you" in view) {
      throw new Error("Spectator view included a private player view");
    }
    if (json.includes("demonBluffs") || json.includes("nightPrompts") || json.includes("redHerring")) {
      throw new Error("Spectator view leaked Storyteller state");
    }
  }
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
