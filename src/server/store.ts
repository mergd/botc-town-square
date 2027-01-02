import { BASE_ELO } from "../engine/elo";
import { DEFAULT_SETTINGS, applyAction, markDawn, newGame, startGame, tick } from "../engine/engine";
import { makeId, makeSecret, secretsMatch } from "../engine/ids";
import { ROLES } from "../engine/roles";
import { addTravellerPlayer } from "../engine/travellers";
import { hostView, playerView, spectatorView } from "../engine/view";
import type {
  ClientAction,
  GameState,
  HostView,
  PlayerStanding,
  PlayerView,
  RoomSettings,
  SpectatorView,
} from "../engine/types";

export interface SeatRecord {
  id: string;
  name: string;
  token: string;
  connected: boolean;
  isBot?: boolean;
}

export interface SpectatorRecord {
  id: string;
  name: string;
  token: string;
  connected: boolean;
}

export type JoinKind = "player" | "spectator" | "traveller";

export interface RoomRecord {
  code: string;
  name?: string | null;
  hostToken: string;
  designatedHostId?: string | null;
  designatedHostCleared?: boolean;
  seats: SeatRecord[];
  spectators?: SpectatorRecord[];
  typingUntil?: Record<string, number>;
  settings: RoomSettings;
  game: GameState;
  lastNightSnapshot?: GameState | null;
  ratings?: Record<string, PlayerStanding>;
  lastRatedGameStartedAt?: number | null;
  createdAt: number;
  lastActiveAt: number;
  rev?: number;
}

export type HostAuth = string | { hostToken?: string; playerToken?: string };

const ROOM_IDLE_MS = 3 * 60 * 60 * 1000;
const ROOM_MAX_AGE_MS = 8 * 60 * 60 * 1000;
const ELO_K = 32;

export function createRoomRecord(code: string): RoomRecord {
  const now = Date.now();
  return {
    code: code.toUpperCase(),
    name: null,
    hostToken: makeSecret(),
    designatedHostId: null,
    designatedHostCleared: false,
    seats: [],
    spectators: [],
    settings: { ...DEFAULT_SETTINGS },
    game: newGame(DEFAULT_SETTINGS),
    ratings: {},
    lastRatedGameStartedAt: null,
    createdAt: now,
    lastActiveAt: now,
  };
}

export function roomExpired(room: RoomRecord, now = Date.now()): boolean {
  return now - room.lastActiveAt > ROOM_IDLE_MS || now - room.createdAt > ROOM_MAX_AGE_MS;
}

export function touchRoom(room: RoomRecord): void {
  room.lastActiveAt = Date.now();
}

export function joinRoom(
  room: RoomRecord,
  name: string,
  token?: string,
  kind: JoinKind = "player",
): { playerId: string; token: string; kind: JoinKind } {
  touchRoom(room);
  room.spectators ??= [];

  if (token) {
    const existing = room.seats.find((s) => secretsMatch(s.token, token));
    if (existing) {
      const trimmed = name.trim().slice(0, 20);
      existing.connected = true;
      if (trimmed && trimmed.toLowerCase() !== existing.name.toLowerCase()) {
        const taken = nameTaken(room, trimmed, existing.id);
        if (!taken) existing.name = trimmed;
      }
      syncPlayers(room);
      return { playerId: existing.id, token: existing.token, kind: "player" };
    }
    const spectator = room.spectators.find((s) => secretsMatch(s.token, token));
    if (spectator) {
      const joinable = room.game.phase === "lobby" || room.game.phase === "gameover";
      if (joinable && kind === "player") {
        room.spectators = room.spectators.filter((s) => s.id !== spectator.id);
      } else {
        spectator.connected = true;
        const trimmed = name.trim().slice(0, 20);
        if (trimmed && trimmed.toLowerCase() !== spectator.name.toLowerCase()) {
          if (!nameTaken(room, trimmed, spectator.id)) spectator.name = trimmed;
        }
        return { playerId: spectator.id, token: spectator.token, kind: "spectator" };
      }
    }
  }

  if (kind === "spectator") {
    return joinSpectator(room, name);
  }

  const trimmed = name.trim().slice(0, 20);
  if (!trimmed) throw new Error("Enter a name");
  if (nameTaken(room, trimmed)) throw new Error("That name is already taken");

  const live = room.game.phase !== "lobby" && room.game.phase !== "gameover";
  if (live) {
    return joinSpectator(room, name);
  }
  if (kind === "traveller") throw new Error("Travellers join after the game has started");
  if (room.seats.length >= 15) throw new Error("This room is full");

  const seat: SeatRecord = {
    id: makeSecret(),
    name: trimmed,
    token: makeSecret(),
    connected: true,
  };
  room.seats.push(seat);
  assignDefaultDesignatedHost(room);
  syncPlayers(room);
  return { playerId: seat.id, token: seat.token, kind: "player" };
}

