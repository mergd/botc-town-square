import type { Player, VoteTurn } from "./types";

const FAST_MS = 250;

/** Seat order matches TownSquare. Cross the nominee last, even if they nominated themselves. */
export function voteTurns(seats: Player[], nomineeId: string, start: number, duration: number): VoteTurn[] {
  const first = seats.findIndex((p) => p.id === nomineeId) + 1;
  const order = [...seats.slice(first), ...seats.slice(0, first)];
  // Give the first voter time to notice the nomination on short timers.
  const lead = Math.min(3000, Math.floor(duration / 4));
  const boundary = (i: number) => Math.round(((duration - lead) * i) / seats.length);
  let cursor = start;
  return order.map((p, index) => {
    const skipped = Boolean(p.isBot || (!p.alive && !p.ghostVoteAvailable));
    const normal = boundary(index + 1) - boundary(index) + (index === 0 ? lead : 0);
    const startsAt = cursor;
    cursor += skipped ? Math.min(FAST_MS, normal) : normal;
    return { playerId: p.id, startsAt, endsAt: cursor, skipped, from: 0 };
  });
}

export function turnProgress(turn: VoteTurn, now: number): number {
  const fraction = Math.max(0, Math.min(1, (now - turn.startsAt) / (turn.endsAt - turn.startsAt)));
  return turn.from + (1 - turn.from) * fraction;
}

/** Remove only this voter's unused time. Preserve the hand's angle mid-turn. */
export function shortenTurn(turns: VoteTurn[], turn: VoteTurn, now: number) {
  if (turn.skipped || now >= turn.endsAt) return;
  turn.from = turnProgress(turn, now);
  turn.startsAt = Math.max(now, turn.startsAt);
  turn.skipped = true;
  const saved = Math.max(0, turn.endsAt - turn.startsAt - FAST_MS);
  turn.endsAt -= saved;
  for (const later of turns.slice(turns.indexOf(turn) + 1)) {
    later.startsAt -= saved;
    later.endsAt -= saved;
  }
}

/** Add extraMs (default 5s) to this voter's turn once, preserving the hand's current angle. */
export function extendTurn(turns: VoteTurn[], turn: VoteTurn, now: number, extraMs = 5000): boolean {
  if (turn.extended || now >= turn.endsAt) return false;
  if (now > turn.startsAt) {
    turn.from = turnProgress(turn, now);
    turn.startsAt = now;
  }
  turn.extended = true;
  turn.endsAt += extraMs;
  for (const later of turns.slice(turns.indexOf(turn) + 1)) {
    later.startsAt += extraMs;
    later.endsAt += extraMs;
  }
  return true;
}
