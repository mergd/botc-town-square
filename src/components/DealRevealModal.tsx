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

  return (
    <div
      className="deal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="New game dealt — reveal your character card"
    >
      <div className="deal-stage">
        <div className="deal-stack is-dealing">
          <div className="deal-ghost deal-ghost-1" aria-hidden="true" />
          <div className="deal-ghost deal-ghost-2" aria-hidden="true" />
          <div
            className={`deal-card ${flipped ? "is-flipped" : ""}`}
            role="button"
            tabIndex={0}
            aria-pressed={flipped}
            aria-label={flipped ? `You are ${roleName}. Tap to continue.` : "Tap to flip your new character card"}
            onClick={() => {
              if (!flipped) setFlipped(true);
              else onDone();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                if (!flipped) setFlipped(true);
                else onDone();
              }
            }}
          >
            <div className="deal-face deal-back">
              <img src="/ui/card-back.webp" alt="" className="deal-back-art" aria-hidden="true" />
              <div className="deal-back-scrim" aria-hidden="true" />
              <div className="deal-back-overlay">
                <div className="deal-wax-seal" aria-hidden="true">
                  <span>TS</span>
                </div>
                <div className="deal-back-kicker">New Game Dealt</div>
                <div className="deal-back-script">{scriptName}</div>
                <div className="deal-back-cta">Tap to break seal</div>
              </div>
            </div>

            <div className={`deal-face deal-front is-type-${roleType}`}>
              <div className="deal-front-type">{TYPE_LABEL[roleType]}</div>
              <div className="deal-front-center">
                <RoleToken role={role} size="lg" />
                <div className="deal-front-name">{roleName}</div>
                <p className="deal-front-ability">{ability}</p>
              </div>
              <div className="deal-front-foot">Tucks safely hidden into your top bar</div>
            </div>
          </div>
        </div>

        <div className="deal-actions">
          {flipped ? (
            <Button className="mobile-cta-btn w-full" variant="primary" size="lg" onClick={onDone}>
              Enter Town
            </Button>
          ) : (
            <Button className="mobile-action-btn w-full" variant="ghost" size="base" onClick={onDone}>
              Skip reveal (keep hidden)
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
