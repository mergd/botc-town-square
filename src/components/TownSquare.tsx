import { Skull } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { RoleToken } from "@/components/RoleToken";
import { seatColor } from "@/lib/playerColor";
import type { PublicSeat } from "@/engine/types";

function tableSizeTier(count: number): "sm" | "md" | "lg" {
  if (count <= 7) return "sm";
  if (count <= 11) return "md";
  return "lg";
}

export function TownSquare({
  seats,
  highlightId,
  center,
}: {
  seats: PublicSeat[];
  highlightId?: string | null;
  center?: ReactNode;
}) {
  const count = Math.max(seats.length, 1);
  const alive = seats.filter((s) => s.alive).length;
  const tier = tableSizeTier(seats.length);

  return (
    <div className={`seat-ring is-compact is-size-${tier}`}>
      <div className={`seat-table is-size-${tier}`}>
        <div className="seat-table-center">
          {center ?? (
            <>
              <strong>{alive}</strong>
              <span>alive of {seats.length}</span>
            </>
          )}
        </div>
      </div>
      {seats.map((seat, index) => {
        const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
        const left = `calc(50% + ${Math.cos(angle).toFixed(4)} * var(--orbit-r))`;
        const top = `calc(50% + ${Math.sin(angle).toFixed(4)} * var(--orbit-r))`;
        const color = seatColor(seat.seat ?? index);
        const onBlock = seat.isOnBlock || highlightId === seat.id;
        return (
          <div
            key={seat.id}
            className={`seat-node ${seat.alive ? "" : "is-dead"} ${seat.connected ? "" : "is-away"}`}
            style={{ left, top }}
          >
            <div className="seat-avatar-wrap">
              {seat.revealedRole ? (
                <RoleToken role={seat.revealedRole} size="md" />
              ) : (
                <div
                  className={`seat-avatar ${seat.alive ? "" : "dead"} ${onBlock ? "block" : ""}`}
                  style={{ backgroundColor: color.bg, borderColor: color.border, color: color.fg }}
                >
                  {seat.alive ? seat.name.slice(0, 2).toUpperCase() : <Skull size="55%" weight="fill" aria-hidden />}
                </div>
              )}
              {seat.currentVote !== null && (
                <span className={`seat-vote ${seat.currentVote ? "is-yes" : "is-no"}`}>
                  {seat.currentVote ? "Y" : "N"}
                </span>
              )}
              {!seat.alive && seat.ghostVoteAvailable && <span className="seat-ghost" title="Ghost vote left" />}
              {seat.isOnBlock && <span className="seat-block-flag">Block</span>}
            </div>
            <div className="seat-name" style={{ color: seat.alive ? color.fg : undefined }}>
              {seat.name}
            </div>
            {seat.revealedRoleName && <div className="seat-role">{seat.revealedRoleName}</div>}
          </div>
        );
      })}
    </div>
  );
}
