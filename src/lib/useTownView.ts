import { useState } from "react";
import { useIsDesktop } from "@/lib/useCoarsePointer";
import {
  defaultTownView,
  loadTownView,
  saveTownView,
  type TownViewMode,
} from "@/lib/townView";

export function useTownView(seatCount: number): [TownViewMode, (mode: TownViewMode) => void] {
  const isDesktop = useIsDesktop();
  const [saved, setSaved] = useState<TownViewMode | null>(() => loadTownView());
  const mode = saved ?? defaultTownView(seatCount, !isDesktop);

  const setMode = (next: TownViewMode) => {
    setSaved(next);
    saveTownView(next);
  };

  return [mode, setMode];
}
