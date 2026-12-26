import { useEffect, useRef, useState } from "react";
import { Crosshair, ShieldSlash, Skull, Sparkle } from "@phosphor-icons/react";
import { RoleToken } from "@/components/RoleToken";
import type { SlayerShotEvent } from "@/engine/types";

const REVEAL_DELAY_MS = 1150;
const AUTO_DISMISS_MS = 4600;
const FRESH_WINDOW_MS = 12_000;

export function SlayerAnnouncement({
  shot,
}: {
  shot: SlayerShotEvent | null;
}) {
  const [active, setActive] = useState<SlayerShotEvent | null>(null);
  const [stage, setStage] = useState<"aim" | "impact">("aim");
  const seenId = useRef<string | null>(null);

  useEffect(() => {
    if (!shot) return;
    if (seenId.current === shot.id) return;
    const isInitialMount = seenId.current === null;
    seenId.current = shot.id;
    // Skip replaying an old shot on page reload, but always play fresh or live shots
    if (isInitialMount && Date.now() - shot.at > FRESH_WINDOW_MS) return;

    setActive(shot);
    setStage("aim");
    const impactTimer = window.setTimeout(() => setStage("impact"), REVEAL_DELAY_MS);
    const hideTimer = window.setTimeout(() => setActive(null), AUTO_DISMISS_MS);
    return () => {
      window.clearTimeout(impactTimer);
      window.clearTimeout(hideTimer);
    };
  }, [shot]);

  if (!active) return null;

  return (
    <div
      className={`slayer-overlay ${stage === "impact" ? (active.hit ? "is-hit" : "is-miss") : "is-aim"}`}
      role="alert"
      aria-live="assertive"
      onClick={() => setActive(null)}
    >
      <div className="slayer-card">
        <div className="slayer-eyebrow">
          <Crosshair size={16} weight="bold" aria-hidden />
          Slayer Shot
        </div>
        <div className="slayer-actors">
          <div className="slayer-actor">
            <RoleToken role="slayer" size="md" />
            <span className="slayer-actor-name">{active.shooterName}</span>
            <span className="slayer-actor-label">Claims Slayer</span>
          </div>
          <div className="slayer-trajectory" aria-hidden>
            <div className="slayer-track" />
            <div className="slayer-bolt" />
          </div>
          <div className={`slayer-actor slayer-target ${stage === "impact" ? "is-struck" : ""}`}>
            <div className="slayer-reticle">
              {stage === "impact" ? (
                active.hit ? (
                  <Skull size={34} weight="fill" />
                ) : (
                  <ShieldSlash size={34} weight="duotone" />
                )
              ) : (
                <Crosshair size={34} weight="bold" className="slayer-spin" />
              )}
            </div>
            <span className="slayer-actor-name">{active.targetName}</span>
            <span className="slayer-actor-label">Target</span>
          </div>
        </div>
        <div className="slayer-result">
          {stage === "aim" ? (
            <span className="slayer-result-aim">
              {active.shooterName} takes aim at {active.targetName}…
            </span>
          ) : active.hit ? (
            <span className="slayer-result-hit">
              <Sparkle size={18} weight="fill" aria-hidden />
              Direct hit — {active.targetName} dies!
            </span>
          ) : (
            <span className="slayer-result-miss">Nothing happens.</span>
          )}
        </div>
        <div className="slayer-dismiss">Tap anywhere to dismiss</div>
      </div>
    </div>
  );
}
