import { useEffect, useMemo, useRef } from "react";
import { Moon, Sun } from "@phosphor-icons/react";
import { ColoredText } from "@/components/ColoredText";
import type { JournalEntry } from "@/engine/types";
import { buildJournalFeed, periodKey, periodLabel } from "@/lib/journalPhase";

const NEAR_BOTTOM_PX = 64;

interface NamedSeat {
  name: string;
  seat?: number | null;
}

export function JournalFeed({
  entries,
  seats,
  emptyLabel = "No journal entries yet.",
}: {
  entries: JournalEntry[];
  seats: NamedSeat[];
  emptyLabel?: string;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);
  const lastId = entries.at(-1)?.id ?? "";
  const items = useMemo(() => buildJournalFeed(entries), [entries]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || !stickToBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [entries.length, lastId]);

  if (entries.length === 0) {
    return <p className="journal-feed-empty">{emptyLabel}</p>;
  }

  return (
    <div
      ref={scrollerRef}
      className="journal-feed"
      onScroll={() => {
        const el = scrollerRef.current;
        if (!el) return;
        const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
        stickToBottomRef.current = distance < NEAR_BOTTOM_PX;
      }}
    >
      {items.map((item) => {
        if (item.type === "divider") {
          const night = item.period.kind === "night";
          return (
            <div
              key={`phase-${periodKey(item.period)}`}
              className={`journal-phase is-${item.period.kind}`}
            >
              {item.period.kind === "setup" ? null : night ? (
                <Moon size={13} weight="fill" aria-hidden />
              ) : (
                <Sun size={13} weight="fill" aria-hidden />
              )}
              <span>{periodLabel(item.period)}</span>
            </div>
          );
        }

        const { group } = item;
        const latestId = lastId;
        return (
          <div
            key={group.id}
            className={`journal-group ${group.private ? "is-private" : "is-public"}`}
          >
            <div className="journal-speaker">
              {group.private ? "Storyteller · private" : "Town"}
            </div>
            {group.entries.map((entry, index) => (
              <div
                key={entry.id}
                className={[
                  "journal-bubble",
                  index === 0 ? "is-first" : "",
                  index === group.entries.length - 1 ? "is-last" : "",
                  entry.id === latestId ? "is-latest" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <ColoredText text={entry.text} seats={seats} />
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
