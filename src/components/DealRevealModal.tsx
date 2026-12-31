import { useRef, useState, type CSSProperties } from "react";
import { Button } from "@fldr/ui";
import { RoleToken } from "@/components/RoleToken";
import type { RoleId, RoleType } from "@/engine/types";

const TYPE_LABEL: Record<RoleType, string> = {
  townsfolk: "Townsfolk",
  outsider: "Outsider",
  minion: "Minion",
  demon: "Demon",
  traveller: "Traveller",
};

export function DealRevealModal({
  scriptName,
  role,
  roleName,
  roleType,
  ability,
  onDone,
}: {
  scriptName: string;
  role: RoleId;
  roleName: string;
  roleType: RoleType;
  ability: string;
  onDone: () => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const [tuckStyle, setTuckStyle] = useState<CSSProperties | null>(null);
  const cardWrapRef = useRef<HTMLDivElement>(null);
  const isEvil = roleType === "demon" || roleType === "minion";
  const pip = isEvil ? "❖" : "✦";
  const tucking = tuckStyle !== null;

  const triggerTuck = () => {
    if (tucking) return;
    const wrap = cardWrapRef.current;
    const slot = document.querySelector("[data-role-card-slot]");
    if (wrap && slot) {
      const from = wrap.getBoundingClientRect();
      const to = slot.getBoundingClientRect();
      // Align the bottom edge of the dealt card with the bottom edge of the tucked RoleCard slot
      const dx = to.left + to.width / 2 - (from.left + from.width / 2);
      const dy = to.bottom - from.bottom;
      const sx = Math.min(1.4, Math.max(0.75, to.width / from.width));
      setTuckStyle({
        transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scaleX(${sx.toFixed(3)}) rotate(0deg)`,
      });
    } else {
      setTuckStyle({ transform: "translateY(calc(-50vh - 96px)) rotate(0deg)" });
    }
    setFlipped(false);
    window.setTimeout(onDone, 440);
  };

  const handleCardActivate = () => {
    if (tucking) return;
    if (!flipped) setFlipped(true);
    else triggerTuck();
  };

  return (
    <div
      className={`deal-backdrop${tucking ? " is-tucking" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="New game dealt — flip your character card"
    >
      <div className="deal-stage">
        <div
          ref={cardWrapRef}
          className={`deal-slip-wrap${tucking ? " is-tucking" : ""}`}
          style={tuckStyle ?? undefined}
        >
          <div
            className={`deal-card ${flipped ? "is-flipped" : ""}`}
            role="button"
            tabIndex={0}
            aria-pressed={flipped}
            aria-label={flipped ? `You are ${roleName}. Tap to continue.` : "Tap card to flip"}
            onClick={handleCardActivate}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleCardActivate();
              }
            }}
          >
            <div className="deal-face deal-back">
              <img src="/ui/card-back.webp" alt="" className="deal-back-art" aria-hidden="true" />
            </div>

            <div className={`deal-face deal-front is-type-${roleType}`}>
              <span className="deal-corner deal-corner-tl" aria-hidden="true">{pip}</span>
              <span className="deal-corner deal-corner-br" aria-hidden="true">{pip}</span>
              <div className="deal-front-type">{TYPE_LABEL[roleType]}</div>
              <div className="deal-front-center">
                <RoleToken role={role} size="lg" />
                <div className="deal-front-name">{roleName}</div>
                <p className="deal-front-ability">{ability}</p>
              </div>
              <div className="deal-front-foot">{scriptName}</div>
            </div>
          </div>
        </div>

        <div className={`deal-actions${tucking ? " is-tucking" : ""}`}>
          {flipped ? (
            <Button className="mobile-cta-btn w-full" variant="primary" size="lg" onClick={triggerTuck}>
              Continue
            </Button>
          ) : (
            <div className="deal-hint-row">
              <span className="deal-hint-text">Tap card to flip</span>
              <button type="button" className="deal-skip-link" onClick={triggerTuck}>
                Keep hidden
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
