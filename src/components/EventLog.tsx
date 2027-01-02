import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ChatCircle,
  Crosshair,
  Crown,
  Gavel,
  Hand,
  Moon,
  Skull,
  Sun,
} from "@phosphor-icons/react";
import { ColoredText } from "@/components/ColoredText";
import type { PublicLogEntry, PublicLogKind } from "@/engine/types";

function inferKind(entry: PublicLogEntry): PublicLogKind {
  if (entry.kind) return entry.kind;
  const text = entry.text.toLowerCase();
  if (text.includes("slayer")) return "slayer";
  if (text.includes("wins.")) return "win";
  if (text.includes("executed")) return "execution";
  if (text.includes("died in the night")) return "death";
  if (text.includes("nominates ")) return "nomination";
  if (text.includes("votes") || text.includes("tied the vote") || text.includes("on the block")) return "vote";
  return "phase";
}

function phaseChip(entry: PublicLogEntry): string {
  if (entry.day > 0 && entry.day >= entry.night) return `D${entry.day}`;
  if (entry.night > 0) return `N${entry.night}`;
  return "Start";
}

function LogIcon({ kind, text }: { kind: PublicLogKind; text: string }) {
  switch (kind) {
    case "chat":
      return <ChatCircle size={15} weight="fill" aria-hidden />;
    case "slayer":
      return <Crosshair size={15} weight="bold" aria-hidden />;
    case "death":
    case "execution":
      return <Skull size={15} weight="fill" aria-hidden />;
    case "nomination":
      return <Hand size={15} weight="bold" aria-hidden />;
    case "vote":
      return <Gavel size={15} weight="bold" aria-hidden />;
    case "exile":
      return <Gavel size={15} weight="bold" aria-hidden />;
    case "win":
      return <Crown size={15} weight="fill" aria-hidden />;
    case "phase":
      return text.toLowerCase().includes("night") ? (
        <Moon size={15} weight="fill" aria-hidden />
      ) : (
        <Sun size={15} weight="fill" aria-hidden />
      );
    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}

function useLatestEnter(latestId: string | null): boolean {
  const seen = useRef<string | null>(null);
  const [play, setPlay] = useState(false);

  useEffect(() => {
    if (latestId === null) return;
    if (seen.current === null) {
      seen.current = latestId;
      return;
    }
    if (seen.current !== latestId) {
      seen.current = latestId;
      setPlay(true);
    }
  }, [latestId]);

  useEffect(() => {
    if (!play) return;
    const timeout = window.setTimeout(() => setPlay(false), 280);
    return () => window.clearTimeout(timeout);
  }, [play]);

  return play;
}

function phaseDividerLabel(entry: PublicLogEntry): string {
  if (entry.day > 0 && entry.day >= entry.night) return `Day ${entry.day}`;
  if (entry.night > 0) return `Night ${entry.night}`;
  return "";
}

export function EventLog({
  entries,
  maxHeightClass = "log-scroll",
  seats = [],
  variant = "card",
}: {
  entries: PublicLogEntry[];
  seats?: { name: string; seat?: number | null }[];
  maxHeightClass?: string;
  variant?: "card" | "stream";
}) {
  const listRef = useRef<HTMLOListElement | null>(null);
  const latestId = entries.at(-1)?.id ?? null;
  const animateLatest = useLatestEnter(latestId);

  useEffect(() => {
    if (variant !== "stream") return;
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [entries.length, variant]);

  if (entries.length === 0) {
    return (
      <p className={variant === "stream" ? "tv-chat-empty" : "text-sm text-kumo-subtle"}>
        Waiting for town events…
      </p>
    );
  }

  if (variant === "stream") {
    const lastIdx = entries.length - 1;
    let lastDivider = "";
    const items: ReactNode[] = [];
    for (let idx = 0; idx < entries.length; idx++) {
      const entry = entries[idx];
      const divider = phaseDividerLabel(entry);
      if (divider && divider !== lastDivider) {
        lastDivider = divider;
        items.push(
          <li key={`div-${entry.id}`} className="tv-chat-divider" aria-hidden="true">
            <span>{divider}</span>
          </li>,
        );
      }
      const kind = inferKind(entry);
      const age = lastIdx - idx;
      items.push(
        <li
          key={entry.id}
          className={`tv-chat-msg is-${kind} ${age === 0 && animateLatest ? "is-latest" : age > 8 ? "is-older" : ""}`}
        >
          <span className="tv-chat-icon">
            <LogIcon kind={kind} text={entry.text} />
          </span>
          <span className="tv-chat-text">
            <ColoredText text={entry.text} seats={seats} />
          </span>
        </li>,
      );
    }
    return (
      <ol ref={listRef} className="tv-chat-list">
        {items}
      </ol>
    );
  }

  const ordered = [...entries].reverse();
  return (
    <ol className={`event-log ${maxHeightClass}`}>
      {ordered.map((entry, idx) => {
        const kind = inferKind(entry);
        return (
          <li
            key={entry.id}
            className={`event-log-item is-${kind} ${idx === 0 && animateLatest ? "is-latest" : ""}`}
          >
            <span className="event-log-icon">
              <LogIcon kind={kind} text={entry.text} />
            </span>
            <span className="event-log-text"><ColoredText text={entry.text} seats={seats} /></span>
            <span className="event-log-phase">{phaseChip(entry)}</span>
          </li>
        );
      })}
    </ol>
  );
}
