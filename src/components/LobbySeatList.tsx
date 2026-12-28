import { useMemo, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check, Crown, DotsSixVertical, PencilSimple, X } from "@phosphor-icons/react";
import { Badge, Button, DropdownMenu } from "@fldr/ui";
import { seatColor } from "@/lib/playerColor";
import type { LobbySeat } from "@/lib/api";

export function LobbySeatList({
  seats,
  designatedHostId,
  selfId,
  onMove,
  onReorder,
  onRename,
  onKick,
  onSetDesignatedHost,
}: {
  seats: LobbySeat[];
  designatedHostId: string | null;
  selfId?: string | null;
  onMove: (id: string, dir: -1 | 1) => void;
  onReorder: (order: string[]) => void;
  onRename: (playerId: string, name: string) => Promise<void>;
  onKick: (playerId: string) => void;
  onSetDesignatedHost: (playerId: string | null) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [savingRename, setSavingRename] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const seatIds = useMemo(() => seats.map((s) => s.id), [seats]);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = seatIds.indexOf(String(active.id));
    const newIndex = seatIds.indexOf(String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;
    onReorder(arrayMove(seatIds, oldIndex, newIndex));
  };

  const beginEdit = (seat: LobbySeat) => {
    setEditingId(seat.id);
    setDraftName(seat.name);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraftName("");
  };

  const submitEdit = async (seat: LobbySeat) => {
    const trimmed = draftName.trim();
    if (!trimmed || trimmed === seat.name) {
      cancelEdit();
      return;
    }
    setSavingRename(true);
    try {
      await onRename(seat.id, trimmed);
      cancelEdit();
    } catch {
      // Keep editor open so host can correct duplicate/invalid name
    } finally {
      setSavingRename(false);
    }
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={seatIds} strategy={verticalListSortingStrategy}>
        <div className="host-seat-scroll flex flex-col gap-2">
          {seats.map((seat, index) => (
            <SortableSeatRow
              key={seat.id}
              seat={seat}
              index={index}
              isEditing={editingId === seat.id}
              anyEditing={Boolean(editingId)}
              isDesignated={designatedHostId === seat.id}
              isSelf={selfId === seat.id}
              draftName={draftName}
              savingRename={savingRename}
              onDraftChange={setDraftName}
              onBeginEdit={() => beginEdit(seat)}
              onCancelEdit={cancelEdit}
              onSubmitEdit={() => void submitEdit(seat)}
              onMove={onMove}
              onKick={onKick}
              onSetDesignatedHost={onSetDesignatedHost}
            />
          ))}
          {seats.length === 0 && <p className="text-kumo-subtle">Waiting for players to join.</p>}
        </div>
      </SortableContext>
    </DndContext>
  );
}

function SortableSeatRow({
  seat,
  index,
  isEditing,
  anyEditing,
  isDesignated,
  isSelf,
  draftName,
  savingRename,
  onDraftChange,
  onBeginEdit,
  onCancelEdit,
  onSubmitEdit,
  onMove,
  onKick,
  onSetDesignatedHost,
}: {
  seat: LobbySeat;
  index: number;
  isEditing: boolean;
  anyEditing: boolean;
  isDesignated: boolean;
  isSelf: boolean;
  draftName: string;
  savingRename: boolean;
  onDraftChange: (value: string) => void;
  onBeginEdit: () => void;
  onCancelEdit: () => void;
  onSubmitEdit: () => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onKick: (playerId: string) => void;
  onSetDesignatedHost: (playerId: string | null) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: seat.id,
    disabled: anyEditing,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`touch-row seat-order-row flex items-center justify-between gap-2 rounded-xl bg-kumo-tint px-2.5 py-2 ${isDragging ? "is-dragging" : ""}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <button
          type="button"
          className="drag-handle"
          aria-label={`Drag to reorder ${seat.name}`}
          {...attributes}
          {...listeners}
        >
          <DotsSixVertical size={22} weight="bold" aria-hidden />
        </button>
        {isEditing ? (
          <form
            className="flex min-w-0 flex-1 items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              onSubmitEdit();
            }}
          >
            <input
              type="text"
              className="rename-input"
              value={draftName}
              maxLength={20}
              autoFocus
              disabled={savingRename}
              aria-label={`New name for ${seat.name}`}
              onChange={(e) => onDraftChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") onCancelEdit();
              }}
            />
            <Button
              type="submit"
              className="mobile-icon-btn"
              size="sm"
              variant="primary"
              loading={savingRename}
              aria-label="Save name"
            >
              <Check size={16} />
            </Button>
            <Button
              type="button"
              className="mobile-icon-btn"
              size="sm"
              variant="secondary"
              onClick={onCancelEdit}
              aria-label="Cancel rename"
            >
              <X size={16} />
            </Button>
          </form>
        ) : (
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="truncate font-semibold"
                style={{ color: seatColor(index).fg }}
                onDoubleClick={onBeginEdit}
              >
                {seat.name}
                {isSelf ? " (you)" : ""}
              </span>
              {isDesignated && (
                <Badge variant="info">
                  <Crown size={12} weight="fill" aria-hidden />
                  Host
                </Badge>
              )}
              {seat.isBot && <Badge variant="neutral">Bot</Badge>}
              {!seat.connected && <Badge variant="neutral">Away</Badge>}
            </div>
            <div className="text-xs text-kumo-subtle">Seat {index + 1}</div>
          </div>
        )}
      </div>
      {!isEditing && (
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            className={`mobile-icon-btn ${isDesignated ? "host-crown-active" : ""}`}
            size="sm"
            variant={isDesignated ? "primary" : "secondary"}
            aria-pressed={isDesignated}
            aria-label={isDesignated ? `Remove ${seat.name} as mobile host` : `Make ${seat.name} mobile host`}
            title={isDesignated ? "Remove mobile host" : "Make mobile host"}
            onClick={() => onSetDesignatedHost(isDesignated ? null : seat.id)}
          >
            <Crown size={16} weight={isDesignated ? "fill" : "regular"} />
          </Button>
          <Button
            className="mobile-icon-btn"
            size="sm"
            variant="secondary"
            aria-label={`Rename ${seat.name}`}
            onClick={onBeginEdit}
          >
            <PencilSimple size={16} />
          </Button>
          <DropdownMenu>
            <DropdownMenu.Trigger
              render={<Button className="mobile-icon-btn" size="sm" variant="secondary">Seat</Button>}
            />
            <DropdownMenu.Content align="end" collisionPadding={16}>
              <DropdownMenu.Item onClick={() => onSetDesignatedHost(isDesignated ? null : seat.id)}>
                {isDesignated ? "Remove mobile host" : "Make mobile host"}
              </DropdownMenu.Item>
              <DropdownMenu.Item onClick={onBeginEdit}>Rename</DropdownMenu.Item>
              <DropdownMenu.Item onClick={() => onMove(seat.id, -1)}>Move up</DropdownMenu.Item>
              <DropdownMenu.Item onClick={() => onMove(seat.id, 1)}>Move down</DropdownMenu.Item>
              <DropdownMenu.Item onClick={() => onKick(seat.id)}>Kick</DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu>
        </div>
      )}
    </div>
  );
}
