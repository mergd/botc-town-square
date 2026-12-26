import { useEffect, useRef } from "react";
import { playTimerEnd, playTimerTick, unlockHostAudio } from "@/lib/hostAudio";
import { formatMs } from "@/lib/useRoom";

const TICK_FROM_SECONDS = 10;

export function GameTimer({
  kind,
  remainingMs,
  paused = false,
  variant = "banner",
}: {
  kind: string;
  remainingMs: number | null;
  paused?: boolean;
  variant?: "banner" | "hud";
}) {
  const lastSecond = useRef<number | null>(null);
  const label = paused ? `${kind} paused` : kind;

  useEffect(() => {
    const unlock = () => void unlockHostAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    if (remainingMs == null || paused) {
      lastSecond.current = remainingMs == null ? null : Math.ceil(remainingMs / 1000);
      return;
    }
    const seconds = Math.max(0, Math.ceil(remainingMs / 1000));
    if (lastSecond.current === seconds) return;
    const previous = lastSecond.current;
    lastSecond.current = seconds;
    if (previous == null) return;
    if (seconds === 0 && previous > 0) {
      playTimerEnd();
      return;
    }
    if (seconds > 0 && seconds <= TICK_FROM_SECONDS) {
      playTimerTick(seconds);
    }
  }, [remainingMs, paused]);

  return (
    <div
      className={`game-timer is-${variant}${paused ? " is-paused" : ""}`}
      role="timer"
      aria-label={`${label} ${formatMs(remainingMs)}`}
    >
      <span className="game-timer-kind">{label}</span>
      <strong className="game-timer-value">{formatMs(remainingMs)}</strong>
    </div>
  );
}
