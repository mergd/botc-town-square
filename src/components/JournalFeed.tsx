import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChatCircle,
  Crosshair,
  Crown,
  Eye,
  Gavel,
  Hand,
  Moon,
  PaperPlaneRight,
  Skull,
  Sun,
} from "@phosphor-icons/react";
import { ColoredText } from "@/components/ColoredText";
import type { JournalEntry } from "@/engine/types";
import { buildJournalFeed, periodKey, periodLabel } from "@/lib/journalPhase";

type FeedKind = "phase" | "death" | "execution" | "nomination" | "vote" | "slayer" | "win" | "private" | "chat";

function inferEntryKind(entry: JournalEntry): FeedKind {
  if (entry.private) return "private";
  if (/^[^:]{1,24}: /.test(entry.text)) return "chat";
  const text = entry.text.toLowerCase();
  if (text.includes("slayer")) return "slayer";
  if (text.includes("wins.")) return "win";
  if (text.includes("executed")) return "execution";
  if (text.includes("died in the night")) return "death";
  if (text.includes("nominates ")) return "nomination";
  if (text.includes("votes") || text.includes("tied the vote") || text.includes("on the block")) return "vote";
  return "phase";
}

function EntryIcon({ kind, text }: { kind: FeedKind; text: string }) {
  switch (kind) {
    case "chat":
      return <ChatCircle size={15} weight="fill" aria-hidden />;
    case "private":
      return <Eye size={15} weight="fill" aria-hidden />;
    case "slayer":
      return <Crosshair size={15} weight="bold" aria-hidden />;
    case "death":
    case "execution":
      return <Skull size={15} weight="fill" aria-hidden />;
    case "nomination":
      return <Hand size={15} weight="bold" aria-hidden />;
    case "vote":
      return <Gavel size={15} weight="bold" aria-hidden />;
    case "win":
      return <Crown size={15} weight="fill" aria-hidden />;
    case "phase":
      return text.toLowerCase().includes("night") ? (
        <Moon size={15} weight="fill" aria-hidden />
      ) : (
        <Sun size={15} weight="fill" aria-hidden />
      );
  }
}

const NEAR_BOTTOM_PX = 64;

interface NamedSeat {
  name: string;
  seat?: number | null;
}

