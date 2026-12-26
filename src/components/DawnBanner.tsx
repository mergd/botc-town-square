import { usePhaseEnter } from "@/lib/usePhaseEnter";

export function DawnBanner({ nightNumber, cycleId }: { nightNumber: number; cycleId?: number | string | null }) {
  const entering = usePhaseEnter(`${cycleId ?? "game"}:dawn-banner-${nightNumber}`);

  return (
    <div className={`dawn-banner${entering ? " is-entering" : ""}`} role="status">
      <img src="/ui/dawn-sun.svg" alt="" className="phase-emblem" aria-hidden="true" />
      <span>Night complete — look up</span>
    </div>
  );
}
