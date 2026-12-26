import { Trophy } from "@phosphor-icons/react";
import type { PlayerStanding } from "@/engine/types";

export function StandingsBoard({
  standings,
  selfId,
  showDelta = false,
}: {
  standings: PlayerStanding[];
  selfId?: string | null;
  showDelta?: boolean;
}) {
  if (standings.length === 0) return null;

  return (
    <section className="standings-board" aria-label="Room ELO standings">
      <header className="standings-head">
        <span className="standings-title">
          <Trophy size={13} weight="fill" aria-hidden />
          ELO Standings
        </span>
        <span className="standings-cols">
          <span>W–L</span>
          <span>ELO</span>
        </span>
      </header>
      <ol className="standings-list">
        {standings.map((row, idx) => {
          const isMe = Boolean(selfId && row.playerId === selfId);
          return (
            <li key={row.playerId} className={`standings-row ${isMe ? "is-me" : ""}`}>
              <span className="standings-rank">{idx + 1}</span>
              <span className="standings-name">
                {row.name}
                {isMe && <em className="go-you">you</em>}
              </span>
              <span className="standings-record">
                {row.wins}–{row.losses}
              </span>
              <span className="standings-elo">
                <strong>{row.rating}</strong>
                {showDelta && row.lastDelta !== 0 && (
                  <span className={`elo-delta ${row.lastDelta > 0 ? "is-up" : "is-down"}`}>
                    {row.lastDelta > 0 ? `+${row.lastDelta}` : row.lastDelta}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
