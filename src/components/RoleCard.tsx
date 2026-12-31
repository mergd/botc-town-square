import { useRef, useState, type PointerEvent } from "react";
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

  const isEvil = teammates.length > 0 || bluffs.length > 0;
  const pip = isEvil ? "❖" : "✦";

  return (
    <button
      type="button"
      data-role-card-slot
      className={`role-card role-card-physical${revealed ? " is-revealed" : " is-concealed"}`}
      aria-pressed={!hidden}
      aria-label={revealed ? `Your role: ${roleName}. Tap to tuck card away.` : `Your role card is face down. ${revealHint}`}
      onClick={() => {
        setPeeking(false);
        suppressPeek.current = true;
        onToggleHidden();
      }}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      <div className="role-card-inner">
        <div className="role-card-face role-card-facedown" aria-hidden={revealed}>
          <img src="/ui/card-back.webp" alt="" className="role-card-back-art" aria-hidden="true" />
          <div className="role-card-back-edge" aria-hidden="true" />
          {!alive && (
            <div className="role-card-back-lip">
              <Badge variant="neutral">{ghostVoteAvailable ? "Ghost vote" : "Dead"}</Badge>
            </div>
          )}
        </div>

        <div className={`role-card-face role-card-faceup${isEvil ? " is-evil" : ""}`} aria-hidden={!revealed}>
          <span className="rc-pip rc-pip-tl" aria-hidden="true">{pip}</span>
          <span className="rc-pip rc-pip-br" aria-hidden="true">{pip}</span>

          <div className="rc-card-body">
            <div className="rc-card-top">
              <RoleToken role={role} size="md" />
              <div className="min-w-0 flex-1 text-left">
                <div className="rc-card-title">{roleName}</div>
                {(!alive || masterName || grandchildName || twinName) && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {!alive && (
                      <Badge variant="neutral">{ghostVoteAvailable ? "Ghost vote" : "Dead"}</Badge>
                    )}
                    {masterName && <Badge variant="info">Master: {masterName}</Badge>}
                    {grandchildName && <Badge variant="info">Grandchild: {grandchildName}</Badge>}
                    {twinName && <Badge variant="error">Twin: {twinName}</Badge>}
                  </div>
                )}
              </div>
            </div>

            <div className="rc-card-rule" aria-hidden="true">
              <span />
              <i>{pip}</i>
              <span />
            </div>

            <p className="rc-card-ability">{ability}</p>

            {(teammates.length > 0 || bluffs.length > 0) && (
              <div className="rc-card-extras">
                {teammates.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="rc-extra-label">Evil team:</span>
                    {teammates.map((t) => (
                      <span key={t.id} className={`team-tag is-${t.roleType}`}>
                        <span className="team-tag-kind">{t.roleType === "demon" ? "Demon" : "Minion"}</span>
                        <ColoredText text={t.name} seats={seats} />
                      </span>
                    ))}
                  </div>
                )}
                {bluffs.length > 0 && (
                  <p className="text-xs">
                    <span className="rc-extra-label">Bluffs:</span> {bluffs.join(", ")}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}
