import { ArrowCounterClockwise } from "@phosphor-icons/react";
import { Button } from "@fldr/ui";
import { RoleToken } from "@/components/RoleToken";
import { StandingsBoard } from "@/components/StandingsBoard";
import { ROLES } from "@/engine/roles";
import { seatColor } from "@/lib/playerColor";
import { useCoarsePointer } from "@/lib/useCoarsePointer";
import type { GrimoireSeat, PlayerPrivateView, PlayerStanding, PublicSeat, Winner } from "@/engine/types";

interface RosterRow {
  id: string;
  name: string;
  seat: number;
  alive: boolean;
  role: PublicSeat["revealedRole"];
  roleName: string;
  alignment: "good" | "evil";
  note?: string;
}

function buildRoster(seats: PublicSeat[], grimoire?: GrimoireSeat[] | null): RosterRow[] {
  if (grimoire && grimoire.length > 0) {
    return grimoire.map((g, index) => {
      const notes: string[] = [];
      if (g.isDrunk) notes.push(`saw ${g.believedRoleName}`);
      if (g.isRedHerring) notes.push("Red Herring");
      if (g.poisoned) notes.push("Poisoned");
      return {
        id: g.playerId,
        name: g.name,
        seat: g.seat ?? index,
        alive: g.alive,
        role: g.role,
        roleName: g.roleName,
        alignment: g.alignment,
        note: notes.length > 0 ? notes.join(" · ") : undefined,
      };
    });
  }

  return seats.map((s, index) => {
    const roleDef = s.revealedRole ? ROLES[s.revealedRole] : null;
    return {
      id: s.id,
      name: s.name,
      seat: s.seat ?? index,
      alive: s.alive,
      role: s.revealedRole,
      roleName: s.revealedRoleName ?? roleDef?.name ?? "Unknown",
      alignment: s.revealedAlignment ?? roleDef?.alignment ?? "good",
    };
  });
}

