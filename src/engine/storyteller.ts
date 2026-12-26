import { pickAssortedRoles } from "./assortments";
import { eloHandicapFromDelta } from "./elo";
import { livingCount, livingPlayers, playerById, seatedPlayers } from "./helpers";
import { chance, pickOne, pickWeighted, shuffle } from "./rng";
import { ROLES } from "./roles";
import { getScript } from "./scripts";
import type { DeckAssortmentId, GameState, Player, RoleId } from "./types";

export const IMPAIRED_TRUE_INFO_CHANCE = 0.22;

export interface StorytellerState {
  frameTargetId: string | null;
  spyPersonaRoleId: RoleId | null;
  goodAvgElo?: number;
  evilAvgElo?: number;
  eloDelta?: number;
  assortmentId?: DeckAssortmentId;
  assortmentLabel?: string;
}

const DAY1_INFO = new Set<RoleId>([
  "washerwoman",
  "librarian",
  "investigator",
  "chef",
  "grandmother",
  "clockmaker",
]);

const ONGOING_INFO = new Set<RoleId>([
  "empath",
  "fortuneteller",
  "undertaker",
  "ravenkeeper",
  "chambermaid",
  "dreamer",
  "mathematician",
  "flowergirl",
  "towncrier",
  "oracle",
  "savant",
  "seamstress",
  "sage",
]);

const ACTIVE_ABILITY = new Set<RoleId>([
  "monk",
  "virgin",
  "slayer",
  "sailor",
  "exorcist",
  "innkeeper",
  "gambler",
  "gossip",
  "courtier",
  "professor",
  "minstrel",
  "snakecharmer",
  "philosopher",
  "artist",
  "juggler",
  "seamstress",
]);

const PROTECTIVE = new Set<RoleId>([
  "monk",
  "soldier",
  "mayor",
  "sailor",
  "innkeeper",
  "tealady",
  "pacifist",
  "fool",
]);

const PASSIVE = new Set<RoleId>(["soldier", "mayor", "fool", "tealady", "pacifist"]);

const SELF_CONFIRMING = new Set<RoleId>(["virgin", "slayer", "soldier", "mayor", "fool"]);

const AWKWARD_BLUFF = new Set<RoleId>([
  "drunk",
  "lunatic",
  "saint",
  "recluse",
  "klutz",
  "moonchild",
  "mutant",
  "goon",
  "tinker",
]);

const LOW_IMPACT = new Set<RoleId>([
  "butler",
  "drunk",
  "saint",
  "tinker",
  "moonchild",
  "mutant",
  "barber",
  "sweetheart",
  "soldier",
  "fool",
  "pacifist",
  "tealady",
]);

export function isDay1Info(role: RoleId): boolean {
  return DAY1_INFO.has(role);
}

export function isOngoingInfo(role: RoleId): boolean {
  return ONGOING_INFO.has(role);
}

export function isInfoRole(role: RoleId): boolean {
  return isDay1Info(role) || isOngoingInfo(role);
}

export function isActiveAbility(role: RoleId): boolean {
  return ACTIVE_ABILITY.has(role);
}

export function isProtectiveRole(role: RoleId): boolean {
  return PROTECTIVE.has(role);
}

export function isPassiveRole(role: RoleId): boolean {
  return PASSIVE.has(role);
}

export function isAwkwardBluff(role: RoleId): boolean {
  return AWKWARD_BLUFF.has(role);
}

export function townsfolkBagIsBalanced(bag: RoleId[]): boolean {
  if (bag.length === 0) return true;
  const hasDay1 = bag.some(isDay1Info);
  const hasOngoingOrActive = bag.some((role) => isOngoingInfo(role) || isActiveAbility(role));
  const allInfo = bag.every(isInfoRole);
  const allPassive = bag.every(isPassiveRole);
  if (bag.length >= 1 && !hasDay1) return false;
  if (bag.length >= 2 && !hasOngoingOrActive) return false;
  if (bag.length >= 4 && allInfo) return false;
  if (bag.length >= 3 && allPassive) return false;
  return true;
}

