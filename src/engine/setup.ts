import { pickAssortedRoles, pickDeckAssortment } from "./assortments";
import { assignBagToSeats, eloHandicapFromDelta, ratingOf, teamEloAverages } from "./elo";
import { makeId } from "./ids";
import { DISTRIBUTION, ROLES } from "./roles";
import { getScript } from "./scripts";
import { pickOne } from "./rng";
import {
  initStorytellerNarrative,
  pickDemonBluffs,
  pickDrunkBelief,
  pickRedHerringIndex,
  selectTownsfolkBag,
} from "./storyteller";
import type { DeckAssortmentId, GameState, Player, RoleId, RoomSettings } from "./types";

export interface LobbySeat {
  id: string;
  name: string;
  isBot: boolean;
}

export function emptyNightActions() {
  return {
    poisonTargetId: null,
    monkTargetId: null,
    impTargetId: null,
    butlerMasterId: null,
    fortuneTellerPicks: [] as string[],
    ravenkeeperTargetId: null,
    starPassTargetId: null,
    deathsTonight: [] as string[],
    executedTodayId: null,
    executedTodayRole: null,
    exorcistTargetId: null,
    demonExorcised: false,
    daProtectedId: null,
    witchCursedId: null,
    lunaticTargetId: null,
    wokeTonightIds: [] as string[],
    chambermaidPicks: [] as string[],
    dreamerTargetId: null,
    seamstressPicks: [] as string[],
    demonKilledIds: [] as string[],
    diedTodayIds: [] as string[],
  };
}

export function createLobbyState(settings: RoomSettings, seed: number): GameState {
  return {
    phase: "lobby",
    nightNumber: 0,
    dayNumber: 0,
    players: [],
    settings: { scriptId: "tb", ...settings },
    winner: null,
    winReason: null,
    redHerringId: null,
    demonBluffs: [],
    nightQueue: [],
    nightWaves: [],
    nightWaveSteps: {},
    nightIndex: 0,
    nightActions: emptyNightActions(),
    nightReadyIds: [],
    nightPrompts: {},
    spySnapshot: null,
    discussionEndsAt: null,
    discussionPaused: false,
    discussionRemainingMs: null,
    nominationEndsAt: null,
    nominationRemainingMs: null,
    daySkipIds: [],
    newGameVoteIds: [],
    currentNomination: null,
    nominationsToday: [],
    onBlockId: null,
    onBlockVotes: 0,
    dawnDeaths: [],
    dawnMessage: "",
    executionMessage: null,
    lastSlayerShot: null,
    lastAnnouncement: null,
    pendingScarletWoman: false,
    grandchildId: null,
    evilTwinGoodId: null,
    fangGuJumped: false,
    poCharged: false,
    pukkaTargetId: null,
    mastermindDay: false,
    demonVotedToday: false,
    minionNominatedToday: false,
    anomalyCount: 0,
    lastDaTargetId: null,
    lastExorcistTargetId: null,
    courtierDrunkId: null,
    courtierDrunkNights: 0,
    minstrelDrunkDay: false,
    sweetheartDrunkId: null,
    vigormortisPoisonIds: [],
    lastShabalothVictims: [],
    playerRatings: null,
    storyteller: null,
    publicLog: [],
    journals: {},
    rngSeed: seed,
    startedAt: null,
  };
}

export function adjustedDistribution(
  playerCount: number,
  hasBaron: boolean,
  skipOutsiders = false,
  outsiderDelta = 0,
  maxOutsiders = 4,
) {
  const base = DISTRIBUTION[playerCount];
  if (!base) {
    throw new Error("Supports 5 to 15 players");
  }
  if (skipOutsiders) {
    return {
      townsfolk: base.townsfolk + base.outsiders,
      outsiders: 0,
      minions: base.minions,
      demons: base.demons,
    };
  }
  const delta = (hasBaron ? 2 : 0) + outsiderDelta;
  const clampedOutsiders = Math.max(0, Math.min(maxOutsiders, base.outsiders + delta));
  const townsfolk = base.townsfolk + base.outsiders - clampedOutsiders;
  if (townsfolk < 0) {
    throw new Error("Role setup produced a negative Townsfolk count");
  }
  return {
    townsfolk,
    outsiders: clampedOutsiders,
    minions: base.minions,
    demons: base.demons,
  };
}