export function GameOverBanner({
  winner,
  winReason,
  seats,
  grimoire,
  you,
  onRestart,
  onLobby,
  newGameVoteCount = 0,
  newGameVoteThreshold = 0,
  hasVotedNewGame = false,
  onVoteNewGame,
  standings,
  showRoster = true,
  wide = false,
}: {
  winner: Winner | null;
  winReason: string | null;
  seats: PublicSeat[];
  grimoire?: GrimoireSeat[] | null;
  you?: PlayerPrivateView;
  onRestart?: () => void;
  onLobby?: () => void;
  newGameVoteCount?: number;
  newGameVoteThreshold?: number;
  hasVotedNewGame?: boolean;
  onVoteNewGame?: () => void;
  standings?: PlayerStanding[];
  showRoster?: boolean;
  wide?: boolean;
}) {
  const coarse = useCoarsePointer();
  if (!winner) return null;
  const standingById = standings ? new Map(standings.map((s) => [s.playerId, s])) : null;

  const isGoodWin = winner === "good";
  const playerWon = you ? you.alignmentHint === winner : null;

  const toneClass =
    playerWon === true
      ? "is-victory"
      : playerWon === false
        ? "is-defeat"
        : isGoodWin
          ? "is-good-win"
          : "is-evil-win";

  const roster = showRoster ? buildRoster(seats, grimoire) : [];
  const goodTeam = roster.filter((r) => r.alignment === "good");
  const evilTeam = roster.filter((r) => r.alignment === "evil");
  const groups = isGoodWin
    ? [
        { team: "good" as const, label: "Good team", won: true, rows: goodTeam },
        { team: "evil" as const, label: "Evil team", won: false, rows: evilTeam },
      ]
    : [
        { team: "evil" as const, label: "Evil team", won: true, rows: evilTeam },
        { team: "good" as const, label: "Good team", won: false, rows: goodTeam },
      ];

  const crestSrc = isGoodWin ? "/ui/crest-good.webp" : "/ui/crest-evil.webp";
  const title =
    playerWon === true ? "Victory" : playerWon === false ? "Defeat" : isGoodWin ? "Good Wins" : "Evil Wins";

  return (
    <div className={`gameover-stack ${wide ? "is-wide" : ""}`}>
      <div className={`gameover-hero ${toneClass}`} role="status" aria-live="polite">
        <div className="go-crest">
          <img src={crestSrc} alt="" aria-hidden="true" />
        </div>
        <div className="go-eyebrow">{isGoodWin ? "Good team wins" : "Evil team wins"}</div>
        <h2 className="gameover-title">{title}</h2>
        {winReason && <p className="gameover-reason">{winReason}</p>}
        {you && (
          <div className="go-role-chip">
            {you.actualRoleName ?? you.believedRoleName}
            {you.isDrunk ? ` (believed ${you.believedRoleName})` : ""}
          </div>
        )}
        {!onVoteNewGame && newGameVoteCount > 0 && newGameVoteThreshold > 0 && (
          <p className="gameover-reason">
            {newGameVoteCount} / {newGameVoteThreshold} players voted for a new game
          </p>
        )}
        {(onRestart || onLobby || onVoteNewGame) && (
          <div className="gameover-actions">
            {onRestart && (
              <Button className="mobile-cta-btn flex-1" variant="primary" size="lg" onClick={onRestart}>
                <ArrowCounterClockwise size={20} weight="bold" aria-hidden />
                Redeal now
              </Button>
            )}
            {onLobby && (
              <Button className="mobile-action-btn flex-1" variant="secondary" size="lg" onClick={onLobby}>
                Back to lobby
              </Button>
            )}
            {!onRestart && onVoteNewGame && (
              <Button
                className="mobile-cta-btn flex-1"
                variant={hasVotedNewGame ? "secondary" : "primary"}
                size="lg"
                onClick={onVoteNewGame}
              >
                <ArrowCounterClockwise size={20} weight="bold" aria-hidden />
                {hasVotedNewGame
                  ? `Voted for new game (${newGameVoteCount}/${newGameVoteThreshold}) · ${coarse ? "Tap" : "Click"} to undo`
                  : `Vote for new game (${newGameVoteCount}/${newGameVoteThreshold})`}
              </Button>
            )}
          </div>
        )}
      </div>

      {showRoster && roster.length > 0 && (
        <div className={`go-roster ${wide ? "is-wide" : ""}`}>
          {groups.map(
            (group) =>
              group.rows.length > 0 && (
                <section key={group.team} className={`go-group is-${group.team}`}>
                  <header className="go-group-head">
                    <span>{group.label}</span>
                    <span className="go-group-status">{group.won ? "Won" : "Lost"}</span>
                  </header>
                  {group.rows.map((row) => {
                    const isMe = you?.playerId === row.id;
                    const color = seatColor(row.seat);
                    const standing = standingById?.get(row.id);
                    return (
                      <div key={row.id} className={`go-row ${isMe ? "is-me" : ""} ${row.alive ? "" : "is-dead"}`}>
                        <span className="go-name" style={{ color: color.fg }}>
                          {row.name}
                          {isMe && <em className="go-you">you</em>}
                        </span>
                        <span className="go-role">
                          {standing && standing.lastDelta !== 0 && (
                            <span className={`elo-delta ${standing.lastDelta > 0 ? "is-up" : "is-down"}`}>
                              {standing.lastDelta > 0 ? `+${standing.lastDelta}` : standing.lastDelta}
                            </span>
                          )}
                          {row.note && <small>{row.note}</small>}
                          <span>{row.roleName}</span>
                          {row.role ? <RoleToken role={row.role} size="sm" /> : <span className="go-token-gap" />}
                        </span>
                      </div>
                    );
                  })}
                </section>
              ),
          )}
        </div>
      )}

      {showRoster && standings && standings.length > 0 && (
        <StandingsBoard
          standings={standings}
          selfId={you?.playerId}
          selfName={you?.name}
          showDelta
        />
      )}
    </div>
  );
}