export function selectTownsfolkBag(
  state: GameState,
  pool: RoleId[],
  count: number,
  options?: { preferred?: readonly RoleId[]; balanced?: boolean },
): RoleId[] {
  if (count <= 0) return [];
  if (count >= pool.length) return shuffle(state, pool);

  const preferred = options?.preferred ?? [];
  const balanced = options?.balanced ?? preferred.length === 0;
  const picked =
    preferred.length > 0
      ? pickAssortedRoles(state, pool, count, preferred)
      : seedBalancedTownsfolk(state, pool, count);

  if (balanced) {
    if (!picked.some(isDay1Info) && pool.some(isDay1Info)) {
      seedMissingTownsfolk(state, picked, pool, isDay1Info);
    }
    if (
      picked.length >= 2 &&
      !picked.some((role) => isOngoingInfo(role) || isActiveAbility(role)) &&
      pool.some((role) => isOngoingInfo(role) || isActiveAbility(role))
    ) {
      seedMissingTownsfolk(state, picked, pool, (role) => isOngoingInfo(role) || isActiveAbility(role));
    }
    repairTownsfolkExtremes(state, picked, pool, true);
  } else {
    repairTownsfolkExtremes(state, picked, pool, false);
  }
  return shuffle(state, picked);
}

function seedBalancedTownsfolk(state: GameState, pool: RoleId[], count: number): RoleId[] {
  const shuffled = shuffle(state, pool);
  const picked: RoleId[] = [];
  const take = (predicate: (role: RoleId) => boolean) => {
    const options = shuffled.filter((role) => predicate(role) && !picked.includes(role));
    if (options.length === 0 || picked.length >= count) return;
    picked.push(pickOne(state, options));
  };

  if (pool.some(isDay1Info)) take(isDay1Info);
  if (count >= 2 && pool.some((role) => isOngoingInfo(role) || isActiveAbility(role))) {
    take((role) => isOngoingInfo(role) || isActiveAbility(role));
  }

  for (const role of shuffled) {
    if (picked.length >= count) break;
    if (!picked.includes(role)) picked.push(role);
  }
  return picked;
}

function seedMissingTownsfolk(
  state: GameState,
  picked: RoleId[],
  pool: RoleId[],
  predicate: (role: RoleId) => boolean,
): void {
  const replacement = pool.filter((role) => predicate(role) && !picked.includes(role));
  if (replacement.length === 0 || picked.length === 0) return;
  const swapIndex = picked.findIndex((role) => !predicate(role));
  picked[swapIndex >= 0 ? swapIndex : 0] = pickOne(state, replacement);
}

function repairTownsfolkExtremes(
  state: GameState,
  picked: RoleId[],
  pool: RoleId[],
  balanced: boolean,
): void {
  const unused = () => pool.filter((role) => !picked.includes(role));

  if (balanced && picked.length >= 4 && picked.every(isInfoRole)) {
    const replacement = unused().filter((role) => !isInfoRole(role));
    const infoIndex = picked.findIndex((role) => isInfoRole(role) && !isDay1Info(role));
    const swapIndex = infoIndex >= 0 ? infoIndex : picked.findIndex(isInfoRole);
    if (replacement.length > 0 && swapIndex >= 0) {
      picked[swapIndex] = pickOne(state, replacement);
    }
  }

  if (picked.length >= 3 && picked.every(isPassiveRole)) {
    const replacement = unused().filter((role) => isInfoRole(role) || isActiveAbility(role));
    if (replacement.length > 0) {
      picked[0] = pickOne(state, replacement);
    }
  }

  if (balanced && !picked.some(isDay1Info) && pool.some(isDay1Info)) {
    const replacement = unused().filter(isDay1Info);
    const swapIndex = picked.findIndex((role) => !isOngoingInfo(role) && !isActiveAbility(role));
    if (replacement.length > 0) {
      picked[swapIndex >= 0 ? swapIndex : 0] = pickOne(state, replacement);
    }
  }
}

export function pickDrunkBelief(
  state: GameState,
  candidates: RoleId[],
  fallback: RoleId[],
  eloHandicap = 0,
): RoleId {
  const pool = candidates.length > 0 ? candidates : fallback;
  const interesting = pool.filter((role) => isInfoRole(role) && !SELF_CONFIRMING.has(role));
  const playable = pool.filter((role) => !SELF_CONFIRMING.has(role));
  if (eloHandicap > 0.04) {
    const strong = interesting.filter((role) => isOngoingInfo(role) || isDay1Info(role));
    if (strong.length > 0) return pickOne(state, strong);
  }
  if (eloHandicap < -0.04) {
    const milder = interesting.filter((role) => isDay1Info(role) && role !== "fortuneteller");
    if (milder.length > 0 && chance(state, 0.65)) return pickOne(state, milder);
  }
  if (interesting.length > 0) return pickOne(state, interesting);
  if (playable.length > 0) return pickOne(state, playable);
  return pickOne(state, pool);
}

