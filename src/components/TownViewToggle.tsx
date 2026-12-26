import { ListBullets, Table } from "@phosphor-icons/react";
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
        <Table size={16} weight={mode === "table" ? "fill" : "bold"} aria-hidden />
        Table
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={mode === "list"}
        className={mode === "list" ? "town-view-btn is-active" : "town-view-btn"}
        onClick={() => onChange("list")}
      >
        <ListBullets size={16} weight={mode === "list" ? "fill" : "bold"} aria-hidden />
        List
      </button>
    </div>
  );
}
