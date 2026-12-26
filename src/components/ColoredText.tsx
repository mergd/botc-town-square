import { Fragment, useMemo, type ReactNode } from "react";
import { seatColor } from "@/lib/playerColor";

interface NamedSeat {
  name: string;
  seat?: number | null;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Wraps any player name found in `text` in that player's seat color. */
export function ColoredText({ text, seats }: { text: string; seats: NamedSeat[] }): ReactNode {
  const parts = useMemo(() => {
    const named = seats.filter((s) => s.name.trim().length > 0);
    if (named.length === 0) return null;
    const colorByName = new Map<string, number>();
    named.forEach((s, i) => colorByName.set(s.name, s.seat ?? i));
    const pattern = [...colorByName.keys()]
      .sort((a, b) => b.length - a.length)
      .map(escapeRegex)
      .join("|");
    return { regex: new RegExp(`(${pattern})`, "g"), colorByName };
  }, [seats]);

  if (!parts) return text;
  return (
    <>
      {text.split(parts.regex).map((piece, i) => {
        const index = parts.colorByName.get(piece);
        if (index === undefined) return <Fragment key={i}>{piece}</Fragment>;
        const color = seatColor(index);
        return (
          <span
            key={i}
            className="colored-name"
            style={{ color: color.fg, background: color.bg, borderRadius: 4, padding: "0 3px", fontWeight: 600 }}
          >
            {piece}
          </span>
        );
      })}
    </>
  );
}