export function pickRedHerringIndex(state: GameState, bag: RoleId[], eloHandicap = 0): number | null {
  if (!bag.includes("fortuneteller")) return null;
  const goods = bag
    .map((role, index) => ({ role, index }))
    .filter(({ role }) => ROLES[role].alignment === "good");
  if (goods.length === 0) return null;

  const preferred = goods.filter(
    ({ role }) =>
      ROLES[role].type === "townsfolk" &&
      role !== "virgin" &&
      role !== "slayer" &&
      role !== "recluse" &&
      role !== "saint",
  );
  const townsfolk = goods.filter(({ role }) => ROLES[role].type === "townsfolk");
  let pool = preferred.length > 0 ? preferred : townsfolk.length > 0 ? townsfolk : goods;
  if (eloHandicap > 0.04) {
    const info = pool.filter(({ role }) => isInfoRole(role) && role !== "fortuneteller");
    if (info.length > 0) pool = info;
  } else if (eloHandicap < -0.04) {
    const quiet = pool.filter(({ role }) => !isInfoRole(role));
    if (quiet.length > 0) pool = quiet;
  }
  return pickOne(state, pool).index;
}

export function pickDemonBluffs(
  state: GameState,
  preferredPool: RoleId[],
  fallbackPool: RoleId[],
  eloHandicap = 0,
): RoleId[] {
  const pool = [...preferredPool, ...fallbackPool.filter((role) => !preferredPool.includes(role))];
  if (pool.length <= 3) return shuffle(state, pool);

  const candidates: RoleId[][] = [];
  for (let i = 0; i < 16; i += 1) {
    candidates.push(shuffle(state, pool).slice(0, 3));
  }
  const scored = candidates.map((bluffs) => ({ bluffs, score: bluffMixScore(bluffs, eloHandicap) }));
  const best = Math.max(...scored.map((entry) => entry.score));
  const top = scored.filter((entry) => entry.score === best).map((entry) => entry.bluffs);
  return pickOne(state, top);
}

function bluffMixScore(bluffs: RoleId[], eloHandicap = 0): number {
  let score = 0;
  if (bluffs.some(isInfoRole)) score += 4;
  if (bluffs.some((role) => isActiveAbility(role) || isProtectiveRole(role) || isPassiveRole(role))) {
    score += 4;
  }
  score -= bluffs.filter(isAwkwardBluff).length * 3;
  if (bluffs.every(isAwkwardBluff)) score -= 6;
  if (bluffs.every(isInfoRole)) score -= 2;
  if (bluffs.every((role) => ROLES[role].type === "outsider")) score -= 3;
  if (eloHandicap > 0.04) {
    score += bluffs.filter((role) => isInfoRole(role) || isActiveAbility(role)).length;
  } else if (eloHandicap < -0.04) {
    score += bluffs.filter(isAwkwardBluff).length;
    score -= bluffs.filter(isInfoRole).length * 0.5;
  }
  return score;
}

export function ensureStorytellerState(state: GameState): StorytellerState {
  if (!state.storyteller) {
    state.storyteller = { frameTargetId: null, spyPersonaRoleId: null };
  }
  refreshStorytellerNarrative(state);
  return state.storyteller;
}

export function initStorytellerNarrative(
  state: GameState,
  setup?: {
    goodAvgElo: number;
    evilAvgElo: number;
    eloDelta: number;
    assortmentId?: DeckAssortmentId;
    assortmentLabel?: string;
  },
): void {
  state.storyteller = {
    frameTargetId: null,
    spyPersonaRoleId: null,
    goodAvgElo: setup?.goodAvgElo,
    evilAvgElo: setup?.evilAvgElo,
    eloDelta: setup?.eloDelta ?? 0,
    assortmentId: setup?.assortmentId,
    assortmentLabel: setup?.assortmentLabel,
  };
  refreshStorytellerNarrative(state);
}

export function storytellerEloHandicap(state: GameState): number {
  return eloHandicapFromDelta(state.storyteller?.eloDelta ?? 0);
}

export function refreshStorytellerNarrative(state: GameState): void {
  if (!state.storyteller) {
    state.storyteller = { frameTargetId: null, spyPersonaRoleId: null, eloDelta: 0 };
  }
  const narrative = state.storyteller;
  const framed = narrative.frameTargetId ? playerById(state, narrative.frameTargetId) : undefined;
  if (!framed || !framed.alive || playerAlignment(framed) !== "good") {
    narrative.frameTargetId = pickFrameTarget(state)?.id ?? null;
  }
  if (!narrative.spyPersonaRoleId || ROLES[narrative.spyPersonaRoleId].alignment !== "good") {
    narrative.spyPersonaRoleId = pickSpyPersona(state);
  }
}

