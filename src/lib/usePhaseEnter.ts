import { useEffect, useRef, useState } from "react";

const entered = new Set<string>();

export function usePhaseEnter(id: string): boolean {
  const [play, setPlay] = useState(() => !entered.has(id));
  const prevId = useRef(id);

  useEffect(() => {
    entered.add(id);
  }, [id]);

  useEffect(() => {
    if (prevId.current === id) return;
    prevId.current = id;
    entered.add(id);
    setPlay(true);
  }, [id]);

  useEffect(() => {
    if (!play) return;
    const timeout = window.setTimeout(() => setPlay(false), 720);
    return () => window.clearTimeout(timeout);
  }, [play, id]);

  return play;
}