function joinSpectator(room: RoomRecord, name: string): { playerId: string; token: string; kind: JoinKind } {
  room.spectators ??= [];
  let trimmed = name.trim().slice(0, 20);
  if (!trimmed) {
    trimmed = uniqueSpectatorName(room);
  }
  if (nameTaken(room, trimmed)) throw new Error("That name is already taken");
  const spectator: SpectatorRecord = {
    id: makeSecret(),
    name: trimmed,
    token: makeSecret(),
    connected: true,
  };
  room.spectators.push(spectator);
  return { playerId: spectator.id, token: spectator.token, kind: "spectator" };
}

function joinTraveller(room: RoomRecord, name: string): { playerId: string; token: string; kind: JoinKind } {
  if (room.game.phase === "gameover") throw new Error("The game is already over");
  if (room.settings.allowTravellers === false) throw new Error("The host has closed Traveller joins");
  if (room.seats.length >= 15) throw new Error("This room is full");
  const seat: SeatRecord = {
    id: makeSecret(),
    name,
    token: makeSecret(),
    connected: true,
  };
  room.seats.push(seat);
  addTravellerPlayer(room.game, { id: seat.id, name: seat.name, isBot: false });
  return { playerId: seat.id, token: seat.token, kind: "traveller" };
}

function nameTaken(room: RoomRecord, name: string, exceptId?: string): boolean {
  const lower = name.toLowerCase();
  if (room.seats.some((s) => s.id !== exceptId && s.name.toLowerCase() === lower)) return true;
  return (room.spectators ?? []).some((s) => s.id !== exceptId && s.name.toLowerCase() === lower);
}

function uniqueSpectatorName(room: RoomRecord): string {
  let n = (room.spectators?.length ?? 0) + 1;
  let name = `Spectator ${n}`;
  while (nameTaken(room, name)) {
    n += 1;
    name = `Spectator ${n}`;
  }
  return name;
}

const BOT_NAMES = [
  "Bot Ada",
  "Bot Bram",
  "Bot Cora",
  "Bot Dax",
  "Bot Etta",
  "Bot Finn",
  "Bot Gwen",
  "Bot Hugo",
  "Bot Iris",
  "Bot Jude",
  "Bot Kira",
  "Bot Liam",
  "Bot Mara",
  "Bot Nico",
  "Bot Opal",
];

