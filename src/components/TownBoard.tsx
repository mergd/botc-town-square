import { type VotePosition } from "./VoteHand";
import type { ReactNode } from "react";
import { TownSquare } from "@/components/TownSquare";
import { TownSquareList } from "@/components/TownSquareList";
import { TownViewToggle } from "@/components/TownViewToggle";
import { useTownView } from "@/lib/useTownView";
import type { GrimoireSeat, PublicSeat } from "@/engine/types";

export function TownBoard({
  seats,
  vote,
  highlightId,
  center,
  headerLeft,
  grimoire,
  selfId,
  showReady = false,
  selectedIds,
  selectableIds,
  onSelectSeat,
}: {
  seats: PublicSeat[];
  vote?: VotePosition;
  highlightId?: string | null;
  center?: ReactNode;
  headerLeft?: ReactNode;
  grimoire?: GrimoireSeat[] | null;
  selfId?: string | null;
  showReady?: boolean;
  selectedIds?: string[];
  selectableIds?: Set<string>;
  onSelectSeat?: (seatId: string) => void;
}) {
  const [mode, setMode] = useTownView(seats.length);

  return (
    <div className="town-board">
      {vote && (
        <div className="vote-turn-status" aria-live="polite">
          Counting {vote.playerId === selfId ? "your seat" : vote.name}
          <span aria-hidden> · {Math.ceil(vote.leftMs / 1000)}s</span>
        </div>
      )}
      <div className={`town-board-bar${headerLeft ? "" : " is-end"}`}>
        {headerLeft && <div className="town-board-bar-left">{headerLeft}</div>}
        <TownViewToggle mode={mode} onChange={setMode} />
      </div>
      {mode === "list" ? (
        <TownSquareList
          vote={vote}
          seats={seats}
          highlightId={highlightId}
          grimoire={grimoire}
          selfId={selfId}
          showReady={showReady}
          selectedIds={selectedIds}
          selectableIds={selectableIds}
          onSelectSeat={onSelectSeat}
        />
      ) : (
        <TownSquare
          vote={vote}
          seats={seats}
          highlightId={highlightId}
          center={center}
          grimoire={grimoire}
          selfId={selfId}
          showReady={showReady}
          selectedIds={selectedIds}
          selectableIds={selectableIds}
          onSelectSeat={onSelectSeat}
        />
      )}
    </div>
  );
}
