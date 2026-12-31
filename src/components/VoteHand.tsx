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
    <div className="vote-clock-layer" aria-hidden="true">
      <div ref={ref} className="vote-hand-rotor" style={{ transform: `rotate(${angle}deg)` }}>
        <div className="vote-sweep-arc" />
        <div className="vote-hand">
          <svg viewBox="0 0 28 124" preserveAspectRatio="none" width="100%" height="100%">
            <defs>
              <linearGradient id="brass-hand" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#9c7532" />
                <stop offset="48%" stopColor="#f0d592" />
                <stop offset="100%" stopColor="#8b6628" />
              </linearGradient>
            </defs>
            {/* Counterweight tail below pivot + tapered Victorian spade needle */}
            <path
              d="M14 2 L19 19 L15.6 16.5 L15.8 24 C18.5 26 18.5 31 15.6 33 L16.2 104 L18 119 L14 123 L10 119 L11.8 104 L12.4 33 C9.5 31 9.5 26 12.2 24 L12.4 16.5 L9 19 Z"
              fill="url(#brass-hand)"
              stroke="#3a270d"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
            <circle cx="14" cy="28.5" r="1.9" fill="#10131a" />
          </svg>
        </div>
      </div>
      <div className="vote-clock-hub" />
    </div>
  );
}