export function updateLobby(
  room: RoomRecord,
  auth: HostAuth,
  patch: {
    name?: string | null;
    settings?: Partial<RoomSettings>;
    order?: string[];
    kickId?: string;
    rename?: { playerId: string; name: string };
    designatedHostId?: string | null;
    addBots?: number;
    clearBots?: boolean;
  },
): void {
  requireHost(room, auth);
  if ("name" in patch) {
    const trimmed = (patch.name ?? "").trim().slice(0, 32);
    room.name = trimmed || null;
  }
  if (patch.rename) {
    renameSeat(room, patch.rename.playerId, patch.rename.name);
  }
  if ("designatedHostId" in patch) {
    const nextId = patch.designatedHostId ?? null;
    if (nextId !== null && !room.seats.some((s) => s.id === nextId)) {
      throw new Error("Unknown player");
    }
    room.designatedHostId = nextId;
    room.designatedHostCleared = nextId === null;
  }
  if (patch.settings || patch.kickId || patch.order || patch.addBots || patch.clearBots) {
    if (room.game.phase !== "lobby" && room.game.phase !== "gameover") {
      throw new Error("Lobby settings can only change between games");
    }
  }
  if (patch.settings) {
    room.settings = {
      scriptId: patch.settings.scriptId ?? room.settings.scriptId ?? "tb",
      nightSeconds: clamp(patch.settings.nightSeconds ?? room.settings.nightSeconds ?? 20, 10, 60),
      discussionSeconds: clamp(patch.settings.discussionSeconds ?? room.settings.discussionSeconds, 30, 600),
      voteSeconds: clamp(patch.settings.voteSeconds ?? room.settings.voteSeconds, 15, 120),
      nominationSeconds: clamp(patch.settings.nominationSeconds ?? room.settings.nominationSeconds, 30, 600),
      teensyville: patch.settings.teensyville ?? room.settings.teensyville,
      skipOutsiders: patch.settings.skipOutsiders ?? room.settings.skipOutsiders ?? false,
      nightAutoAdvance: patch.settings.nightAutoAdvance ?? room.settings.nightAutoAdvance ?? true,
      allowTravellers: patch.settings.allowTravellers ?? room.settings.allowTravellers ?? true,
    };
    room.game.settings = room.settings;
  }
  if (patch.clearBots) {
    room.seats = room.seats.filter((s) => !s.isBot);
    reassignDesignatedHostIfMissing(room);
  }
  if (patch.addBots && patch.addBots > 0) {
    const toAdd = Math.min(Math.floor(patch.addBots), Math.max(0, 15 - room.seats.length));
    for (let i = 0; i < toAdd; i += 1) {
      const taken = new Set(room.seats.map((s) => s.name.toLowerCase()));
      const base = BOT_NAMES.find((n) => !taken.has(n.toLowerCase())) ?? `Bot ${room.seats.length + 1}`;
      let name = base;
      let suffix = 2;
      while (taken.has(name.toLowerCase())) {
        name = `${base} ${suffix}`;
        suffix += 1;
      }
      room.seats.push({
        id: makeId("b"),
        name,
        token: makeSecret(),
        connected: true,
        isBot: true,
      });
    }
  }
  if (patch.kickId) {
    room.seats = room.seats.filter((s) => s.id !== patch.kickId);
    reassignDesignatedHostIfMissing(room);
  }
  if (patch.order) {
    const map = new Map(room.seats.map((s) => [s.id, s]));
    const next = patch.order.map((id) => map.get(id)).filter((s): s is SeatRecord => Boolean(s));
    for (const seat of room.seats) {
      if (!next.some((s) => s.id === seat.id)) next.push(seat);
    }
    room.seats = next;
  }
  syncPlayers(room);
  touchRoom(room);
}

function renameSeat(room: RoomRecord, playerId: string, name: string): void {
  const seat = room.seats.find((s) => s.id === playerId);
  if (!seat) throw new Error("Unknown player");
  const trimmed = name.trim().slice(0, 20);
  if (!trimmed) throw new Error("Enter a name");
  const taken = room.seats.some(
    (s) => s.id !== seat.id && s.name.toLowerCase() === trimmed.toLowerCase(),
  );
  if (taken) throw new Error("That name is already taken");
  seat.name = trimmed;
}

function captureNightSnapshot(room: RoomRecord): void {
  if (room.game.phase !== "night") return;
  if (
    room.lastNightSnapshot &&
    room.lastNightSnapshot.startedAt === room.game.startedAt &&
    room.lastNightSnapshot.nightNumber === room.game.nightNumber
  ) {
    return;
  }
  room.lastNightSnapshot = structuredClone(room.game);
}

export function startRoom(room: RoomRecord, auth: HostAuth): void {
  requireHost(room, auth);
  room.game.settings = room.settings;
  room.lastNightSnapshot = null;
  room.game = startGame(
    room.game,
    room.seats.map((s) => ({ id: s.id, name: s.name, isBot: Boolean(s.isBot) })),
    { ratings: ratingsMap(room) },
  );
  captureNightSnapshot(room);
  markDawn(room.game);
  touchRoom(room);
}

