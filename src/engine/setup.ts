import { makeId } from "./ids";
import {
  DISTRIBUTION,
  GOOD_ROLE_IDS,
  MINION_IDS,
  OUTSIDER_IDS,
  ROLES,
  TOWNSFOLK_IDS,
} from "./roles";
import { pickOne, shuffle } from "./rng";
import type { GameState, Player, RoleId, RoomSettings } from "./types";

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
  };
}

export function createLobbyState(settings: RoomSettings, seed: number): GameState {
  return {
    phase: "lobby",
    nightNumber: 0,
    dayNumber: 0,
    players: [],
    settings,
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
    currentNomination: null,
    nominationsToday: [],
    onBlockId: null,
    onBlockVotes: 0,
    dawnDeaths: [],
    dawnMessage: "",
    executionMessage: null,
    lastSlayerShot: null,
    pendingScarletWoman: false,
    publicLog: [],
    journals: {},
    rngSeed: seed,
    startedAt: null,
  };
}

export function adjustedDistribution(playerCount: number, hasBaron: boolean, skipOutsiders = false) {
  const base = DISTRIBUTION[playerCount];
  if (!base) {
    throw new Error("Trouble Brewing supports 5 to 15 players");
  }
  if (skipOutsiders) {
    return {
      townsfolk: base.townsfolk + base.outsiders,
      outsiders: 0,
      minions: base.minions,
      demons: base.demons,
    };
  }
  let townsfolk = base.townsfolk;
  let outsiders = base.outsiders;
  if (hasBaron) {
    townsfolk -= 2;
    outsiders += 2;
  }
  if (townsfolk < 0) {
    throw new Error("Baron setup produced a negative Townsfolk count");
  }
  return {
    townsfolk,
    outsiders,
    minions: base.minions,
    demons: base.demons,
  };
}

export function dealRoles(
  state: GameState,
  seats: LobbySeat[],
): { roles: RoleId[]; drunkBelief: RoleId | null; redHerringIndex: number | null; bluffs: RoleId[] } {
  const count = seats.length;
  if (count < 5 || count > 15) {
    throw new Error("Need 5 to 15 players");
  }
  const skipOutsiders = Boolean(state.settings.skipOutsiders);
  const minionCount = DISTRIBUTION[count]!.minions;
  const teensy = Boolean(state.settings.teensyville) || count <= 6;
  const minionPool = MINION_IDS.filter(
    (id) => !(skipOutsiders && id === "baron") && !(teensy && id === "scarletwoman"),
  );
  const minions = shuffle(state, minionPool).slice(0, minionCount);
  const hasBaron = minions.includes("baron");
  const dist = adjustedDistribution(count, hasBaron, skipOutsiders);
  const townsfolkPool = skipOutsiders
    ? TOWNSFOLK_IDS.filter((id) => id !== "librarian")
    : TOWNSFOLK_IDS;
  const townsfolk = shuffle(state, townsfolkPool).slice(0, dist.townsfolk);
  const outsiders = skipOutsiders ? [] : shuffle(state, OUTSIDER_IDS).slice(0, dist.outsiders);
  const bag = shuffle(state, [...townsfolk, ...outsiders, ...minions, "imp" as RoleId]);
  if (bag.length !== count) {
    throw new Error("Role bag size mismatch");
  }

  const inPlay = new Set(bag);
  const notInPlayTownsfolk = townsfolkPool.filter((id) => !inPlay.has(id));
  const drunkBelief = bag.includes("drunk")
    ? pickOne(state, notInPlayTownsfolk.length > 0 ? notInPlayTownsfolk : TOWNSFOLK_IDS)
    : null;

  const goodIndices = bag
    .map((role, index) => ({ role, index }))
    .filter(({ role }) => ROLES[role].alignment === "good")
    .map(({ index }) => index);
  const redHerringIndex =
    bag.includes("fortuneteller") && goodIndices.length > 0 ? pickOne(state, goodIndices) : null;

  const preferredBluffPool = skipOutsiders
    ? townsfolkPool.filter((id) => !inPlay.has(id))
    : GOOD_ROLE_IDS.filter((id) => !inPlay.has(id) && id !== drunkBelief);
  const fallbackBluffPool = GOOD_ROLE_IDS.filter(
    (id) => !inPlay.has(id) && id !== drunkBelief && !preferredBluffPool.includes(id),
  );
  const bluffs = [
    ...shuffle(state, preferredBluffPool),
    ...shuffle(state, fallbackBluffPool),
  ].slice(0, 3);

  return { roles: bag, drunkBelief, redHerringIndex, bluffs };
}

export function applyDeal(state: GameState, seats: LobbySeat[]): void {
  const dealt = dealRoles(state, seats);
  state.players = seats.map((seat, index) => {
    const role = dealt.roles[index]!;
    const believedRole = role === "drunk" && dealt.drunkBelief ? dealt.drunkBelief : role;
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
          role === "drunk"
            ? `You are the ${ROLES[believedRole].name}. ${ROLES[believedRole].ability}`
            : `You are the ${ROLES[role].name}. ${ROLES[role].ability}`,
        private: true,
      },
    ];
    return player;
  });
  state.redHerringId =
    dealt.redHerringIndex === null ? null : state.players[dealt.redHerringIndex]!.id;
  state.demonBluffs = dealt.bluffs;
}