export function dealRoles(
  state: GameState,
  seats: LobbySeat[],
  ratings?: Record<string, number> | null,
): {
  roles: RoleId[];
  drunkBelief: RoleId | null;
  lunaticBelief: RoleId | null;
  redHerringIndex: number | null;
  bluffs: RoleId[];
  goodAvgElo: number;
  evilAvgElo: number;
  eloDelta: number;
  assortmentId: DeckAssortmentId;
  assortmentLabel: string;
} {
  const count = seats.length;
  if (count < 5 || count > 15) {
    throw new Error("Need 5 to 15 players");
  }
  const script = getScript(state.settings.scriptId);
  const skipOutsiders = Boolean(state.settings.skipOutsiders);
  const minionCount = DISTRIBUTION[count]!.minions;
  const teensy = Boolean(state.settings.teensyville) || count <= 6;

  const resolvedRatings = ratings ?? state.playerRatings;
  const assortment = pickDeckAssortment(
    state,
    script.id,
    resolvedRatings,
    seats.map((seat) => seat.id),
  );
  const banned = new Set<RoleId>([
    ...(teensy ? script.teensyBannedRoles : []),
    ...(skipOutsiders ? script.skipOutsiderExcludedRoles : []),
  ]);
  const demonPool = script.demons.filter((id) => !banned.has(id));
  const demon = pickAssortedRoles(state, demonPool, 1, assortment.demons)[0]!;
  const minionPool = script.minions.filter((id) => !banned.has(id));
  const minions = pickAssortedRoles(state, minionPool, minionCount, assortment.minions);

  let outsiderDelta = 0;
  if (!skipOutsiders) {
    for (const role of [...minions, demon]) {
      const mod = script.outsiderModifiers[role];
      if (typeof mod === "number") {
        outsiderDelta += mod;
      } else if (mod === "pm1") {
        outsiderDelta += DISTRIBUTION[count]!.outsiders < script.outsiders.length ? 1 : -1;
      }
    }
  }

  const dist = adjustedDistribution(count, false, skipOutsiders, outsiderDelta, script.outsiders.length);
  const townsfolkPool = script.townsfolk.filter((id) => !banned.has(id));
  const townsfolk = selectTownsfolkBag(state, townsfolkPool, dist.townsfolk, {
    preferred: assortment.townsfolk,
    balanced: assortment.id === "classic",
  });
  const outsiders = skipOutsiders
    ? []
    : pickAssortedRoles(state, script.outsiders, dist.outsiders, assortment.outsiders);
  const bag = [...townsfolk, ...outsiders, ...minions, demon];
  if (bag.length !== count) {
    throw new Error("Role bag size mismatch");
  }

  const roles = assignBagToSeats(
    state,
    seats.map((seat) => seat.id),
    bag,
    resolvedRatings,
  );
  const elo = teamEloAverages(
    seats.map((seat) => seat.id),
    roles,
    resolvedRatings,
  );
  const eloHandicap = eloHandicapFromDelta(elo.delta);

  const inPlay = new Set(roles);
  const notInPlayTownsfolk = townsfolkPool.filter((id) => !inPlay.has(id));
  const drunkBelief = roles.includes("drunk")
    ? pickDrunkBelief(state, notInPlayTownsfolk, script.townsfolk, eloHandicap)
    : null;
  const lunaticBelief = roles.includes("lunatic") ? demon : null;

  const redHerringIndex = pickRedHerringIndex(state, roles, eloHandicap);

  const scriptGood = [...script.townsfolk, ...script.outsiders];
  const preferredBluffPool = skipOutsiders
    ? townsfolkPool.filter((id) => !inPlay.has(id))
    : scriptGood.filter((id) => !inPlay.has(id) && id !== drunkBelief);
  const fallbackBluffPool = scriptGood.filter(
    (id) => !inPlay.has(id) && id !== drunkBelief && !preferredBluffPool.includes(id),
  );
  const bluffs = pickDemonBluffs(state, preferredBluffPool, fallbackBluffPool, eloHandicap);

  return {
    roles,
    drunkBelief,
    lunaticBelief,
    redHerringIndex,
    bluffs,
    goodAvgElo: elo.goodAvg,
    evilAvgElo: elo.evilAvg,
    eloDelta: elo.delta,
    assortmentId: assortment.id,
    assortmentLabel: assortment.label,
  };
}

