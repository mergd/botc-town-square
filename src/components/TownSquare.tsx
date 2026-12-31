import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { VoteHand, type VotePosition } from "./VoteHand";
import { CheckCircle, Robot, Skull } from "@phosphor-icons/react";
import { RoleToken } from "@/components/RoleToken";
import type { GrimoireSeat, PublicSeat } from "@/engine/types";

function tableSizeTier(count: number): "sm" | "md" | "lg" {
  if (count <= 7) return "sm";
  if (count <= 11) return "md";
  return "lg";
}

const seenDealKeys = new Set<number>();

export function TownSquare({
  seats,
  vote,
  highlightId,
  center,
  grimoire,
  selfId,
  showReady = false,
  selectedIds,
  selectableIds,
  onSelectSeat,
  dealKey,
}: {
  seats: PublicSeat[];
  vote?: VotePosition;
  highlightId?: string | null;
  center?: ReactNode;
  grimoire?: GrimoireSeat[] | null;
  selfId?: string | null;
  showReady?: boolean;
  selectedIds?: string[];
  selectableIds?: Set<string>;
  onSelectSeat?: (seatId: string) => void;
  dealKey?: number | null;
}) {
  const count = Math.max(seats.length, 1);
  const alive = seats.filter((s) => s.alive).length;
  const tier = tableSizeTier(seats.length);
  const grimById = grimoire ? new Map(grimoire.map((g) => [g.playerId, g])) : null;
  const pickedSet = selectedIds ? new Set(selectedIds) : null;

  const [dealing, setDealing] = useState(false);
  const lastDealKey = useRef<number | null>(dealKey ?? null);
  useEffect(() => {
    if (!dealKey) return;
    const isFresh = Date.now() - dealKey < 5000;
    const changed = lastDealKey.current !== null && lastDealKey.current !== dealKey;
    lastDealKey.current = dealKey;
    if (seenDealKeys.has(dealKey)) return;
    seenDealKeys.add(dealKey);
    if (!isFresh && !changed) return;
    setDealing(true);
    const t = window.setTimeout(() => setDealing(false), 600);
    return () => window.clearTimeout(t);
  }, [dealKey]);

  return (
    <div className={`seat-ring is-compact is-size-${tier} ${grimById ? "has-grimoire" : ""} ${dealing ? "is-dealing-fan" : ""}`}>
      <div className={`seat-table is-size-${tier}`}>
        {!vote && (
          <div className="seat-table-center">
            {center ?? (
              <>
                <strong>{alive}</strong>
                <span>alive of {seats.length}</span>
              </>
            )}
          </div>
        )}
      </div>
      {vote && <VoteHand position={vote} />}
      {seats.map((seat, index) => {
        const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
        const left = `calc(50% + ${Math.cos(angle).toFixed(4)} * var(--orbit-r))`;
        const top = `calc(50% + ${Math.sin(angle).toFixed(4)} * var(--orbit-r))`;
        const onBlock = seat.isOnBlock || highlightId === seat.id;
        const grim = grimById?.get(seat.id);
        const displayRole = seat.revealedRole ?? grim?.role ?? null;
        const displayRoleName = seat.revealedRoleName ?? grim?.roleName ?? null;
        const isGrimEvil = grim?.alignment === "evil";
        const isSelf = selfId === seat.id;
        const isPicked = Boolean(pickedSet?.has(seat.id));
        const isSelectable = Boolean(onSelectSeat && (!selectableIds || selectableIds.has(seat.id)));

        return (
          <div
            key={seat.id}
            className={`seat-node ${vote?.playerId === seat.id ? "is-counting" : ""} ${seat.alive ? "" : "is-dead"} ${seat.connected ? "" : "is-away"} ${isGrimEvil ? "is-grim-evil" : ""} ${isSelf ? "is-self" : ""} ${isSelectable ? "is-selectable" : ""} ${isPicked ? "is-picked" : ""}`}
            style={{ left, top, "--seat-idx": index } as CSSProperties}
            title={isSelectable ? `Select ${seat.name}` : seat.name}
            role={isSelectable ? "button" : undefined}
            tabIndex={isSelectable ? 0 : undefined}
            aria-pressed={isSelectable ? isPicked : undefined}
            onClick={isSelectable ? () => onSelectSeat?.(seat.id) : undefined}
            onKeyDown={
              isSelectable
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectSeat?.(seat.id);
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
                  className={`seat-avatar ${seat.alive ? "has-token" : "dead"} ${onBlock ? "block" : ""}`}
                >
                  {seat.alive ? (
                    <img
                      src={`/tokens/seat-${((seat.seat ?? index) % 16 + 16) % 16}.webp`}
                      alt=""
                      className="seat-parlor-token"
                      aria-hidden="true"
                    />
                  ) : (
                    <Skull size="55%" weight="fill" aria-hidden />
                  )}
                </div>
              )}
              {isPicked && (
                <span className="seat-picked" title="Selected">
                  <CheckCircle size={15} weight="fill" aria-hidden />
                </span>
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
            <div className="seat-name">
              {seat.name}
            </div>
            {displayRoleName && <div className="seat-role">{displayRoleName}</div>}
            {seat.isTraveller && <div className="seat-traveller">Traveller</div>}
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
