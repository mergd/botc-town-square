import { useEffect, useRef } from "react";
import { turnProgress } from "@/engine/voteClock";
import type { PublicView } from "@/engine/types";
import "./voteHand.css";

export function votePosition(nomination: PublicView["currentNomination"], remainingMs: number | null) {
  if (!nomination?.turns || remainingMs == null) return null;
  const now = nomination.endsAt - remainingMs;
  const turns = nomination.turns;
  const index = turns.findIndex((turn) => turn.endsAt > now);
  const turn = turns[index];
  if (!turn) return null;
  const origin = nomination.votes.findIndex((v) => v.playerId === nomination.nomineeId);
  const step = 360 / turns.length;
  // Cross the seat center before closing it, then continue towards the next seat.
  const start = (origin + index + 0.25) * step;
  return {
    playerId: turn.playerId,
    name: nomination.votes.find((v) => v.playerId === turn.playerId)?.name,
    angle: start + step * turnProgress(turn, now),
    endAngle: start + step,
    leftMs: turn.endsAt - now,
    now,
  };
}

export type VotePosition = ReturnType<typeof votePosition>;

export function VoteHand({ position }: { position: NonNullable<VotePosition> }) {
  const ref = useRef<HTMLDivElement>(null);
  const { angle, endAngle, leftMs } = position;
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = ref.current?.animate(
      [{ transform: `rotate(${angle}deg)` }, { transform: `rotate(${endAngle}deg)` }],
      { duration: leftMs, fill: "forwards" },
    );
    return () => animation?.cancel();
  }, [angle, endAngle, leftMs]);
  return (
    <div ref={ref} className="vote-hand" aria-hidden style={{ transform: `rotate(${angle}deg)` }}>
      <svg viewBox="0 0 20 100" preserveAspectRatio="none" width="100%" height="100%">
        <path d="M10 0 18 22 12 18 12 100 8 100 8 18 2 22Z" fill="currentColor" stroke="#422b10" />
      </svg>
    </div>
  );
}
