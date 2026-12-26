import { useRef, useState } from "react";
import { updateLobby, type LobbySeat, type RoomPayload } from "@/lib/api";

function arrange(seats: LobbySeat[], order: string[] | null): LobbySeat[] {
  if (!order) return seats;
  const rank = new Map(order.map((id, index) => [id, index]));
  return [...seats].sort((a, b) => (rank.get(a.id) ?? seats.length) - (rank.get(b.id) ?? seats.length));
}

// The local order wins until every queued move is saved, so broadcasts of
// earlier moves can't make seats jump back during quick taps.
export function useSeatOrder(
  code: string,
  hostToken: string | null,
  serverSeats: LobbySeat[],
  onSaved: (payload: RoomPayload) => void,
  onError: (error: unknown) => void,
) {
  const [order, setOrder] = useState<string[] | null>(null);
  const latest = useRef<string[] | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const seats = arrange(serverSeats, order);

  const commitOrder = (next: string[]) => {
    if (!hostToken) return;
    latest.current = next;
    setOrder(next);

    const settle = () => {
      if (latest.current !== next) return;
      latest.current = null;
      setOrder(null);
    };
    queue.current = queue.current.then(async () => {
      if (latest.current !== next) return;
      try {
        onSaved(await updateLobby(code, hostToken, { order: next }));
      } catch (error) {
        onError(error);
      }
      settle();
    });
  };

  const move = (id: string, dir: -1 | 1) => {
    if (!hostToken) return;
    const next = arrange(serverSeats, latest.current).map((seat) => seat.id);
    const from = next.indexOf(id);
    const to = from + dir;
    if (from < 0 || to < 0 || to >= next.length) return;
    [next[from], next[to]] = [next[to]!, next[from]!];
    commitOrder(next);
  };

  const reorder = (nextIds: string[]) => {
    const currentIds = arrange(serverSeats, latest.current).map((seat) => seat.id);
    if (
      nextIds.length === currentIds.length &&
      nextIds.every((id, index) => id === currentIds[index])
    ) {
      return;
    }
    commitOrder(nextIds);
  };

  return { seats, move, reorder };
}
