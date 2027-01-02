export type ScriptId = "tb" | "bmr" | "snv";

export type DeckAssortmentId = "classic" | "information" | "paranoia" | "highstakes";

export type RoleId =
  // Trouble Brewing (22)
  | "washerwoman"
  | "librarian"
  | "investigator"
  | "chef"
  | "empath"
  | "fortuneteller"
  | "undertaker"
  | "monk"
  | "ravenkeeper"
  | "virgin"
  | "slayer"
  | "soldier"
  | "mayor"
  | "butler"
  | "drunk"
  | "recluse"
  | "saint"
  | "poisoner"
  | "spy"
  | "scarletwoman"
  | "baron"
  | "imp"
  // Bad Moon Rising (25)
  | "grandmother"
  | "sailor"
  | "chambermaid"
  | "exorcist"
  | "innkeeper"
  | "gambler"
  | "gossip"
  | "courtier"
  | "professor"
  | "minstrel"
  | "tealady"
  | "pacifist"
  | "fool"
  | "goon"
  | "lunatic"
  | "tinker"
  | "moonchild"
  | "godfather"
  | "devilsadvocate"
  | "assassin"
  | "mastermind"
  | "zombuul"
  | "pukka"
  | "shabaloth"
  | "po"
  // Sects & Violets (25)
  | "clockmaker"
  | "dreamer"
  | "snakecharmer"
  | "mathematician"
  | "flowergirl"
  | "towncrier"
  | "oracle"
  | "savant"
  | "seamstress"
  | "philosopher"
  | "artist"
  | "juggler"
  | "sage"
  | "mutant"
  | "sweetheart"
  | "barber"
  | "klutz"
  | "eviltwin"
  | "witch"
  | "cerenovus"
  | "pithag"
  | "fanggu"
  | "vigormortis"
  | "nodashii"
  | "vortox"
  // Travellers
  | "scapegoat"
  | "gunslinger"
  | "bureaucrat"
  | "thief"
  | "butcher";

export type RoleType = "townsfolk" | "outsider" | "minion" | "demon" | "traveller";
export type Alignment = "good" | "evil";

export type Phase =
  | "lobby"
  | "night"
  | "dawn"
  | "discussion"
  | "nominations"
  | "voting"
  | "execution"
  | "gameover";

export type Winner = "good" | "evil";

export type NightStepId =
  // Shared
  | "minionInfo"
  | "demonInfo"
  // Trouble Brewing
  | "poisoner"
  | "monk"
  | "spy"
  | "washerwoman"
  | "librarian"
  | "investigator"
  | "chef"
  | "empath"
  | "fortuneTeller"
  | "butler"
  | "scarletWoman"
  | "imp"
  | "starPass"
  | "ravenkeeper"
  | "undertaker"
  // Bad Moon Rising
  | "grandmother"
  | "sailor"
  | "courtier"
  | "godfather"
  | "devilsAdvocate"
  | "lunatic"
  | "exorcist"
  | "innkeeper"
  | "gambler"
  | "assassin"
  | "professor"
  | "chambermaid"
  | "zombuul"
  | "pukka"
  | "shabaloth"
  | "po"
  // Sects & Violets
  | "clockmaker"
  | "dreamer"
  | "snakeCharmer"
  | "mathematician"
  | "flowergirl"
  | "townCrier"
  | "oracle"
  | "savant"
  | "seamstress"
  | "philosopher"
  | "artist"
  | "sage"
  | "evilTwin"
  | "witch"
  | "cerenovus"
  | "pitHag"
  | "fangGu"
  | "vigormortis"
  | "noDashii"
  | "vortox"
  | "bureaucrat"
  | "thief";

export type PromptKind =
  | "sleep"
  | "ready"
  | "choose"
  | "info"
  | "evilInfo"
  | "grimoire";

export interface RoleDef {
  id: RoleId;
  name: string;
  type: RoleType;
  alignment: Alignment;
  ability: string;
}