export function applyDeal(
  state: GameState,
  seats: LobbySeat[],
  ratings?: Record<string, number> | null,
): void {
  const resolvedRatings: Record<string, number> = {};
  for (const seat of seats) {
    resolvedRatings[seat.id] = ratingOf(ratings ?? state.playerRatings, seat.id);
  }
  state.playerRatings = resolvedRatings;
  const dealt = dealRoles(state, seats, resolvedRatings);
  state.players = seats.map((seat, index) => {
    const role = dealt.roles[index]!;
    const believedRole =
      role === "drunk" && dealt.drunkBelief
        ? dealt.drunkBelief
        : role === "lunatic" && dealt.lunaticBelief
          ? dealt.lunaticBelief
          : role;
    const player: Player = {
      id: seat.id,
      name: seat.name,
      seat: index,
      isBot: seat.isBot,
      connected: true,
      alive: true,
      ghostVoteAvailable: false,
      role,
      believedRole,
      poisoned: false,
      protected: false,
      drunk: false,
      foolUsed: false,
      onceUsed: false,
      zombuulFakeDead: false,
      keptAbility: false,
      masterId: null,
      slayerUsed: false,
      virginAbilityUsed: false,
      nominatedToday: false,
      beenNominatedToday: false,
      hasVotedThisNomination: false,
      currentVote: null,
    };
    state.journals[player.id] = [
      {
        id: makeId("j"),
        night: 0,
        day: 0,
        phase: "lobby",
        text:
          role === "drunk" || role === "lunatic"
            ? `You are the ${ROLES[believedRole].name}. ${ROLES[believedRole].ability}`
            : `You are the ${ROLES[role].name}. ${ROLES[role].ability}`,
        private: true,
      },
    ];
    return player;
  });

  state.redHerringId =
    dealt.redHerringIndex !== null ? state.players[dealt.redHerringIndex]?.id ?? null : null;
  state.demonBluffs = dealt.bluffs;
  initStorytellerNarrative(state, {
    goodAvgElo: dealt.goodAvgElo,
    evilAvgElo: dealt.evilAvgElo,
    eloDelta: dealt.eloDelta,
    assortmentId: dealt.assortmentId,
    assortmentLabel: dealt.assortmentLabel,
  });

  const grandmother = state.players.find((p) => p.role === "grandmother");
  if (grandmother) {
    const goodOthers = state.players.filter((p) => p.id !== grandmother.id && ROLES[p.role].alignment === "good");
    state.grandchildId = goodOthers.length > 0 ? pickOne(state, goodOthers).id : null;
  }

  const evilTwin = state.players.find((p) => p.role === "eviltwin");
  if (evilTwin) {
    const goodPlayers = state.players.filter((p) => ROLES[p.role].alignment === "good");
    state.evilTwinGoodId = goodPlayers.length > 0 ? pickOne(state, goodPlayers).id : null;
  }

  const noDashii = state.players.find((p) => p.role === "nodashii");
  if (noDashii) {
    const n = state.players.length;
    const idx = state.players.findIndex((p) => p.id === noDashii.id);
    for (const dir of [1, -1]) {
      for (let step = 1; step < n; step += 1) {
        const candidate = state.players[(idx + dir * step + n) % n]!;
        if (ROLES[candidate.role].type === "townsfolk") {
          candidate.poisoned = true;
          break;
        }
      }
    }
  }
}
