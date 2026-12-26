import type { Phase, Winner } from "@/engine/types";

interface PhaseDialProps {
  phase: Phase;
  nightNumber: number;
  dayNumber: number;
  winner?: Winner | null;
  size?: "sm" | "lg";
}

function getPhaseMeta(phase: Phase, nightNumber: number, dayNumber: number, winner?: Winner | null) {
  switch (phase) {
    case "night":
      return {
        key: `night-${nightNumber}`,
        label: `Night ${nightNumber}`,
        mood: "night" as const,
        emblem: "/ui/moon-night.webp",
      };
    case "dawn":
      return {
        key: `dawn-${nightNumber}`,
        label: `Dawn · Night ${nightNumber}`,
        mood: "dawn" as const,
        emblem: "/ui/dawn-sun.svg",
      };
    case "execution":
      return {
        key: `exec-${dayNumber}`,
        label: `Day ${dayNumber} · Execution`,
        mood: "day" as const,
        emblem: "/ui/dawn-sun.svg",
      };
    case "gameover":
      return {
        key: `over-${winner ?? "end"}`,
        label: `${winner === "good" ? "Good" : "Evil"} wins`,
        mood: "day" as const,
        emblem: null,
      };
    default:
      return {
        key: `day-${dayNumber}`,
        label: `Day ${dayNumber}`,
        mood: "day" as const,
        emblem: "/ui/dawn-sun.svg",
      };
  }
}

export function PhaseDial({ phase, nightNumber, dayNumber, winner, size = "lg" }: PhaseDialProps) {
  const { key, label, mood, emblem } = getPhaseMeta(phase, nightNumber, dayNumber, winner);

  return (
    <div className={`phase-dial-window is-${size} is-${mood}`}>
      <div key={key} className={`phase-dial-wheel is-${mood}`}>
        {emblem && <img src={emblem} alt="" className="phase-emblem phase-dial-emblem" aria-hidden="true" />}
        <span className="phase-banner phase-dial-label">{label}</span>
      </div>
    </div>
  );
}