export interface Player {
  id: string;
  name: string;
  seat: number;
  isBot: boolean;
  connected: boolean;
  alive: boolean;
  ghostVoteAvailable: boolean;
  role: RoleId;
  believedRole: RoleId;
  poisoned: boolean;
  protected: boolean;
  drunk?: boolean;
  foolUsed?: boolean;
  onceUsed?: boolean;
  zombuulFakeDead?: boolean;
  alignmentOverride?: Alignment;
  keptAbility?: boolean;
  isTraveller?: boolean;
  exiled?: boolean;
  joinedLate?: boolean;
  masterId: string | null;
  slayerUsed: boolean;
  virginAbilityUsed: boolean;
  nominatedToday: boolean;
  beenNominatedToday: boolean;
  hasVotedThisNomination: boolean;
  currentVote: boolean | null;
}

export interface RoomSettings {
  scriptId?: ScriptId;
  nightSeconds?: number;
  discussionSeconds: number;
  voteSeconds: number;
  nominationSeconds: number;
  teensyville: boolean;
  skipOutsiders?: boolean;
  nightAutoAdvance?: boolean;
  allowTravellers?: boolean;
}

export interface JournalEntry {
  id: string;
  night: number;
  day: number;
  phase?: Phase;
  text: string;
  private: boolean;
}

export type PublicLogKind =
  | "phase"
  | "death"
  | "slayer"
  | "nomination"
  | "vote"
  | "execution"
  | "exile"
  | "win"
  | "chat";

export interface PublicLogEntry {
  id: string;
  night: number;
  day: number;
  phase?: Phase;
  text: string;
  kind?: PublicLogKind;
}

export interface SlayerShotEvent {
  id: string;
  shooterId: string;
  shooterName: string;
  targetId: string;
  targetName: string;
  hit: boolean;
  day: number;
  at: number;
}

export type AnnouncementKind =
  | "slayer-hit"
  | "slayer-miss"
  | "virgin"
  | "witch"
  | "execution"
  | "exile"
  | "survived";

export interface PublicAnnouncement {
  id: string;
  kind: AnnouncementKind;
  title: string;
  detail: string;
  role?: RoleId;
  at: number;
}

export interface NightPrompt {
  kind: PromptKind;
  title: string;
  body: string;
  chooseCount?: 1 | 2 | 3;
  allowSelf?: boolean;
  allowDead?: boolean;
  allowSkip?: boolean;
  forbiddenIds?: string[];
  infoLines?: string[];
  evilInfo?: {
    demonName?: string;
    minionNames?: string[];
    bluffs?: string[];
  };
  grimoire?: GrimoireSeat[];
}

export interface GrimoireSeat {
  playerId: string;
  name: string;
  seat: number;
  alive: boolean;
  role: RoleId;
  roleName: string;
  believedRole: RoleId;
  believedRoleName: string;
  alignment: Alignment;
  poisoned: boolean;
  isDrunk: boolean;
  isRedHerring: boolean;
}

export interface VoteTurn {
  playerId: string;
  startsAt: number;
  endsAt: number;
  skipped: boolean;
  extended?: boolean;
  from: number;
}

export interface NominationState {
  // Already-running nominations from before a deploy may lack a clock.
  turns?: VoteTurn[];
  nominatorId: string;
  nomineeId: string;
  votes: Record<string, boolean>;
  endsAt: number;
}

export interface ExileState {
  callerId: string;
  travellerId: string;
  votes: Record<string, boolean>;
  endsAt: number;
}

export interface DayVoteRecord {
  nominatorId: string;
  nomineeId: string;
  yesIds: string[];
  noIds: string[];
  tally: number;
  threshold: number;
  onBlock: boolean;
  tied: boolean;
}

export interface NightActionState {
  poisonTargetId: string | null;
  monkTargetId: string | null;
  impTargetId: string | null;
  butlerMasterId: string | null;
  fortuneTellerPicks: string[];
  ravenkeeperTargetId: string | null;
  starPassTargetId: string | null;
  deathsTonight: string[];
  executedTodayId: string | null;
  executedTodayRole: RoleId | null;
  // Multi-script per-night transient fields
  exorcistTargetId?: string | null;
  demonExorcised?: boolean;
  daProtectedId?: string | null;
  witchCursedId?: string | null;
  lunaticTargetId?: string | null;
  wokeTonightIds?: string[];
  chambermaidPicks?: string[];
  dreamerTargetId?: string | null;
  seamstressPicks?: string[];
  demonKilledIds?: string[];
  diedTodayIds?: string[];
}

