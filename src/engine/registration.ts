import { chance, pickOne } from "./rng";
import { ROLES } from "./roles";
import { getScript } from "./scripts";
import type { GameState, Player, RoleId, RoleType } from "./types";

export type InfoContext =
  | "washerwoman"
  | "librarian"
  | "investigator"
  | "chef"
  | "empath"
  | "fortuneteller"
  | "undertaker"
  | "ravenkeeper"
  | "slayer";

export function registersAsType(
  state: GameState,
  player: Player,
  wanted: RoleType,
  context: InfoContext,
): boolean {
  const actual = ROLES[player.role].type;
  if (player.role === "spy") {
    if (wanted === "minion" || wanted === "demon") {
      return chance(state, 0.25);
    }
    if (wanted === "townsfolk" || wanted === "outsider") {
      return chance(state, 0.75);
    }
  }
  if (player.role === "recluse") {
    if (wanted === "outsider") return chance(state, 0.45);
    if (wanted === "townsfolk") return chance(state, 0.2);
    if (wanted === "minion" && (context === "investigator" || context === "undertaker" || context === "ravenkeeper")) {
      return chance(state, 0.55);
    }
    if (wanted === "demon" && (context === "fortuneteller" || context === "slayer" || context === "undertaker" || context === "ravenkeeper")) {
      return chance(state, 0.45);
    }
    if (wanted === "minion" || wanted === "demon") return chance(state, 0.4);
  }
  return actual === wanted;
}

export function registersAsRole(
  state: GameState,
  player: Player,
  context: InfoContext,
): RoleId {
  const script = getScript(state.settings.scriptId);
  if (player.role === "spy" && chance(state, 0.7)) {
    const goodCovers = [...script.townsfolk, ...script.outsiders.filter((id) => id !== "drunk")];
    return pickOne(state, goodCovers);
  }
  if (player.role === "recluse" && chance(state, 0.5)) {
    if (context === "slayer" || context === "fortuneteller") return pickOne(state, script.demons);
    return pickOne(state, [...script.minions, ...script.demons]);
  }
  return player.role;
}

export function registersAsEvil(state: GameState, player: Player, context: InfoContext): boolean {
  if (player.role === "spy") return chance(state, 0.3);
  if (player.role === "recluse") return chance(state, context === "chef" || context === "empath" ? 0.55 : 0.45);
  return (player.alignmentOverride ?? ROLES[player.role].alignment) === "evil";
}

export function registersAsDemon(state: GameState, player: Player, context: InfoContext): boolean {
  if (ROLES[player.role].type === "demon") return true;
  if (state.redHerringId === player.id && context === "fortuneteller") return true;
  if (player.role === "recluse") return chance(state, 0.4);
  if (player.role === "spy") return false;
  return false;
}

export function shownCharacter(state: GameState, player: Player, context: InfoContext): RoleId {
  return registersAsRole(state, player, context);
}