function pickFrameTarget(state: GameState): Player | null {
  const livingGood = livingPlayers(state).filter((player) => playerAlignment(player) === "good");
  if (livingGood.length === 0) return null;
  const preferred = livingGood.filter((player) => {
    const role = player.role === "drunk" ? player.believedRole : player.role;
    return (
      ROLES[player.role].type === "townsfolk" &&
      player.role !== "virgin" &&
      player.role !== "slayer" &&
      !SELF_CONFIRMING.has(role)
    );
  });
  const townsfolk = livingGood.filter((player) => ROLES[player.role].type === "townsfolk");
  const pool = preferred.length > 0 ? preferred : townsfolk.length > 0 ? townsfolk : livingGood;
  return pickOne(state, pool);
}

function pickSpyPersona(state: GameState): RoleId | null {
  const script = getScript(state.settings.scriptId);
  const inPlay = new Set(state.players.map((player) => player.role));
  const bluffTownsfolk = state.demonBluffs.filter(
    (role) => ROLES[role].type === "townsfolk" && !isAwkwardBluff(role),
  );
  if (bluffTownsfolk.length > 0) return pickOne(state, bluffTownsfolk);
  const outOfPlay = script.townsfolk.filter((role) => !inPlay.has(role) && !isAwkwardBluff(role));
  if (outOfPlay.length > 0) return pickOne(state, outOfPlay);
  const anyGood = [...script.townsfolk, ...script.outsiders.filter((role) => role !== "drunk")];
  return anyGood.length > 0 ? pickOne(state, anyGood) : null;
}

export function playerAlignment(player: Player): "good" | "evil" {
  return player.alignmentOverride ?? ROLES[player.role].alignment;
}

export function gameBalanceScore(state: GameState): number {
  if (state.players.length === 0) return 0;
  const startGood = state.players.filter((player) => playerAlignment(player) === "good").length;
  const startEvil = state.players.length - startGood;
  const living = livingPlayers(state);
  if (living.length === 0) return 0;
  const liveGood = living.filter((player) => playerAlignment(player) === "good").length;
  const liveEvil = living.length - liveGood;
  const goodSurvival = startGood > 0 ? liveGood / startGood : 1;
  const evilSurvival = startEvil > 0 ? liveEvil / startEvil : 1;
  let score = goodSurvival - evilSurvival;

  const evilDiedEarly = state.players.some(
    (player) => !player.alive && playerAlignment(player) === "evil" && state.dayNumber <= 2,
  );
  if (evilDiedEarly) score += 0.18;

  const remaining = livingCount(state);
  if (remaining <= 5) score *= 1.15;
  if (remaining <= 3) score *= 1.1;

  score += storytellerEloHandicap(state);

  return Math.max(-1, Math.min(1, score));
}

export function spyRegistersAsGoodChance(state: GameState): number {
  return clampChance(0.72 + gameBalanceScore(state) * 0.12);
}

export function recluseRegistersAsEvilChance(state: GameState): number {
  return clampChance(0.45 + gameBalanceScore(state) * 0.12);
}

function clampChance(value: number): number {
  return Math.max(0.18, Math.min(0.88, value));
}

export function spyPersonaRole(state: GameState): RoleId {
  const narrative = ensureStorytellerState(state);
  if (narrative.spyPersonaRoleId) return narrative.spyPersonaRoleId;
  const script = getScript(state.settings.scriptId);
  return script.townsfolk[0] ?? "washerwoman";
}

export function shouldShowTrueImpairedInfo(state: GameState): boolean {
  return chance(state, IMPAIRED_TRUE_INFO_CHANCE);
}

export function frameTarget(state: GameState): Player | null {
  const narrative = ensureStorytellerState(state);
  return narrative.frameTargetId ? playerById(state, narrative.frameTargetId) ?? null : null;
}

export function mayorBounceChance(state: GameState): number {
  const score = gameBalanceScore(state);
  const living = livingCount(state);
  if (score < -0.22) return 0.28;
  if (score > 0.12 || (state.dayNumber <= 2 && living > 5)) return 0.7;
  return 0.5;
}

