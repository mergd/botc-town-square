import { Moon } from "@phosphor-icons/react";
import { formatMs } from "@/lib/useRoom";

/** Shared fixed-window night countdown bar (never shows ready or waiting counts). */
export function NightCountdown({
  remainingMs,
  totalSeconds = 20,
}: {
  remainingMs: number | null;
  totalSeconds?: number;
}) {
  const totalMs = Math.max(1000, totalSeconds * 1000);
  const clamped = remainingMs == null ? totalMs : Math.max(0, Math.min(totalMs, remainingMs));
  const pct = (clamped / totalMs) * 100;

  return (
    <div className="night-countdown" role="timer" aria-label={`Dawn in ${formatMs(remainingMs)}`}>
      <div className="night-countdown-head">
        <span className="night-countdown-label">
          <Moon size={14} weight="fill" aria-hidden />
          Dawn in
        </span>
        <strong className="night-countdown-value">{formatMs(remainingMs)}</strong>
      </div>
      <div className="night-countdown-track">
        <div style={{ width: `${pct.toFixed(1)}%` }} />
      </div>
    </div>
  );
}