export function formatTypingLine(names: string[]): string | null {
  if (names.length === 0) return null;
  if (names.length === 1) return `${names[0]} is typing`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing`;
  return `${names[0]} and ${names.length - 1} others are typing`;
}

export function JournalFeed({
  entries,
  seats,
  roleNames = [],
  hidden = false,
  onReveal,
  onSendChat,
  typingNames = [],
  onTypingChange,
  emptyLabel = "No journal entries yet.",
}: {
  entries: JournalEntry[];
  seats: NamedSeat[];
  roleNames?: string[];
  hidden?: boolean;
  onReveal?: () => void;
  onSendChat?: (text: string) => Promise<void>;
  typingNames?: string[];
  onTypingChange?: (typing: boolean) => void;
  emptyLabel?: string;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const stickToBottomRef = useRef(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const lastTypingSentAt = useRef(0);
  const typingStopTimer = useRef<number | null>(null);
  const visible = hidden ? entries.filter((entry) => !entry.private) : entries;
  const hiddenPrivateCount = hidden ? entries.filter((entry) => entry.private).length : 0;
  const concealedPrivate = hiddenPrivateCount > 0;
  const lastId = visible.at(-1)?.id ?? "";
  const items = useMemo(() => buildJournalFeed(visible), [visible]);
  const typingLine = formatTypingLine(typingNames);

  const notifyTyping = (active: boolean) => {
    if (!onTypingChange) return;
    if (typingStopTimer.current !== null) {
      window.clearTimeout(typingStopTimer.current);
      typingStopTimer.current = null;
    }
    if (!active) {
      if (lastTypingSentAt.current > 0) {
        lastTypingSentAt.current = 0;
        onTypingChange(false);
      }
      return;
    }
    const now = Date.now();
    if (now - lastTypingSentAt.current > 2400) {
      lastTypingSentAt.current = now;
      onTypingChange(true);
    }
    typingStopTimer.current = window.setTimeout(() => {
      typingStopTimer.current = null;
      lastTypingSentAt.current = 0;
      onTypingChange(false);
    }, 3000);
  };

  useEffect(
    () => () => {
      if (typingStopTimer.current !== null) window.clearTimeout(typingStopTimer.current);
    },
    [],
  );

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

  const submitChat = async () => {
    if (!onSendChat || sending) return;
    const text = draft.trim();
    if (!text) return;
    notifyTyping(false);
    setSending(true);
    setDraft("");
    try {
      await onSendChat(text);
    } catch {
      setDraft(text);
    } finally {
      setSending(false);
    }
  };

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
        className="journal-feed journal-feed-stream"
        onScroll={() => {
          const el = scrollerRef.current;
          if (!el) return;
          const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
          stickToBottomRef.current = distance < NEAR_BOTTOM_PX;
        }}
      >
        {visible.length === 0 && !concealedPrivate && (
          <p className="tv-chat-empty">{emptyLabel}</p>
        )}
        <ol className="tv-chat-list journal-stream-list">
          {items.map((item) => {
            if (item.type === "divider") {
              const label = periodLabel(item.period);
              return (
                <li
                  key={`phase-${periodKey(item.period)}`}
                  className="tv-chat-divider"
                  aria-hidden="true"
                >
                  <span>{label}</span>
                </li>
              );
            }

            return item.group.entries.map((entry) => {
              const kind = inferEntryKind(entry);
              return (
                <li
                  key={entry.id}
                  className={`tv-chat-msg is-${kind} ${entry.id === lastId ? "is-latest" : ""}`}
                >
                  <span className="tv-chat-icon">
                    <EntryIcon kind={kind} text={entry.text} />
                  </span>
                  <span className="tv-chat-text">
                    {entry.private && <span className="journal-private-tag">Private · </span>}
                    <ColoredText text={entry.text} seats={seats} />
                  </span>
                </li>
              );
            });
          })}
        </ol>
      </div>
      {typingLine && (
        <div className="chat-typing-row" aria-live="polite">
          <span className="chat-typing-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span>{typingLine}</span>
        </div>
      )}
      {onSendChat && (() => {
        const match = draft.match(/(?:^|\s)([/@])([^\s/@]*)$/);
        const trigger = match?.[1] as "/" | "@" | undefined;
        const query = (match?.[2] ?? "").toLowerCase();
        const suggestions = trigger
          ? (trigger === "/" ? roleNames : seats.map((s) => s.name))
              .filter((label) => label.toLowerCase().includes(query))
              .slice(0, 6)
          : [];
        const insertSuggestion = (label: string) => {
          if (!match) return;
          const prefix = draft.slice(0, draft.length - match[0].length);
          const sep = prefix.length > 0 ? " " : "";
          const next = `${prefix}${sep}${label} `;
          setDraft(next);
          notifyTyping(true);
          inputRef.current?.focus();
        };

        return (
          <div className="journal-chat-composer">
            {suggestions.length > 0 && (
              <div className="chat-ac-menu" role="listbox" aria-label={trigger === "/" ? "Roles" : "Players"}>
                {suggestions.map((label, i) => (
                  <button
                    key={label}
                    type="button"
                    role="option"
                    aria-selected={i === 0}
                    className={`chat-ac-item${i === 0 ? " is-first" : ""}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      insertSuggestion(label);
                    }}
                  >
                    <span className="chat-ac-prefix" aria-hidden="true">{trigger}</span>
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="journal-chat-chips" role="group" aria-label="Quick messages">
              {["I'm good", "Sus", "Trust", "Claiming", "Ready"].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className="journal-chat-chip"
                  disabled={sending}
                  onClick={() => {
                    if (sending) return;
                    setSending(true);
                    void onSendChat(chip).finally(() => setSending(false));
                  }}
                >
                  {chip}
                </button>
              ))}
            </div>
            <form
              className="journal-chat-form"
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault();
                if (suggestions.length > 0) {
                  insertSuggestion(suggestions[0]!);
                  return;
                }
                void submitChat();
              }}
            >
              <input
                ref={inputRef}
                type="text"
                name="town-chat-msg"
                className="journal-chat-input"
                value={draft}
                maxLength={180}
                autoComplete="off"
                autoCorrect="on"
                data-1p-ignore="true"
                data-lpignore="true"
                data-bwignore="true"
                data-form-type="other"
                placeholder="Message town… (@ player, / role)"
                aria-label="Send a public message to town"
                onChange={(e) => {
                  const next = e.target.value;
                  setDraft(next);
                  notifyTyping(next.trim().length > 0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Tab" && suggestions.length > 0) {
                    e.preventDefault();
                    insertSuggestion(suggestions[0]!);
                  }
                }}
                onBlur={() => notifyTyping(false)}
              />
              <button
                type="submit"
                className="journal-chat-send"
                disabled={sending || !draft.trim()}
                aria-label="Send message"
              >
                <PaperPlaneRight size={16} weight="fill" aria-hidden />
              </button>
            </form>
          </div>
        );
      })()}
    </div>
  );
}
