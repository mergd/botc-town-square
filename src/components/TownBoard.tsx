import type { ReactNode } from "react";
import { TownSquare } from "@/components/TownSquare";
import { TownSquareList } from "@/components/TownSquareList";
import { TownViewToggle } from "@/components/TownViewToggle";
import { useTownView } from "@/lib/useTownView";
import type { GrimoireSeat, PublicSeat } from "@/engine/types";

export function TownBoard({
  seats,
  highlightId,
  center,
  grimoire,
  selfId,
  showReady = false,
  selectableIds,
  selectedIds,
  onSeatClick,
}: {
  seats: PublicSeat[];
  highlightId?: string | null;
  center?: ReactNode;
  grimoire?: GrimoireSeat[] | null;
  selfId?: string | null;
  showReady?: boolean;
  selectableIds?: string[];
  selectedIds?: string[];
  onSeatClick?: (seatId: string) => void;
}) {
  const [mode, setMode] = useTownView(seats.length);

  return (
    <div className="town-board">
      <TownViewToggle mode={mode} onChange={setMode} />
      {mode === "list" ? (
        <TownSquareList
          seats={seats}
          highlightId={highlightId}
          grimoire={grimoire}
          selfId={selfId}
          showReady={showReady}
          selectableIds={selectableIds}
          selectedIds={selectedIds}
          onSeatClick={onSeatClick}
        />
      ) : (
        <TownSquare
          seats={seats}
          highlightId={highlightId}
          center={center}
          grimoire={grimoire}
          selfId={selfId}
          showReady={showReady}
          selectableIds={selectableIds}
          selectedIds={selectedIds}
          onSeatClick={onSeatClick}
        />
      )}
    </div>
  );
}
