import { ArrowCounterClockwise, Crown, Flame, ShieldCheck, Skull, Trophy } from "@phosphor-icons/react";
import { Badge, Button } from "@fldr/ui";
import { RoleToken } from "@/components/RoleToken";
import { ROLES } from "@/engine/roles";
import { seatColor } from "@/lib/playerColor";
import type { GrimoireSeat, PlayerPrivateView, PublicSeat, Winner } from "@/engine/types";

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
      alignment: roleDef?.alignment ?? "good",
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
  showRoster = true,
}: {
  winner: Winner | null;
  winReason: string | null;
  seats: PublicSeat[];
  grimoire?: GrimoireSeat[] | null;
  you?: PlayerPrivateView;
  onRestart?: () => void;
  onLobby?: () => void;
  showRoster?: boolean;
}) {
  if (!winner) return null;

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

  return (
    <div className="gameover-stack">
      <div className={`gameover-hero ${toneClass}`} role="status" aria-live="polite">
        <div className="gameover-badge-row">
          {playerWon !== null ? (
            <span className={`gameover-pill ${playerWon ? "is-win" : "is-loss"}`}>
              {playerWon ? <Trophy size={15} weight="fill" aria-hidden /> : <Skull size={15} weight="fill" aria-hidden />}
              {playerWon ? "Victory" : "Defeat"}
            </span>
          ) : (
            <span className={`gameover-pill ${isGoodWin ? "is-good" : "is-evil"}`}>
              {isGoodWin ? <Crown size={15} weight="fill" aria-hidden /> : <Flame size={15} weight="fill" aria-hidden />}
              Game over
            </span>
          )}
          <span className={`gameover-team-pill ${isGoodWin ? "is-good" : "is-evil"}`}>
            {isGoodWin ? <ShieldCheck size={14} weight="fill" aria-hidden /> : <Flame size={14} weight="fill" aria-hidden />}
            {isGoodWin ? "Good Wins" : "Evil Wins"}
          </span>
        </div>

        <h2 className="gameover-title">
          {playerWon === true
            ? "You Won!"
            : playerWon === false
              ? "You Lost"
              : isGoodWin
                ? "Good Triumphs!"
                : "Evil Prevails!"}
        </h2>

        {winReason && <p className="gameover-reason">{winReason}</p>}

        {you && (
          <div className="gameover-you-summary">
            <span>
              You played as{" "}
              <strong>{you.actualRoleName ?? you.believedRoleName}</strong>
              {you.isDrunk ? ` (believed ${you.believedRoleName})` : ""}
            </span>
          </div>
        )}

        {(onRestart || onLobby) && (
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
          </div>
        )}
      </div>

      {showRoster && roster.length > 0 && (
        <div className="gameover-roster">
          {groups.map(
            (group) =>
              group.rows.length > 0 && (
                <div
                  key={group.team}
                  className={`gameover-group ${group.team === "good" ? "is-good" : "is-evil"} ${group.won ? "is-winner" : ""}`}
                >
                  <div className="gameover-group-head">
                    <span className="gameover-group-title">{group.label}</span>
                    <Badge variant={group.won ? "info" : "neutral"}>
                      {group.won ? "Winners" : "Defeated"}
                    </Badge>
                  </div>
                  <div className="gameover-group-list">
                    {group.rows.map((row) => {
                      const isMe = you?.playerId === row.id;
                      const color = seatColor(row.seat);
                      return (
                        <div
                          key={row.id}
                          className={`gameover-row ${isMe ? "is-me" : ""}`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="truncate font-semibold"
                                style={{ color: color.fg }}
                              >
                                {row.name}
                                {!row.alive ? " †" : ""}
                              </span>
                              {isMe && <Badge variant="neutral">You</Badge>}
                            </div>
                            {row.note && (
                              <div className="truncate text-xs text-kumo-subtle">{row.note}</div>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-2 text-sm">
                            {row.role && <RoleToken role={row.role} size="sm" />}
                            <span className="font-medium">{row.roleName}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ),
          )}
        </div>
      )}
    </div>
  );
}
