import { ROLES, roleAlignment } from "./roles";
import type { GameState, Player, RoleId } from "./types";

export function isTraveller(player: Player): boolean {
  return Boolean(player.isTraveller) || ROLES[player.role]?.type === "traveller";
}

export function playerAlignment(player: Player): "good" | "evil" {
  return player.alignmentOverride ?? ROLES[player.role].alignment;
}

export function livingPlayers(state: GameState): Player[] {
  return state.players.filter((p) => p.alive);
}

export function livingNonTravellers(state: GameState): Player[] {
  return livingPlayers(state).filter((p) => !isTraveller(p));
}

export function livingCount(state: GameState): number {
  return livingPlayers(state).length;
}

export function livingNonTravellerCount(state: GameState): number {
  return livingNonTravellers(state).length;
}

export function voteThreshold(state: GameState): number {
  return Math.ceil(livingNonTravellerCount(state) / 2);
}

export function exileThreshold(state: GameState): number {
  return Math.max(1, Math.ceil(state.players.length / 2));
}

export function playerById(state: GameState, id: string): Player | undefined {
  return state.players.find((p) => p.id === id);
}

export function requirePlayer(state: GameState, id: string): Player {
  const player = playerById(state, id);
  if (!player) throw new Error("Unknown player");
  return player;
}

export function seatedPlayers(state: GameState): Player[] {
  return [...state.players].sort((a, b) => a.seat - b.seat);
}

export function isImpaired(player: Player): boolean {
  return Boolean(player.poisoned || player.drunk || player.role === "drunk");
}

export function isLegalNightTarget(
  prompt: { allowSelf?: boolean; allowDead?: boolean; forbiddenIds?: string[] },
  actorId: string,
  target: { id: string; alive: boolean },
): boolean {
  if ((prompt.forbiddenIds ?? []).includes(target.id)) return false;
  if (prompt.allowSelf === false && target.id === actorId) return false;
  if (!prompt.allowDead && !target.alive) return false;
  return true;
}

export function isDayPhase(phase: GameState["phase"]): boolean {
  return phase === "discussion" || phase === "nominations" || phase === "voting" || phase === "execution";
}

export function hasAbility(player: Player): boolean {
  return (player.alive || Boolean(player.keptAbility)) && !isImpaired(player);
}

export function trueAlignment(player: Player): "good" | "evil" {
  return playerAlignment(player);
}

export function actingRole(player: Player): RoleId {
  return player.role === "drunk" ? player.believedRole : player.role;
}

export function findActingPlayer(state: GameState, role: RoleId): Player | undefined {
  return state.players.find((p) => (p.alive || p.keptAbility) && actingRole(p) === role);
}

export function findTrueRole(state: GameState, role: RoleId): Player | undefined {
  return state.players.find((p) => p.role === role);
}

export function aliveNeighbours(state: GameState, player: Player): Player[] {
  const seats = seatedPlayers(state);
  const index = seats.findIndex((p) => p.id === player.id);
  if (index < 0 || seats.length === 0) return [];
  const found: Player[] = [];
  for (let step = 1; step < seats.length; step += 1) {
    const candidate = seats[(index + step) % seats.length]!;
    if (candidate.alive) {
      found.push(candidate);
      break;
    }
  }
  for (let step = 1; step < seats.length; step += 1) {
    const candidate = seats[(index - step + seats.length) % seats.length]!;
    if (candidate.alive && !found.some((p) => p.id === candidate.id)) {
      found.push(candidate);
      break;
    }
  }
  return found;
}

export function demonPlayers(state: GameState): Player[] {
  return state.players.filter((p) => p.alive && ROLES[p.role].type === "demon");
}

export function minionPlayers(state: GameState): Player[] {
  return state.players.filter((p) => ROLES[p.role].type === "minion");
}

export function livingMinions(state: GameState): Player[] {
  return state.players.filter((p) => p.alive && ROLES[p.role].type === "minion");
}

export function resetDailyFlags(state: GameState): void {
  for (const player of state.players) {
    player.nominatedToday = false;
    player.beenNominatedToday = false;
    player.hasVotedThisNomination = false;
    player.currentVote = null;
    player.protected = false;
  }
}

export function clearPoison(state: GameState): void {
  for (const player of state.players) {
    player.poisoned = false;
  }
}

export function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

export function skipThreshold(state: GameState): number {
  return Math.max(1, Math.ceil((livingCount(state) * 2) / 3));
}

export function isDaytime(phase: GameState["phase"]): boolean {
  return phase === "discussion" || phase === "nominations" || phase === "voting" || phase === "execution";
}