export interface GameState {
  phase: Phase;
  nightNumber: number;
  dayNumber: number;
  players: Player[];
  settings: RoomSettings;
  winner: Winner | null;
  winReason: string | null;
  redHerringId: string | null;
  demonBluffs: RoleId[];
  nightQueue: NightStepId[];
  nightWaves?: NightStepId[][];
  nightWaveSteps?: Record<string, NightStepId>;
  nightIndex: number;
  nightActions: NightActionState;
  nightReadyIds: string[];
  nightRound?: number;
  nightStepEndsAt?: number | null;
  nightDrafts?: Record<string, string[]>;
  dayPrePicks?: Record<string, string[]>;
  nightPrompts: Record<string, NightPrompt>;
  spySnapshot?: { night: number; seats: GrimoireSeat[] } | null;
  discussionEndsAt: number | null;
  discussionPaused: boolean;
  discussionRemainingMs: number | null;
  nominationEndsAt: number | null;
  nominationRemainingMs?: number | null;
  daySkipIds?: string[];
  newGameVoteIds?: string[];
  currentNomination: NominationState | null;
  currentExile: ExileState | null;
  nominationsToday: DayVoteRecord[];
  bureaucratTargetId: string | null;
  thiefTargetId: string | null;
  firstVoteTallied: boolean;
  gunslingerUsedToday: boolean;
  executionsToday: number;
  butcherExtraOpen: boolean;
  onBlockId: string | null;
  onBlockVotes: number;
  dawnDeaths: string[];
  dawnMessage: string;
  executionMessage: string | null;
  lastSlayerShot?: SlayerShotEvent | null;
  lastAnnouncement?: PublicAnnouncement | null;
  pendingScarletWoman: boolean;
  // Multi-script persistent state
  grandchildId?: string | null;
  evilTwinGoodId?: string | null;
  fangGuJumped?: boolean;
  poCharged?: boolean;
  pukkaTargetId?: string | null;
  mastermindDay?: boolean;
  demonVotedToday?: boolean;
  minionNominatedToday?: boolean;
  anomalyCount?: number;
  lastDaTargetId?: string | null;
  lastExorcistTargetId?: string | null;
  courtierDrunkId?: string | null;
  courtierDrunkNights?: number;
  minstrelDrunkDay?: boolean;
  sweetheartDrunkId?: string | null;
  vigormortisPoisonIds?: string[];
  lastShabalothVictims?: string[];
  playerRatings?: Record<string, number> | null;
  storyteller?: {
    frameTargetId: string | null;
    spyPersonaRoleId: RoleId | null;
    goodAvgElo?: number;
    evilAvgElo?: number;
    eloDelta?: number;
    assortmentId?: DeckAssortmentId;
    assortmentLabel?: string;
  } | null;
  publicLog: PublicLogEntry[];
  journals: Record<string, JournalEntry[]>;
  rngSeed: number;
  startedAt: number | null;
}

export type ClientAction =
  | { type: "startGame" }
  | { type: "nightChoose"; targetIds: string[] }
  | { type: "nightPrePick"; targetIds: string[] }
  | { type: "nightConfirm" }
  | { type: "nightReady" }
  | { type: "slayerShot"; targetId: string }
  | { type: "nominate"; targetId: string }
  | { type: "vote"; yes: boolean; nomineeId?: string }
  | { type: "skipVoteTurn"; nomineeId: string }
  | { type: "extendVoteTurn"; nomineeId: string }
  | { type: "callExile"; targetId: string }
  | { type: "exileVote"; yes: boolean }
  | { type: "gunslingerShot"; targetId: string }
  | { type: "skipPhase" }
  | { type: "sendChat"; text: string }
  | { type: "setTyping"; typing: boolean }
  | { type: "voteNewGame" }
  | { type: "pauseDiscussion" }
  | { type: "resumeDiscussion" }
  | { type: "addDiscussionMinute" }
  | { type: "openNominations" }
  | { type: "endDay" }
  | { type: "skipNightWait" }
  | { type: "rollbackNight" }
  | { type: "advancePhase" }
  | { type: "playAgain" }
  | { type: "restartGame" }
  | { type: "renamePlayer"; playerId: string; name: string };