export function act(
  room: RoomRecord,
  auth: { hostToken?: string; playerToken?: string },
  action: ClientAction,
): void {
  if (action.type === "playAgain") {
    requireHost(room, auth);
    const seats = room.seats;
    room.game = newGame(room.settings);
    room.lastNightSnapshot = null;
    room.seats = seats;
    syncPlayers(room);
    touchRoom(room);
    return;
  }
  if (action.type === "restartGame") {
    requireHost(room, auth);
    room.game.settings = room.settings;
    room.lastNightSnapshot = null;
    room.game = startGame(
      room.game,
      room.seats.map((s) => ({ id: s.id, name: s.name, isBot: Boolean(s.isBot) })),
      { allowActiveRestart: true, ratings: ratingsMap(room) },
    );
    captureNightSnapshot(room);
    syncPlayers(room);
    markDawn(room.game);
    touchRoom(room);
    return;
  }
  if (action.type === "rollbackNight") {
    requireHost(room, auth);
    if (room.game.phase === "lobby" || room.game.phase === "gameover") {
      throw new Error("Cannot roll back night right now");
    }
    if (!room.lastNightSnapshot) {
      throw new Error("No night snapshot available to roll back to");
    }
    const restored = structuredClone(room.lastNightSnapshot);
    const secs = Math.max(5, Math.min(120, room.settings.nightSeconds ?? 20));
    restored.nightStepEndsAt = Date.now() + secs * 1000;
    room.game = restored;
    syncPlayers(room);
    touchRoom(room);
    return;
  }
  if (action.type === "renamePlayer") {
    requireHost(room, auth);
    renameSeat(room, action.playerId, action.name);
    syncPlayers(room);
    touchRoom(room);
    return;
  }
  if (action.type === "voteNewGame") {
    const seat = room.seats.find((s) => secretsMatch(s.token, auth.playerToken));
    if (!seat) throw new Error("Not authorized");
    room.game.settings = room.settings;
    room.game = applyAction(room.game, { kind: "player", playerId: seat.id }, action);
    captureNightSnapshot(room);
    syncPlayers(room);
    markDawn(room.game);
    touchRoom(room);
    return;
  }
  if (action.type === "setTyping") {
    const seat = room.seats.find((s) => secretsMatch(s.token, auth.playerToken));
    if (!seat) throw new Error("Not authorized");
    room.typingUntil ??= {};
    if (action.typing) {
      room.typingUntil[seat.id] = Date.now() + 4500;
    } else {
      delete room.typingUntil[seat.id];
    }
    return;
  }
  if (isHostAction(action) && isAuthorizedHost(room, auth)) {
    room.game = applyAction(room.game, { kind: "host" }, action);
    captureNightSnapshot(room);
    markDawn(room.game);
    recordGameResult(room);
    touchRoom(room);
    return;
  }
  const seat = room.seats.find((s) => secretsMatch(s.token, auth.playerToken));
  if (!seat) throw new Error("Not authorized");
  if (action.type === "sendChat" && room.typingUntil) {
    delete room.typingUntil[seat.id];
  }
  room.game = applyAction(room.game, { kind: "player", playerId: seat.id }, action);
  captureNightSnapshot(room);
  markDawn(room.game);
  recordGameResult(room);
  touchRoom(room);
}

function activeTypingNames(room: RoomRecord): string[] {
  const map = room.typingUntil;
  if (!map) return [];
  const now = Date.now();
  const names: string[] = [];
  for (const [id, until] of Object.entries(map)) {
    if (until <= now) {
      delete map[id];
      continue;
    }
    const seat = room.seats.find((s) => s.id === id);
    if (seat) names.push(seat.name);
  }
  return names;
}

export function viewFor(
  room: RoomRecord,
  auth: { hostToken?: string; playerToken?: string },
): HostView | PlayerView | SpectatorView {
  tickRoom(room);
  const typingNames = activeTypingNames(room);
  if (secretsMatch(auth.hostToken, room.hostToken)) {
    return { ...hostView(room.game, room.code), typingNames };
  }
  const seat = room.seats.find((s) => secretsMatch(s.token, auth.playerToken));
  if (seat) {
    if (room.game.phase === "lobby" || room.game.players.length === 0) {
      return { ...hostView(room.game, room.code), typingNames };
    }
    return { ...playerView(room.game, seat.id), typingNames };
  }
  const spectator = (room.spectators ?? []).find((s) => secretsMatch(s.token, auth.playerToken));
  if (!spectator) throw new Error("Not authorized");
  return { ...spectatorView(room.game, spectator), typingNames };
}

