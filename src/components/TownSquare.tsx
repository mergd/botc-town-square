import { Badge } from "@fldr/ui";
import { CheckCircle } from "@phosphor-icons/react";
import { RoleToken } from "@/components/RoleToken";
import type { PublicSeat } from "@/engine/types";

export function TownSquare({
  seats,
  highlightId,
}: {
  seats: PublicSeat[];
  highlightId?: string | null;
}) {
  const count = Math.max(seats.length, 1);
  return (
    <div className="seat-ring">
      <div className="seat-table" />
      {seats.map((seat, index) => {
        const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
        const left = `calc(50% + ${Math.cos(angle).toFixed(4)} * (50% - var(--seat-width) / 2))`;
        const top = `calc(50% + ${Math.sin(angle).toFixed(4)} * (50% - var(--seat-height) / 2))`;
        return (
          <div key={seat.id} className="seat-node" style={{ left, top }}>
            {seat.revealedRole ? (
              <RoleToken role={seat.revealedRole} size="md" />
            ) : (
              <div
                className={`seat-avatar ${seat.alive ? "" : "dead"} ${seat.isOnBlock || highlightId === seat.id ? "block" : ""}`}
              >
                {seat.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            {seat.ready && <CheckCircle className="seat-ready" size={18} weight="fill" aria-label="Ready" />}
            <div className="seat-name">{seat.name}</div>
            {seat.revealedRoleName && <div className="seat-role">{seat.revealedRoleName}</div>}
            <div className="seat-tags">
              {seat.currentVote === true && <Badge variant="info">Yes</Badge>}
              {seat.currentVote === false && <Badge variant="neutral">No</Badge>}
              {!seat.alive && (
                <Badge variant="neutral">{seat.ghostVoteAvailable ? "Ghost" : "Dead"}</Badge>
              )}
              {seat.isOnBlock && <Badge variant="error">Block</Badge>}
              {!seat.connected && !seat.revealedRole && <Badge variant="neutral">Away</Badge>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
