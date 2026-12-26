import { useEffect, useRef, useState } from "react";
import { Crosshair, ShieldSlash, Skull, Sparkle, X } from "@phosphor-icons/react";
import { RoleToken } from "@/components/RoleToken";
import { seatColor } from "@/lib/playerColor";
import type { PublicSeat, SlayerShotEvent } from "@/engine/types";

const REVEAL_DELAY_MS = 1050;
const AUTO_DISMISS_MS = 4600;
const FRESH_WINDOW_MS = 12_000;

export function SlayerAnnouncement({
  shot,
  seats,
}: {
  shot: SlayerShotEvent | null;
  seats?: PublicSeat[];
}) {
  const [active, setActive] = useState<SlayerShotEvent | null>(null);
  const [stage, setStage] = useState<"aim" | "impact">("aim");
  const seenId = useRef<string | null>(null);

  // Detect a new shot by id only. The shot object gets a new reference on every
  // room refresh, so the timers must not live in this effect's cleanup.
  const shotId = shot?.id ?? null;
  useEffect(() => {
    if (!shot) return;
    if (seenId.current === shot.id) return;
    const isInitialMount = seenId.current === null;
    seenId.current = shot.id;
    if (isInitialMount && Date.now() - shot.at > FRESH_WINDOW_MS) return;
    setActive(shot);
    setStage("aim");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shotId]);

  const activeId = active?.id ?? null;
  useEffect(() => {
    if (!activeId) return;
    const impactTimer = window.setTimeout(() => setStage("impact"), REVEAL_DELAY_MS);
    const hideTimer = window.setTimeout(() => setActive(null), AUTO_DISMISS_MS);
    return () => {
      window.clearTimeout(impactTimer);
      window.clearTimeout(hideTimer);
    };
  }, [activeId]);

  if (!active) return null;

  const shooterSeat = seats?.find((s) => s.id === active.shooterId);
  const targetSeat = seats?.find((s) => s.id === active.targetId);
  const shooterColor = seatColor(shooterSeat?.seat ?? 0);
  const targetColor = seatColor(targetSeat?.seat ?? 3);

  return (
    <div
      className={`slayer-overlay ${stage === "impact" ? (active.hit ? "is-hit" : "is-miss") : "is-aim"}`}
      role="alert"
      aria-live="assertive"
      onClick={() => setActive(null)}
    >
      <div className="slayer-card" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="slayer-close"
          aria-label="Close announcement"
          onClick={() => setActive(null)}
        >
          <X size={16} />
        </button>

        <div className="slayer-eyebrow">
          <Crosshair size={14} weight="bold" aria-hidden />
          Public Slayer Shot
        </div>

        <div className="slayer-actors">
          <div className="slayer-actor">
            <div className="slayer-avatar-wrap">
              <RoleToken role="slayer" size="md" />
            </div>
            <span className="slayer-actor-name" style={{ color: shooterColor.fg }}>
              {active.shooterName}
            </span>
            <span className="slayer-actor-label">Slayer claim</span>
          </div>

          <div className="slayer-trajectory" aria-hidden>
            <div className="slayer-track" />
            <div className="slayer-bolt" />
          </div>

          <div className={`slayer-actor slayer-target ${stage === "impact" ? "is-struck" : ""}`}>
            <div
              className="slayer-reticle"
              style={
                stage === "aim"
                  ? { borderColor: targetColor.border, backgroundColor: targetColor.bg, color: targetColor.fg }
                  : undefined
              }
            >
              {stage === "impact" ? (
                active.hit ? (
                  <Skull size={30} weight="fill" />
                ) : (
                  <ShieldSlash size={30} weight="duotone" />
                )
              ) : (
                <Crosshair size={30} weight="bold" className="slayer-spin" />
              )}
            </div>
            <span className="slayer-actor-name" style={{ color: targetColor.fg }}>
              {active.targetName}
            </span>
            <span className="slayer-actor-label">Target</span>
          </div>
        </div>

        <div className="slayer-result">
          {stage === "aim" ? (
            <span className="slayer-result-aim">
              Taking aim at <strong>{active.targetName}</strong>…
            </span>
          ) : active.hit ? (
            <span className="slayer-result-hit">
              <Sparkle size={18} weight="fill" aria-hidden />
              Direct hit — {active.targetName} is dead!
            </span>
          ) : (
            <span className="slayer-result-miss">
              The shot misses — nothing happens.
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
