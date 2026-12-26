import { CheckCircle, Robot, Skull } from "@phosphor-icons/react";
import { RoleToken } from "@/components/RoleToken";
import { seatColor } from "@/lib/playerColor";
import type { GrimoireSeat, PublicSeat } from "@/engine/types";

export function TownSquareList({
  seats,
  highlightId,
  grimoire,
  selfId,
  showReady = false,
}: {
  seats: PublicSeat[];
  highlightId?: string | null;
  grimoire?: GrimoireSeat[] | null;
  selfId?: string | null;
  showReady?: boolean;
}) {
  const grimById = grimoire ? new Map(grimoire.map((g) => [g.playerId, g])) : null;
  const alive = seats.filter((s) => s.alive).length;

  return (
    <div className="town-list">
      <div className="town-list-summary">
        <strong>{alive}</strong>
        <span>alive of {seats.length}</span>
      </div>
      <ol className="town-list-rows">
        {seats.map((seat, index) => {
          const color = seatColor(seat.seat ?? index);
          const onBlock = seat.isOnBlock || highlightId === seat.id;
          const grim = grimById?.get(seat.id);
          const displayRole = seat.revealedRole ?? grim?.role ?? null;
          const displayRoleName = seat.revealedRoleName ?? grim?.roleName ?? null;
          const isSelf = selfId === seat.id;
          const seatNumber = (seat.seat ?? index) + 1;

          return (
            <li
              key={seat.id}
              className={`town-list-row ${seat.alive ? "" : "is-dead"} ${seat.connected ? "" : "is-away"} ${onBlock ? "is-block" : ""} ${isSelf ? "is-self" : ""} ${grim?.alignment === "evil" ? "is-grim-evil" : ""}`}
            >
              <span className="town-list-seat" aria-label={`Seat ${seatNumber}`}>
                {seatNumber}
              </span>
              <div className="town-list-avatar-wrap">
                {displayRole ? (
                  <div className={`seat-token-wrap ${seat.alive ? "" : "is-dead"} ${onBlock ? "block" : ""}`}>
                    <RoleToken role={displayRole} size="sm" />
                  </div>
                ) : (
                  <div
                    className={`seat-avatar town-list-avatar ${seat.alive ? "" : "dead"} ${onBlock ? "block" : ""}`}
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
              </div>
              <div className="town-list-main">
                <div className="town-list-name" style={{ color: seat.alive ? color.fg : undefined }}>
                  {seat.name}
                  {isSelf && <span className="town-list-you">You</span>}
                </div>
                {displayRoleName && <div className="town-list-role">{displayRoleName}</div>}
                <div className="town-list-badges">
                  {!seat.alive && (
                    <span className="town-list-badge is-dead">
                      {seat.ghostVoteAvailable ? "Ghost vote" : "Dead"}
                    </span>
                  )}
                  {!seat.connected && <span className="town-list-badge is-away">Away</span>}
                  {seat.isBot && (
                    <span className="town-list-badge is-bot">
                      <Robot size={11} weight="fill" aria-hidden />
                      Bot
                    </span>
                  )}
                  {seat.nominatedToday && <span className="town-list-badge">Nominated</span>}
                  {seat.beenNominatedToday && <span className="town-list-badge">On ballot</span>}
                  {seat.isOnBlock && <span className="town-list-badge is-block">On the block</span>}
                  {highlightId === seat.id && !seat.isOnBlock && (
                    <span className="town-list-badge is-block">Nominated now</span>
                  )}
                  {seat.currentVote !== null && (
                    <span className={`town-list-badge ${seat.currentVote ? "is-yes" : "is-no"}`}>
                      Voted {seat.currentVote ? "Yes" : "No"}
                    </span>
                  )}
                  {showReady && seat.alive && (
                    <span className={`town-list-badge ${seat.ready ? "is-ready" : "is-waiting"}`}>
                      {seat.ready ? (
                        <>
                          <CheckCircle size={11} weight="fill" aria-hidden />
                          Ready
                        </>
                      ) : (
                        "Waiting"
                      )}
                    </span>
                  )}
                  {grim?.isDrunk && (
                    <span className="town-list-badge is-drunk" title={`Drunk (saw ${grim.believedRoleName})`}>
                      Drunk
                    </span>
                  )}
                  {grim?.poisoned && <span className="town-list-badge is-poison">Poisoned</span>}
                  {grim?.isRedHerring && <span className="town-list-badge is-herring">Red herring</span>}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
