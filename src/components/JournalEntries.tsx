import { ColoredText } from "@/components/ColoredText";
import type { JournalEntry, PublicSeat } from "@/engine/types";

export function JournalEntries({
  entries,
  seats,
  hidden = false,
  emptyLabel,
  emptyClassName,
}: {
  entries: JournalEntry[];
  seats: PublicSeat[];
  hidden?: boolean;
  emptyLabel: string;
  emptyClassName: string;
}) {
  const visible = hidden ? entries.filter((entry) => !entry.private) : entries;
  const concealedPrivate = hidden && entries.some((entry) => entry.private);

  return (
    <>
      {concealedPrivate && (
        <p className="journal-concealed">Private notes are hidden with your role.</p>
      )}
      {visible.length === 0 && !concealedPrivate && <p className={emptyClassName}>{emptyLabel}</p>}
      {[...visible].reverse().map((entry) => (
        <div key={entry.id} className="journal-entry">
          <ColoredText text={entry.text} seats={seats} />
        </div>
      ))}
    </>
  );
}
