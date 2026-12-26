import { CheckCircle, HourglassMedium } from "@phosphor-icons/react";
import type { PublicSeat } from "@/engine/types";

export function ReadyStatus({
  seats,
  round,
  showNames,
}: {
  seats: PublicSeat[];
  round: number | null;
  showNames: boolean;
}) {
  const activeSeats = seats.filter((seat) => seat.alive);
  const readyCount = activeSeats.filter((seat) => seat.ready).length;
  return (
    <div className="ready-status">
      <div className="ready-count">
        <strong>
          {readyCount} / {activeSeats.length} ready
        </strong>
        {round !== null && <span>Check-in {round}</span>}
      </div>
      <div className="ready-track">
        <div style={{ width: `${(readyCount / Math.max(activeSeats.length, 1)) * 100}%` }} />
      </div>
      {showNames && (
        <ul className="ready-list">
          {activeSeats.map((seat) => (
            <li key={seat.id} className={seat.ready ? "ready-chip is-ready" : "ready-chip"}>
              {seat.ready ? (
                <CheckCircle weight="fill" aria-label="Ready" />
              ) : (
                <HourglassMedium aria-label="Waiting" />
              )}
              <span>{seat.name}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
