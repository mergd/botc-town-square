import { useEffect, useRef, useState } from "react";
import { Crosshair, ShieldCheck, Skull, X } from "@phosphor-icons/react";
import { ColoredText } from "@/components/ColoredText";
import { RoleToken } from "@/components/RoleToken";
import type { PublicAnnouncement, PublicSeat } from "@/engine/types";

const AUTO_DISMISS_MS = 5200;
const FRESH_WINDOW_MS = 12_000;

function toneFor(kind: PublicAnnouncement["kind"]): "danger" | "gold" | "neutral" {
  switch (kind) {
    case "slayer-hit":
    case "virgin":
    case "witch":
    case "execution":
      return "danger";
    case "survived":
      return "gold";
    default:
      return "neutral";
  }
}

export function ActionToast({
  announcement,
  seats = [],
}: {
  announcement: PublicAnnouncement | null;
  seats?: PublicSeat[];
}) {
  const [active, setActive] = useState<PublicAnnouncement | null>(null);
  const seenId = useRef<string | null>(null);

  const announcementId = announcement?.id ?? null;
  useEffect(() => {
    if (!announcement) return;
    if (seenId.current === announcement.id) return;
    const isInitialMount = seenId.current === null;
    seenId.current = announcement.id;
    if (isInitialMount && Date.now() - announcement.at > FRESH_WINDOW_MS) return;
    setActive(announcement);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [announcementId]);

  const activeId = active?.id ?? null;
  useEffect(() => {
    if (!activeId) return;
    const timer = window.setTimeout(() => setActive(null), AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [activeId]);

  if (!active) return null;

  const tone = toneFor(active.kind);

  return (
    <div className="action-toast-wrap" role="status" aria-live="polite">
      <div
        key={active.id}
        className={`action-toast is-${tone}`}
        onClick={() => setActive(null)}
      >
        <div className="action-toast-icon">
          {active.role ? (
            <RoleToken role={active.role} size="sm" />
          ) : active.kind === "survived" ? (
            <ShieldCheck size={22} weight="fill" aria-hidden />
          ) : active.kind === "slayer-miss" ? (
            <Crosshair size={22} weight="bold" aria-hidden />
          ) : (
            <Skull size={22} weight="fill" aria-hidden />
          )}
        </div>
        <div className="action-toast-body">
          <div className="action-toast-title">{active.title}</div>
          <div className="action-toast-detail">
            <ColoredText text={active.detail} seats={seats} />
          </div>
        </div>
        <button
          type="button"
          className="action-toast-close"
          aria-label="Dismiss notification"
          onClick={(e) => {
            e.stopPropagation();
            setActive(null);
          }}
        >
          <X size={15} />
        </button>
        <div className="action-toast-bar" />
      </div>
    </div>
  );
}
