import { CheckCircle, Robot, Skull } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { RoleToken } from "@/components/RoleToken";
import { seatColor } from "@/lib/playerColor";
import type { GrimoireSeat, PublicSeat } from "@/engine/types";

function tableSizeTier(count: number): "sm" | "md" | "lg" {
  if (count <= 7) return "sm";
  if (count <= 11) return "md";
  return "lg";
}

export function TownSquare({
  seats,
  highlightId,
  center,
  grimoire,
  selfId,
  showReady = false,
  selectableIds,
  selectedIds,
  onSeatClick,
}: {
  seats: PublicSeat[];
  highlightId?: string | null;
  center?: ReactNode;
  grimoire?: GrimoireSeat[] | null;
  selfId?: string | null;
  showReady?: boolean;
  selectableIds?: string[];
  selectedIds?: string[];
  onSeatClick?: (seatId: string) => void;
}) {
  const count = Math.max(seats.length, 1);
  const alive = seats.filter((s) => s.alive).length;
  const tier = tableSizeTier(seats.length);
  const grimById = grimoire ? new Map(grimoire.map((g) => [g.playerId, g])) : null;

  return (
    <div className={`seat-ring is-compact is-size-${tier} ${grimById ? "has-grimoire" : ""}`}>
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
        const grim = grimById?.get(seat.id);
        const displayRole = seat.revealedRole ?? grim?.role ?? null;
        const displayRoleName = seat.revealedRoleName ?? grim?.roleName ?? null;
        const isGrimEvil = grim?.alignment === "evil";
        const isSelf = selfId === seat.id;
        const selectable = Boolean(onSeatClick && selectableIds?.includes(seat.id));
        const selected = Boolean(selectedIds?.includes(seat.id));

        return (
          <div
            key={seat.id}
            className={`seat-node ${seat.alive ? "" : "is-dead"} ${seat.connected ? "" : "is-away"} ${isGrimEvil ? "is-grim-evil" : ""} ${isSelf ? "is-self" : ""} ${selectable ? "is-selectable" : ""} ${selected ? "is-picked" : ""}`}
            style={{ left, top }}
            title={seat.name}
            role={selectable ? "button" : undefined}
            tabIndex={selectable ? 0 : undefined}
            onClick={selectable ? () => onSeatClick?.(seat.id) : undefined}
            onKeyDown={
              selectable
                ? (event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSeatClick?.(seat.id);
                    }
                  }
                : undefined
            }
          >
            <div className="seat-avatar-wrap">
              {displayRole ? (
                <div className={`seat-token-wrap ${seat.alive ? "" : "is-dead"} ${onBlock ? "block" : ""}`}>
                  <RoleToken role={displayRole} size="md" />
                </div>
              ) : (
                <div
                  className={`seat-avatar ${seat.alive ? "" : "dead"} ${onBlock ? "block" : ""}`}
                  style={{ backgroundColor: color.bg, borderColor: color.border, color: color.fg }}
                >
                  {seat.alive ? seat.name.slice(0, 2).toUpperCase() : <Skull size="55%" weight="fill" aria-hidden />}
                </div>
              )}
              {showReady && seat.alive && seat.ready && (
                <span className="seat-ready" title="Ready">
                  <CheckCircle size={14} weight="fill" aria-hidden />
                </span>
              )}
              {seat.currentVote !== null && (
                <span className={`seat-vote ${seat.currentVote ? "is-yes" : "is-no"}`}>
                  {seat.currentVote ? "Y" : "N"}
                </span>
              )}
              {!seat.alive && seat.ghostVoteAvailable && <span className="seat-ghost" title="Ghost vote left" />}
              {seat.isOnBlock && <span className="seat-block-flag">Block</span>}
              {seat.isBot && (
                <span className="seat-bot" title="Bot">
                  <Robot size={10} weight="fill" aria-hidden />
                </span>
              )}
            </div>
            <div className="seat-name" style={{ color: seat.alive ? color.fg : undefined }}>
              {seat.name}
            </div>
            {displayRoleName && <div className="seat-role">{displayRoleName}</div>}
            {grim && (grim.isDrunk || grim.poisoned || grim.isRedHerring) && (
              <div className="seat-grim-tags">
                {grim.isDrunk && (
                  <span className="seat-grim-tag is-drunk" title={`Drunk (saw ${grim.believedRoleName})`}>
                    Drk
                  </span>
                )}
                {grim.poisoned && (
                  <span className="seat-grim-tag is-poison" title="Poisoned">
                    Psn
                  </span>
                )}
                {grim.isRedHerring && (
                  <span className="seat-grim-tag is-herring" title="Fortune Teller Red Herring">
                    RH
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