export function lobbySnapshot(room: RoomRecord) {
  return {
    code: room.code,
    name: room.name ?? null,
    rev: room.rev ?? 0,
    phase: room.game.phase,
    designatedHostId: room.designatedHostId ?? null,
    settings: room.settings,
    seats: room.seats.map((s, index) => ({
      id: s.id,
      name: s.name,
      seat: index,
      connected: s.connected,
      isBot: Boolean(s.isBot),
    })),
    standings: standingsFor(room),
  };
}

export function tickRoom(room: RoomRecord): boolean {
  const changed = tick(room.game);
  if (changed) {
    captureNightSnapshot(room);
    markDawn(room.game);
    recordGameResult(room);
  }
  return changed;
}

function ratingsMap(room: RoomRecord): Record<string, number> {
  const ratings: Record<string, number> = {};
  for (const seat of room.seats) {
    ratings[seat.id] = room.ratings?.[seat.id]?.rating ?? BASE_ELO;
  }
  return ratings;
}

function standingsFor(room: RoomRecord): PlayerStanding[] {
  const ratings = room.ratings;
  if (!ratings) return [];
  return Object.values(ratings)
    .filter((entry) => entry.games > 0)
    .sort((a, b) => b.rating - a.rating || b.wins - a.wins || a.name.localeCompare(b.name));
}

function recordGameResult(room: RoomRecord): void {
  const game = room.game;
  if (game.phase !== "gameover" || !game.winner || !game.startedAt) return;
  if (room.lastRatedGameStartedAt === game.startedAt) return;

  room.ratings ??= {};
  const pool = game.players.filter((p) => !p.isBot && !p.joinedLate);
  const goodPlayers = pool.filter((p) => (p.alignmentOverride ?? ROLES[p.role].alignment) === "good");
  const evilPlayers = pool.filter((p) => (p.alignmentOverride ?? ROLES[p.role].alignment) === "evil");
  if (goodPlayers.length === 0 || evilPlayers.length === 0) return;

  const ratingOf = (id: string) => room.ratings![id]?.rating ?? BASE_ELO;
  const avgGood = goodPlayers.reduce((sum, p) => sum + ratingOf(p.id), 0) / goodPlayers.length;
  const avgEvil = evilPlayers.reduce((sum, p) => sum + ratingOf(p.id), 0) / evilPlayers.length;
  const expectedGood = 1 / (1 + 10 ** ((avgEvil - avgGood) / 400));
  const goodWon = game.winner === "good";
  // Zero-sum pool shift scaled by team size so asymmetric Good vs Evil counts don't inflate/deflate ratings.
  const totalShift = ELO_K * (pool.length / 2) * ((goodWon ? 1 : 0) - expectedGood);
  const goodDelta = Math.round(totalShift / goodPlayers.length);
  const evilDelta = Math.round(-totalShift / evilPlayers.length);

  for (const player of pool) {
    const existing = room.ratings[player.id] ?? {
      playerId: player.id,
      name: player.name,
      rating: BASE_ELO,
      wins: 0,
      losses: 0,
      games: 0,
      lastDelta: 0,
    };
    const alignment = player.alignmentOverride ?? ROLES[player.role].alignment;
    const won = alignment === game.winner;
    const delta = alignment === "good" ? goodDelta : evilDelta;
    room.ratings[player.id] = {
      playerId: player.id,
      name: player.name,
      rating: existing.rating + delta,
      wins: existing.wins + (won ? 1 : 0),
      losses: existing.losses + (won ? 0 : 1),
      games: existing.games + 1,
      lastDelta: delta,
    };
  }
  room.lastRatedGameStartedAt = game.startedAt;
}

export function setConnected(room: RoomRecord, token: string, connected: boolean): void {
  const seat = room.seats.find((s) => secretsMatch(s.token, token));
  if (seat) {
    seat.connected = connected;
    syncPlayers(room);
    return;
  }
  const spectator = (room.spectators ?? []).find((s) => secretsMatch(s.token, token));
  if (spectator) spectator.connected = connected;
}

export function nextAlarmAt(room: RoomRecord): number | null {
  const game = room.game;
  const candidates = [
    phaseDeadline(game),
    room.lastActiveAt + ROOM_IDLE_MS,
    room.createdAt + ROOM_MAX_AGE_MS,
  ].filter((value): value is number => typeof value === "number");
  if (candidates.length === 0) return null;
  return Math.min(...candidates);
}