export interface PublicSeat {
  id: string;
  name: string;
  seat: number;
  alive: boolean;
  connected: boolean;
  isBot: boolean;
  ghostVoteAvailable: boolean;
  nominatedToday: boolean;
  beenNominatedToday: boolean;
  isOnBlock: boolean;
  currentVote: boolean | null;
  ready: boolean;
  revealedRole: RoleId | null;
  revealedRoleName: string | null;
  revealedAlignment: Alignment | null;
  isTraveller: boolean;
  exiled: boolean;
}

export interface PublicView {
  phase: Phase;
  typingNames?: string[];
  startedAt: number | null;
  nightNumber: number;
  nightRound: number | null;
  dayNumber: number;
  seats: PublicSeat[];
  livingCount: number;
  voteThreshold: number;
  skipCount: number;
  skipThreshold: number;
  newGameVoteCount: number;
  newGameVoteThreshold: number;
  winner: Winner | null;
  winReason: string | null;
  dawnDeaths: { id: string; name: string }[];
  dawnMessage: string;
  executionMessage: string | null;
  lastSlayerShot: SlayerShotEvent | null;
  lastAnnouncement: PublicAnnouncement | null;
  currentNomination: {
    turns?: VoteTurn[];
    nominatorId: string;
    nominatorName: string;
    nomineeId: string;
    nomineeName: string;
    yesCount: number;
    noCount: number;
    pendingCount: number;
    endsAt: number;
    votes: { playerId: string; name: string; yes: boolean | null }[];
  } | null;
  currentExile: {
    callerId: string;
    callerName: string;
    travellerId: string;
    travellerName: string;
    yesCount: number;
    noCount: number;
    pendingCount: number;
    threshold: number;
    endsAt: number;
    votes: { playerId: string; name: string; yes: boolean | null }[];
  } | null;
  exileThreshold: number;
  nominationsToday: {
    nominatorName: string;
    nomineeName: string;
    tally: number;
    threshold: number;
    onBlock: boolean;
    tied: boolean;
  }[];
  onBlock: { id: string; name: string; votes: number } | null;
  timer: {
    kind: "night" | "discussion" | "nominations" | "voting" | "exile" | "none";
    endsAt: number | null;
    paused: boolean;
    remainingMs: number | null;
  };
  publicLog: PublicLogEntry[];
  settings: RoomSettings;
  canOpenNominations: boolean;
  canEndDay: boolean;
}

export interface PlayerPrivateView {
  playerId: string;
  name: string;
  alive: boolean;
  ghostVoteAvailable: boolean;
  believedRole: RoleId;
  believedRoleName: string;
  believedAbility: string;
  believedType: RoleType;
  alignmentHint: Alignment;
  actualRole: RoleId | null;
  actualRoleName: string | null;
  isDrunk: boolean;
  poisoned: boolean;
  masterId: string | null;
  masterName: string | null;
  grandchildName?: string | null;
  twinName?: string | null;
  slayerAvailable: boolean;
  canNominate: boolean;
  canVote: boolean;
  canVoteYes: boolean;
  hasVoted: boolean;
  myVote: boolean | null;
  canSkipPhase: boolean;
  hasSkippedPhase: boolean;
  canVoteNewGame: boolean;
  hasVotedNewGame: boolean;
  canUseSlayer: boolean;
  isTraveller: boolean;
  canCallExile: boolean;
  canExileVote: boolean;
  canExileVoteYes: boolean;
  hasExileVoted: boolean;
  myExileVote: boolean | null;
  canUseGunslinger: boolean;
  gunslingerTargets: { id: string; name: string }[];
  nightPrompt: NightPrompt | null;
  nightDraft: string[] | null;
  dayPrePickPrompt: NightPrompt | null;
  spyGrimoire: { night: number; seats: GrimoireSeat[] } | null;
  journal: JournalEntry[];
  teammates: { id: string; name: string; roleName?: string; roleType: "demon" | "minion" }[];
  bluffs: string[];
}

export interface HostView extends PublicView {
  roomCode: string;
  hostControls: true;
  grimoire: GrimoireSeat[] | null;
}

export interface PlayerView extends PublicView {
  you: PlayerPrivateView;
}

export interface SpectatorView extends PublicView {
  spectator: true;
  spectatorId: string;
  spectatorName: string;
  journal: JournalEntry[];
}

export interface PlayerStanding {
  playerId: string;
  name: string;
  rating: number;
  wins: number;
  losses: number;
  games: number;
  lastDelta: number;
}
