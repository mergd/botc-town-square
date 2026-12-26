import { useRef, useState, type PointerEvent } from "react";
import { Eye, EyeSlash } from "@phosphor-icons/react";
import { Badge } from "@fldr/ui";
import { ColoredText } from "@/components/ColoredText";
import { RoleToken } from "@/components/RoleToken";
import { useCoarsePointer } from "@/lib/useCoarsePointer";
import type { PlayerView, RoleId } from "@/engine/types";

export function RoleCard({
  role,
  roleName,
  ability,
  hidden,
  onToggleHidden,
  alive,
  ghostVoteAvailable,
  masterName,
  grandchildName,
  twinName,
  teammates,
  bluffs,
  seats,
}: {
  role: RoleId;
  roleName: string;
  ability: string;
  hidden: boolean;
  onToggleHidden: () => void;
  alive: boolean;
  ghostVoteAvailable: boolean;
  masterName: string | null;
  grandchildName?: string | null;
  twinName?: string | null;
  teammates: PlayerView["you"]["teammates"];
  bluffs: string[];
  seats: PlayerView["seats"];
}) {
  const coarse = useCoarsePointer();
  const [peeking, setPeeking] = useState(false);
  const suppressPeek = useRef(false);
  const revealed = !hidden || peeking;
  const revealHint = coarse ? "Tap to reveal" : "Hover or click to reveal";

  const onPointerEnter = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType !== "mouse" || !hidden || suppressPeek.current) return;
    setPeeking(true);
  };

  const onPointerLeave = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType !== "mouse") return;
    suppressPeek.current = false;
    setPeeking(false);
  };

  return (
    <button
      type="button"
      className={`role-card${revealed ? "" : " is-concealed"}`}
      aria-pressed={!hidden}
      aria-label={revealed ? `Your role: ${roleName}` : `Your role is hidden. ${revealHint}`}
      onClick={() => {
        setPeeking(false);
        suppressPeek.current = true;
        onToggleHidden();
      }}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      <div className="role-card-head">
        {revealed ? (
          <RoleToken role={role} size="md" />
        ) : (
          <span className="role-token role-token-md text-kumo-subtle" aria-hidden>
            <EyeSlash size={20} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="role-card-eyebrow">Your role</div>
          <div className={`truncate ${revealed ? "role-card-name" : "role-card-hint"}`}>
            {revealed ? roleName : revealHint}
          </div>
          {(!alive || (revealed && (masterName || grandchildName || twinName))) && (
            <div className="mt-1 flex flex-wrap gap-1">
              {!alive && (
                <Badge variant="neutral">{ghostVoteAvailable ? "Ghost vote" : "Dead"}</Badge>
              )}
              {revealed && masterName && <Badge variant="info">Master: {masterName}</Badge>}
              {revealed && grandchildName && (
                <Badge variant="info">Grandchild: {grandchildName}</Badge>
              )}
              {revealed && twinName && <Badge variant="error">Twin: {twinName}</Badge>}
            </div>
          )}
        </div>
        <span className="role-card-toggle">
          {hidden ? <Eye size={16} aria-hidden /> : <EyeSlash size={16} aria-hidden />}
          {hidden ? "Show" : "Hide"}
        </span>
      </div>
      {revealed && (
        <div className="role-card-body">
          <p className="text-kumo-subtle">{ability}</p>
          {teammates.length > 0 && (
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm">
              <span>Evil team:</span>
              {teammates.map((t) => (
                <span key={t.id} className={`team-tag is-${t.roleType}`}>
                  <span className="team-tag-kind">{t.roleType === "demon" ? "Demon" : "Minion"}</span>
                  <ColoredText text={t.name} seats={seats} />
                </span>
              ))}
            </div>
          )}
          {bluffs.length > 0 && <p className="mt-1 text-sm">Bluffs: {bluffs.join(", ")}</p>}
        </div>
      )}
    </button>
  );
}
