import { livingCount, livingPlayers } from "./helpers";
import { ROLES } from "./roles";
import type { GameState, Winner } from "./types";
import { addPublicLog } from "./log";

export function demonDealt(state: GameState): boolean {
  return state.players.some((player) => {
    const role = player.role ? ROLES[player.role] : undefined;
    return role?.type === "demon";
  });
}

export function demonAlive(state: GameState): boolean {
  return state.players.some((player) => {
    const role = player.role ? ROLES[player.role] : undefined;
    return Boolean(player.alive && role?.type === "demon");
  });
}

export function rolesAssigned(state: GameState): boolean {
  return Boolean(state.startedAt) && state.players.length >= 5 && demonDealt(state);
}

export function checkWinCondition(
  state: GameState,
  opts?: { mayorCheck?: boolean; saintExecuted?: boolean },
): Winner | null {
  if (state.phase === "lobby" || state.phase === "gameover") {
    return state.phase === "gameover" ? state.winner : null;
  }
  if (!rolesAssigned(state)) return null;

  if (opts?.saintExecuted) {
    return finish(state, "evil", "The Saint was executed.");
  }

  if (!demonAlive(state)) {
    return finish(state, "good", "The Demon is dead.");
  }

  if (livingCount(state) <= 2) {
    return finish(state, "evil", "Only two players remain alive.");
  }

  if (opts?.mayorCheck) {
    const mayor = state.players.find((p) => p.alive && p.role === "mayor" && !p.poisoned);
    if (mayor && livingCount(state) === 3 && !state.nightActions.executedTodayId) {
      return finish(state, "good", "The Mayor's town survived with three players and no execution.");
    }
  }

  return null;
}

function finish(state: GameState, winner: Winner, reason: string): Winner {
  state.winner = winner;
  state.winReason = reason;
  state.phase = "gameover";
  state.currentNomination = null;
  addPublicLog(state, `${winner === "good" ? "Good" : "Evil"} wins. ${reason}`, "win");
  return winner;
}

export function livingEvilCount(state: GameState): number {
  return livingPlayers(state).filter((p) => ROLES[p.role].alignment === "evil").length;
}
