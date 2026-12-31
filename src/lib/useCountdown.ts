import { useEffect, useState } from "react";
import type { PublicView } from "@/engine/types";

type Timer = PublicView["timer"];

// Counts down from the server's remaining time, so a wrong device clock can't skew it.
export function useCountdown(timer: Timer | undefined): number | null {
  const [sample, setSample] = useState({ timer, remaining: timer?.remainingMs ?? null });

  useEffect(() => {
    const start = timer?.remainingMs ?? null;
    setSample({ timer, remaining: start });
    if (start === null || timer?.paused) return;
    const receivedAt = performance.now();
    const interval = window.setInterval(() => {
      setSample({ timer, remaining: Math.max(0, start - (performance.now() - receivedAt)) });
    }, 250);
    return () => window.clearInterval(interval);
  }, [timer]);

  // A skip can change the deadline between renders. Never animate a new
  // schedule with the previous snapshot's remaining time.
  return sample.timer === timer ? sample.remaining : timer?.remainingMs ?? null;
}
