import { Trophy } from "@phosphor-icons/react";
import type { PlayerStanding } from "@/engine/types";

export function StandingsBoard({
  standings,
  selfId,
  selfName,
  showDelta = false,
}: {
  standings: PlayerStanding[];
  selfId?: string | null;
  selfName?: string | null;
  showDelta?: boolean;
}) {
  const rankedSelf = Boolean(selfId && standings.some((row) => row.playerId === selfId));
  const showUnranked = Boolean(selfId && selfName && !rankedSelf);
  if (standings.length === 0 && !showUnranked) return null;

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
                {isMe ? " (you)" : ""}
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
        {showUnranked && (
          <li className="standings-row is-me is-unranked">
            <span className="standings-rank">—</span>
            <span className="standings-name">{selfName} (you)</span>
            <span className="standings-record">—</span>
            <span className="standings-elo">
              <strong>Unranked</strong>
            </span>
          </li>
        )}
      </ol>
    </section>
  );
}
