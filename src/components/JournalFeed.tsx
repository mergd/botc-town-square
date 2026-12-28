import { useEffect, useMemo, useRef } from "react";
import { Moon, Sun } from "@phosphor-icons/react";
import { ColoredText } from "@/components/ColoredText";
import type { JournalEntry } from "@/engine/types";
import { buildJournalFeed, periodKey, periodLabel, type JournalPeriodKind } from "@/lib/journalPhase";

function PhaseIcon({ kind }: { kind: JournalPeriodKind }) {
  switch (kind) {
    case "setup":
      return null;
    case "night":
      return <Moon size={13} weight="fill" aria-hidden />;
    case "day":
      return <Sun size={13} weight="fill" aria-hidden />;
    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}

const NEAR_BOTTOM_PX = 64;

interface NamedSeat {
  name: string;
  seat?: number | null;
}

export function JournalFeed({
  entries,
  seats,
  hidden = false,
  onReveal,
  emptyLabel = "No journal entries yet.",
}: {
  entries: JournalEntry[];
  seats: NamedSeat[];
  hidden?: boolean;
  onReveal?: () => void;
  emptyLabel?: string;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);
  const visible = hidden ? entries.filter((entry) => !entry.private) : entries;
  const hiddenPrivateCount = hidden ? entries.filter((entry) => entry.private).length : 0;
  const concealedPrivate = hiddenPrivateCount > 0;
  const lastId = visible.at(-1)?.id ?? "";
  const items = useMemo(() => buildJournalFeed(visible), [visible]);

  const scrollToBottomIfStuck = () => {
    const el = scrollerRef.current;
    if (!el || !stickToBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  };

  useEffect(() => {
    scrollToBottomIfStuck();
  }, [visible.length, lastId, concealedPrivate]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => scrollToBottomIfStuck());
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="journal-shell">
      {concealedPrivate && (
        <div className="journal-concealed-bar" role="status">
          <span>
            {hiddenPrivateCount} private Storyteller {hiddenPrivateCount === 1 ? "note" : "notes"} hidden while your role is hidden.
          </span>
          {onReveal && (
            <button type="button" className="journal-concealed-btn" onClick={onReveal}>
              Show role
            </button>
          )}
        </div>
      )}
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
        {visible.length === 0 && !concealedPrivate && (
          <p className="journal-feed-empty">{emptyLabel}</p>
        )}
      {items.map((item) => {
        if (item.type === "divider") {
          return (
            <div
              key={`phase-${periodKey(item.period)}`}
              className={`journal-phase is-${item.period.kind}`}
            >
              <PhaseIcon kind={item.period.kind} />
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
    </div>
  );
}