export function pickMayorBounceTarget(state: GameState, mayor: Player, demon: Player): Player | null {
  const pool = livingPlayers(state).filter((player) => {
    if (player.id === mayor.id || player.id === demon.id) return false;
    if (ROLES[player.role].type === "demon") return false;
    if (player.protected) return false;
    if (player.role === "soldier" && !player.poisoned && !player.drunk) return false;
    return true;
  });
  if (pool.length === 0) return null;

  const score = gameBalanceScore(state);
  return pickWeighted(state, pool, (player) => mayorBounceWeight(player, score));
}

function mayorBounceWeight(player: Player, score: number): number {
  const type = ROLES[player.role].type;
  if (type === "demon") return 0;
  if (score < -0.22) {
    if (LOW_IMPACT.has(player.role) || player.slayerUsed || player.virginAbilityUsed) return 6;
    if (isInfoRole(player.role)) return 1;
    if (type === "minion") return 2;
    return 3;
  }
  if (type === "minion") return score < -0.35 ? 2 : 0.35;
  if (isInfoRole(player.role) && playerAlignment(player) === "good") return 6;
  if (playerAlignment(player) === "good") return 3;
  return 1;
}

export function falseWasherwomanPair(
  state: GameState,
  actor: Player,
): { subject: Player; decoy: Player; shown: RoleId } {
  const others = state.players.filter((player) => player.id !== actor.id);
  const framed = livingOrAnyFrame(state, actor);
  const subject = framed ?? pickOne(state, others);
  const decoyPool = others.filter((player) => player.id !== subject.id);
  const decoy = pickOne(state, decoyPool.length > 0 ? decoyPool : others);
  const shown = pickTownsfolkBluff(state, actor);
  return { subject, decoy, shown };
}

export function falseLibrarianResult(
  state: GameState,
  actor: Player,
): { kind: "zero" } | { kind: "pair"; subject: Player; decoy: Player; shown: RoleId } {
  const script = getScript(state.settings.scriptId);
  const others = state.players.filter((player) => player.id !== actor.id);
  const outsidersInPlay = state.players.some((player) => ROLES[player.role].type === "outsider" || player.role === "drunk");
  if (!outsidersInPlay && chance(state, 0.35)) return { kind: "zero" };
  const framed = livingOrAnyFrame(state, actor);
  const subject = framed ?? pickOne(state, others);
  const decoyPool = others.filter((player) => player.id !== subject.id);
  const decoy = pickOne(state, decoyPool.length > 0 ? decoyPool : others);
  const outsiderPool = script.outsiders.filter((role) => role !== "drunk");
  const shown = outsiderPool.length > 0 ? pickOne(state, outsiderPool) : "butler";
  return { kind: "pair", subject, decoy, shown };
}

export function falseInvestigatorPair(
  state: GameState,
  actor: Player,
): { subject: Player; decoy: Player; shown: RoleId } {
  const script = getScript(state.settings.scriptId);
  const others = state.players.filter((player) => player.id !== actor.id);
  const framed = livingOrAnyFrame(state, actor);
  const subject = framed ?? pickOne(state, others);
  const decoyPool = others.filter((player) => player.id !== subject.id);
  const decoy = pickOne(state, decoyPool.length > 0 ? decoyPool : others);
  const shown = script.minions.length > 0 ? pickOne(state, script.minions) : "poisoner";
  return { subject, decoy, shown };
}

export function falseChefPairs(state: GameState, truePairs: number): number {
  const seats = seatedPlayers(state);
  const framed = frameTarget(state);
  let pairs = truePairs;
  if (framed) {
    const index = seats.findIndex((player) => player.id === framed.id);
    if (index >= 0) {
      const left = seats[(index - 1 + seats.length) % seats.length]!;
      const right = seats[(index + 1) % seats.length]!;
      if (playerAlignment(left) === "evil" || playerAlignment(right) === "evil") {
        pairs = truePairs + 1;
      }
    }
  }
  if (pairs === truePairs) pairs = truePairs === 0 ? 1 : truePairs - 1;
  return Math.max(0, Math.min(seats.length, pairs));
}

export function falseEmpathCount(state: GameState, actor: Player, neighbours: Player[]): number {
  const framed = frameTarget(state);
  let evil = 0;
  for (const neighbour of neighbours) {
    if (framed && neighbour.id === framed.id) {
      evil += 1;
      continue;
    }
    if (playerAlignment(neighbour) === "evil") continue;
    if (chance(state, 0.35)) evil += 1;
  }
  const trueEvil = neighbours.filter((neighbour) => playerAlignment(neighbour) === "evil").length;
  if (evil === trueEvil) evil = (evil + 1) % (neighbours.length + 1);
  return Math.max(0, Math.min(neighbours.length, evil));
}

