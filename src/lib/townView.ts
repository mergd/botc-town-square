export type TownViewMode = "table" | "list";

const STORAGE_KEY = "ts:town-view";

export function loadTownView(): TownViewMode | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === "table" || value === "list" ? value : null;
  } catch {
    return null;
  }
}

export function saveTownView(mode: TownViewMode) {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Ignore storage restrictions
  }
}

export function defaultTownView(seatCount: number, narrow: boolean): TownViewMode {
  if (narrow || seatCount >= 10) return "list";
  return "table";
}
