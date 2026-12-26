import { livingCount, livingPlayers } from "./helpers";
import { ROLES } from "./roles";
import type { GameState, Winner } from "./types";
import { addJournalAll, addPublicLog } from "./log";

export function demonDealt(state: GameState): boolean {
  return state.players.some((player) => {
    const role = player.role ? ROLES[player.role] : undefined;
    return role?.type === "demon";
  });
}

export function demonAlive(state: GameState): boolean {
  return state.players.some((player) => {
    const role = player.role ? ROLES[player.role] : undefined;
    if (role?.type !== "demon") return false;
    return Boolean(player.alive || (player.role === "zombuul" && player.zombuulFakeDead));
  });
}

export function rolesAssigned(state: GameState): boolean {
  return Boolean(state.startedAt) && state.players.length >= 5 && demonDealt(state);
}

export function checkWinCondition(
  state: GameState,
  opts?: {
    mayorCheck?: boolean;
    saintExecuted?: boolean;
    goodTwinExecuted?: boolean;
    vortoxNoExec?: boolean;
    mastermindExecutedAlignment?: "good" | "evil";
  },
): Winner | null {
  if (state.phase === "lobby" || state.phase === "gameover") {
    return state.phase === "gameover" ? state.winner : null;
  }
  if (!rolesAssigned(state)) return null;

  if (opts?.saintExecuted) {
    return finish(state, "evil", "The Saint was executed.");
  }

  if (opts?.goodTwinExecuted) {
    return finish(state, "evil", "The Good Twin was executed.");
  }

  if (opts?.mastermindExecutedAlignment) {
    return opts.mastermindExecutedAlignment === "good"
      ? finish(state, "evil", "A Good player was executed on Mastermind day.")
      : finish(state, "good", "An Evil player was executed on Mastermind day.");
  }

  if (opts?.vortoxNoExec) {
    const vortoxAlive = state.players.some((p) => p.alive && p.role === "vortox" && !p.poisoned && !p.drunk);
    if (vortoxAlive) {
      return finish(state, "evil", "No one was executed while the Vortox lives.");
    }
  }

  const evilTwinBlocksGood = (() => {
    const et = state.players.find((p) => p.alive && p.role === "eviltwin" && !p.poisoned && !p.drunk);
    const gt = state.evilTwinGoodId ? state.players.find((p) => p.id === state.evilTwinGoodId && p.alive) : null;
    return Boolean(et && gt);
  })();

  if (!demonAlive(state) && !evilTwinBlocksGood && !state.mastermindDay) {
    return finish(state, "good", "The Demon is dead.");
  }

  if (livingCount(state) <= 2) {
    return finish(state, "evil", "Only two players remain alive.");
  }

  if (opts?.mayorCheck) {
    const mayor = state.players.find((p) => p.alive && p.role === "mayor" && !p.poisoned && !p.drunk);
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
  const winText = `${winner === "good" ? "Good" : "Evil"} wins. ${reason}`;
  addPublicLog(state, winText, "win");
  addJournalAll(state, winText);
  return winner;
}

export function livingEvilCount(state: GameState): number {
  return livingPlayers(state).filter((p) => (p.alignmentOverride ?? ROLES[p.role].alignment) === "evil").length;
}