export function falseFortuneTellerYes(state: GameState, picks: Player[]): boolean {
  const framed = frameTarget(state);
  if (framed && picks.some((player) => player.id === framed.id)) return true;
  if (picks.some((player) => ROLES[player.role].type === "demon" || player.id === state.redHerringId)) {
    return false;
  }
  return false;
}

export function falseShownCharacter(state: GameState, target: Player): RoleId {
  const script = getScript(state.settings.scriptId);
  if (target.role === "spy") {
    return spyPersonaRole(state);
  }
  const framed = frameTarget(state);
  if (framed && target.id === framed.id) {
    const evilPool = [...script.minions, ...script.demons];
    return evilPool.length > 0 ? pickOne(state, evilPool) : target.role;
  }
  if (ROLES[target.role].type === "demon" || playerAlignment(target) === "evil") {
    return pickTownsfolkBluff(state, target);
  }
  const bluffs = state.demonBluffs.filter((role) => ROLES[role].alignment === "good");
  if (bluffs.length > 0) return pickOne(state, bluffs);
  return pickTownsfolkBluff(state, target);
}

export function falseClockmakerDistance(state: GameState, trueDistance: number): number {
  const seats = seatedPlayers(state);
  const max = Math.max(1, Math.floor(seats.length / 2));
  const framed = frameTarget(state);
  if (framed) {
    const demon = seats.find((player) => ROLES[player.role].type === "demon");
    if (demon) {
      const raw = Math.abs(seats.findIndex((p) => p.id === framed.id) - seats.findIndex((p) => p.id === demon.id));
      const dist = Math.min(raw, seats.length - raw);
      if (dist !== trueDistance && dist >= 1) return dist;
    }
  }
  const next = trueDistance >= max ? 1 : trueDistance + 1;
  return Math.max(1, next);
}

export function falseDreamerRoles(
  state: GameState,
  target: Player,
): { goodRole: RoleId; evilRole: RoleId } {
  const script = getScript(state.settings.scriptId);
  const goodPool = [...script.townsfolk, ...script.outsiders];
  const evilPool = [...script.minions, ...script.demons];
  if (target.role === "spy") {
    const persona = spyPersonaRole(state);
    const evilRole = evilPool.length > 0 ? pickOne(state, evilPool) : "imp";
    return { goodRole: persona, evilRole };
  }
  const framed = frameTarget(state);
  if (framed && target.id === framed.id) {
    const goodRole = pickTownsfolkBluff(state, target);
    const evilRole = evilPool.length > 0 ? pickOne(state, evilPool) : "imp";
    return { goodRole, evilRole };
  }
  if (playerAlignment(target) === "evil") {
    return {
      goodRole: pickTownsfolkBluff(state, target),
      evilRole: pickOne(
        state,
        evilPool.filter((role) => role !== target.role).length > 0
          ? evilPool.filter((role) => role !== target.role)
          : evilPool,
      ),
    };
  }
  return {
    goodRole: pickOne(
      state,
      goodPool.filter((role) => role !== target.role).length > 0
        ? goodPool.filter((role) => role !== target.role)
        : goodPool,
    ),
    evilRole: pickOne(state, evilPool),
  };
}

export function falseNumericNudge(trueValue: number, max: number): number {
  if (max <= 0) return 0;
  if (trueValue <= 0) return Math.min(max, 1);
  if (trueValue >= max) return Math.max(0, max - 1);
  return trueValue + 1;
}

export function pickTownsfolkBluff(state: GameState, exclude?: Player): RoleId {
  const script = getScript(state.settings.scriptId);
  const bluffs = state.demonBluffs.filter((role) => ROLES[role].type === "townsfolk");
  if (bluffs.length > 0) return pickOne(state, bluffs);
  const persona = state.storyteller?.spyPersonaRoleId;
  if (persona && ROLES[persona].type === "townsfolk") return persona;
  const pool = script.townsfolk.filter((role) => role !== exclude?.role);
  return pool.length > 0 ? pickOne(state, pool) : (script.townsfolk[0] ?? "washerwoman");
}

function livingOrAnyFrame(state: GameState, actor: Player): Player | null {
  const framed = frameTarget(state);
  if (framed && framed.id !== actor.id) return framed;
  const others = state.players.filter(
    (player) => player.id !== actor.id && playerAlignment(player) === "good",
  );
  return others.length > 0 ? pickOne(state, others) : null;
}