// Only the current phase's deadline: an expired one from an earlier phase would re-fire the alarm forever.
function phaseDeadline(game: GameState): number | null {
  switch (game.phase) {
    case "dawn":
    case "execution":
      return game.discussionEndsAt;
    case "discussion":
      return game.discussionPaused ? null : game.discussionEndsAt;
    case "nominations":
      return game.nominationEndsAt;
    case "voting":
      return game.currentNomination?.turns?.find((turn) =>
        !turn.skipped && game.currentNomination?.votes[turn.playerId] === undefined
      )?.endsAt ?? game.currentNomination?.endsAt ?? null;
    case "night":
      return game.nightStepEndsAt ?? null;
    case "lobby":
    case "gameover":
      return null;
    default: {
      const exhaustive: never = game.phase;
      return exhaustive;
    }
  }
}

function firstHumanSeatId(room: RoomRecord): string | null {
  return room.seats.find((seat) => !seat.isBot)?.id ?? null;
}

function designatedHostStillSeated(room: RoomRecord): boolean {
  return Boolean(room.designatedHostId && room.seats.some((seat) => seat.id === room.designatedHostId));
}

function assignDefaultDesignatedHost(room: RoomRecord): void {
  if (room.designatedHostCleared || designatedHostStillSeated(room)) return;
  room.designatedHostId = firstHumanSeatId(room);
}

function reassignDesignatedHostIfMissing(room: RoomRecord): void {
  if (designatedHostStillSeated(room)) return;
  if (room.designatedHostId) room.designatedHostId = null;
  assignDefaultDesignatedHost(room);
}

function isAuthorizedHost(room: RoomRecord, auth: HostAuth): boolean {
  if (typeof auth === "string") {
    return secretsMatch(room.hostToken, auth);
  }
  if (secretsMatch(room.hostToken, auth.hostToken)) return true;
  if (room.designatedHostId && auth.playerToken) {
    const designated = room.seats.find((s) => s.id === room.designatedHostId);
    if (designated && secretsMatch(designated.token, auth.playerToken)) return true;
  }
  return false;
}

function requireHost(room: RoomRecord, auth: HostAuth): void {
  if (!isAuthorizedHost(room, auth)) throw new Error("Only the host can do that");
}

function syncPlayers(room: RoomRecord): void {
  if (room.ratings) {
    for (const seat of room.seats) {
      const entry = room.ratings[seat.id];
      if (entry) entry.name = seat.name;
    }
  }
  if (room.game.phase !== "lobby") {
    for (const player of room.game.players) {
      const seat = room.seats.find((s) => s.id === player.id);
      if (seat) {
        player.connected = seat.connected;
        player.name = seat.name;
      }
    }
    return;
  }
  room.game.players = room.seats.map((seat, index) => ({
    id: seat.id,
    name: seat.name,
    seat: index,
    isBot: Boolean(seat.isBot),
    connected: seat.connected,
    alive: true,
    ghostVoteAvailable: false,
    role: "washerwoman",
    believedRole: "washerwoman",
    poisoned: false,
    protected: false,
    masterId: null,
    slayerUsed: false,
    virginAbilityUsed: false,
    nominatedToday: false,
    beenNominatedToday: false,
    hasVotedThisNomination: false,
    currentVote: null,
  }));
}

function isHostAction(action: ClientAction): boolean {
  switch (action.type) {
    case "pauseDiscussion":
    case "resumeDiscussion":
    case "addDiscussionMinute":
    case "openNominations":
    case "endDay":
    case "skipNightWait":
    case "rollbackNight":
    case "advancePhase":
    case "playAgain":
    case "restartGame":
    case "renamePlayer":
    case "startGame":
      return true;
    case "nightChoose":
    case "nightPrePick":
    case "nightConfirm":
    case "nightReady":
    case "slayerShot":
    case "nominate":
    case "vote":
    case "skipVoteTurn":
    case "extendVoteTurn":
    case "callExile":
    case "exileVote":
    case "gunslingerShot":
    case "skipPhase":
    case "sendChat":
    case "setTyping":
    case "voteNewGame":
      return false;
    default: {
      const exhaustive: never = action;
      return exhaustive;
    }
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}
