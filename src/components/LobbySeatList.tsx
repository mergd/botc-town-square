import { useEffect, useMemo, useRef, useState } from "react";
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
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOrder, setDragOrder] = useState<string[] | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [savingRename, setSavingRename] = useState(false);

  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragOrderRef = useRef<string[] | null>(null);
  const dragIdRef = useRef<string | null>(null);

  const visibleSeats = useMemo(() => {
    if (!dragOrder) return seats;
    const rank = new Map(dragOrder.map((id, i) => [id, i]));
    return [...seats].sort((a, b) => (rank.get(a.id) ?? seats.length) - (rank.get(b.id) ?? seats.length));
  }, [seats, dragOrder]);

  useEffect(() => {
    if (!dragId) return;

    const handlePointerMove = (event: PointerEvent) => {
      const activeId = dragIdRef.current;
      const currentOrder = dragOrderRef.current;
      if (!activeId || !currentOrder) return;

      const pointerY = event.clientY;
      const otherIds = currentOrder.filter((id) => id !== activeId);
      let insertIndex = otherIds.length;
      for (let i = 0; i < otherIds.length; i += 1) {
        const el = rowRefs.current.get(otherIds[i]!);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (pointerY < rect.top + rect.height / 2) {
          insertIndex = i;
          break;
        }
      }

      const nextOrder = [...otherIds];
      nextOrder.splice(insertIndex, 0, activeId);
      if (nextOrder.some((id, idx) => id !== currentOrder[idx])) {
        dragOrderRef.current = nextOrder;
        setDragOrder(nextOrder);
      }
    };

    const finishDrag = () => {
      const finalOrder = dragOrderRef.current;
      dragIdRef.current = null;
      dragOrderRef.current = null;
      setDragId(null);
      setDragOrder(null);
      if (finalOrder) onReorder(finalOrder);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", finishDrag);
      window.removeEventListener("pointercancel", finishDrag);
    };
  }, [dragId, onReorder]);

  const startDrag = (id: string, event: React.PointerEvent) => {
    if (editingId) return;
    event.preventDefault();
    const initialOrder = seats.map((s) => s.id);
    dragIdRef.current = id;
    dragOrderRef.current = initialOrder;
    setDragId(id);
    setDragOrder(initialOrder);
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
    <div className="host-seat-scroll flex flex-col gap-2">
      {visibleSeats.map((seat, index) => {
        const isEditing = editingId === seat.id;
        const isDragging = dragId === seat.id;
        const isDesignated = designatedHostId === seat.id;
        return (
          <div
            key={seat.id}
            ref={(el) => {
              if (el) rowRefs.current.set(seat.id, el);
              else rowRefs.current.delete(seat.id);
            }}
            className={`touch-row seat-order-row flex items-center justify-between gap-2 rounded-xl bg-kumo-tint px-2.5 py-2 ${isDragging ? "is-dragging" : ""}`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <button
                type="button"
                className="drag-handle"
                aria-label={`Drag to reorder ${seat.name}`}
                onPointerDown={(e) => startDrag(seat.id, e)}
              >
                <DotsSixVertical size={22} weight="bold" aria-hidden />
              </button>
              {isEditing ? (
                <form
                  className="flex min-w-0 flex-1 items-center gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitEdit(seat);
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
                    onChange={(e) => setDraftName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") cancelEdit();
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
                    onClick={cancelEdit}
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
                      onDoubleClick={() => beginEdit(seat)}
                    >
                      {seat.name}
                      {selfId === seat.id ? " (you)" : ""}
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
                  onClick={() => beginEdit(seat)}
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
                    <DropdownMenu.Item onClick={() => beginEdit(seat)}>Rename</DropdownMenu.Item>
                    <DropdownMenu.Item onClick={() => onMove(seat.id, -1)}>Move up</DropdownMenu.Item>
                    <DropdownMenu.Item onClick={() => onMove(seat.id, 1)}>Move down</DropdownMenu.Item>
                    <DropdownMenu.Item onClick={() => onKick(seat.id)}>Kick</DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu>
              </div>
            )}
          </div>
        );
      })}
      {visibleSeats.length === 0 && <p className="text-kumo-subtle">Waiting for players to join.</p>}
    </div>
  );
}
