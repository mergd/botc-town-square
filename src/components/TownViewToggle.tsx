import { CirclesFour, ListBullets } from "@phosphor-icons/react";
import type { TownViewMode } from "@/lib/townView";

export function TownViewToggle({
  mode,
  onChange,
}: {
  mode: TownViewMode;
  onChange: (mode: TownViewMode) => void;
}) {
  return (
    <div className="town-view-toggle" role="radiogroup" aria-label="Town view">
      <button
        type="button"
        role="radio"
        aria-checked={mode === "table"}
        className={mode === "table" ? "town-view-btn is-active" : "town-view-btn"}
        onClick={() => onChange("table")}
      >
        <CirclesFour size={14} weight={mode === "table" ? "fill" : "regular"} aria-hidden />
        <span>Table</span>
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={mode === "list"}
        className={mode === "list" ? "town-view-btn is-active" : "town-view-btn"}
        onClick={() => onChange("list")}
      >
        <ListBullets size={14} weight={mode === "list" ? "bold" : "regular"} aria-hidden />
        <span>List</span>
      </button>
    </div>
  );
}
