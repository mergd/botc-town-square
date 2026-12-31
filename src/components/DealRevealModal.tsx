import { useState } from "react";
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
  const [tucking, setTucking] = useState(false);
  const isEvil = roleType === "demon" || roleType === "minion";
  const pip = isEvil ? "❖" : "✦";

  const triggerTuck = () => {
    if (tucking) return;
    setTucking(true);
    setFlipped(false);
    window.setTimeout(onDone, 400);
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
        <div className={`deal-slip-wrap${tucking ? " is-tucking" : ""}`}>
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
