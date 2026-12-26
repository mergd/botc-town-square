import { chance, pickOne } from "./rng";
import { ROLES } from "./roles";
import { getScript } from "./scripts";
import {
  recluseRegistersAsEvilChance,
  spyPersonaRole,
  spyRegistersAsGoodChance,
} from "./storyteller";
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
  | "slayer"
  | "dreamer";

export function registersAsType(
  state: GameState,
  player: Player,
  wanted: RoleType,
  context: InfoContext,
): boolean {
  const actual = ROLES[player.role].type;
  if (player.role === "spy") {
    const asGood = chance(state, spyRegistersAsGoodChance(state));
    if (asGood) {
      return ROLES[spyPersonaRole(state)].type === wanted;
    }
    return actual === wanted;
  }
  if (player.role === "recluse") {
    const evilChance = recluseRegistersAsEvilChance(state);
    if (wanted === "outsider") return chance(state, 1 - evilChance);
    if (wanted === "townsfolk") return chance(state, 0.2);
    if (
      wanted === "minion" &&
      (context === "investigator" || context === "undertaker" || context === "ravenkeeper" || context === "dreamer")
    ) {
      return chance(state, Math.min(0.75, evilChance + 0.1));
    }
    if (
      wanted === "demon" &&
      (context === "fortuneteller" ||
        context === "slayer" ||
        context === "undertaker" ||
        context === "ravenkeeper" ||
        context === "dreamer")
    ) {
      return chance(state, evilChance);
    }
    if (wanted === "minion" || wanted === "demon") return chance(state, evilChance);
  }
  return actual === wanted;
}

export function registersAsRole(state: GameState, player: Player, context: InfoContext): RoleId {
  const script = getScript(state.settings.scriptId);
  if (player.role === "spy" && chance(state, spyRegistersAsGoodChance(state))) {
    return spyPersonaRole(state);
  }
  if (player.role === "recluse" && chance(state, recluseRegistersAsEvilChance(state))) {
    if (context === "slayer" || context === "fortuneteller") {
      return script.demons.length > 0 ? pickOne(state, script.demons) : player.role;
    }
    const evilPool = [...script.minions, ...script.demons];
    return evilPool.length > 0 ? pickOne(state, evilPool) : player.role;
  }
  return player.role;
}

export function registersAsEvil(state: GameState, player: Player, context: InfoContext): boolean {
  if (player.role === "spy") return !chance(state, spyRegistersAsGoodChance(state));
  if (player.role === "recluse") {
    const evilChance = recluseRegistersAsEvilChance(state);
    return chance(
      state,
      context === "chef" || context === "empath" ? Math.min(0.8, evilChance + 0.08) : evilChance,
    );
  }
  return (player.alignmentOverride ?? ROLES[player.role].alignment) === "evil";
}

export function registersAsDemon(state: GameState, player: Player, context: InfoContext): boolean {
  if (ROLES[player.role].type === "demon") return true;
  if (state.redHerringId === player.id && context === "fortuneteller") return true;
  if (player.role === "recluse") return chance(state, recluseRegistersAsEvilChance(state));
  if (player.role === "spy") return false;
  return false;
}

export function shownCharacter(state: GameState, player: Player, context: InfoContext): RoleId {
  return registersAsRole(state, player, context);
}
