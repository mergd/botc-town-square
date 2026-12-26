import type { JournalEntry, Phase } from "@/engine/types";

const PHASES: readonly Phase[] = [
  "lobby",
  "night",
  "dawn",
  "discussion",
  "nominations",
  "voting",
  "execution",
  "gameover",
];

function isPhase(value: string): value is Phase {
  return (PHASES as readonly string[]).includes(value);
}

export type JournalPeriodKind = "setup" | "night" | "day";

export interface JournalPeriod {
  kind: JournalPeriodKind;
  number: number;
}

export interface JournalPhaseSource {
  night?: number;
  day?: number;
  phase?: Phase | string;
  text?: string;
}

export interface JournalChatGroup {
  id: string;
  period: JournalPeriod;
  private: boolean;
  entries: JournalEntry[];
}

export type JournalFeedItem =
  | { type: "divider"; period: JournalPeriod }
  | { type: "group"; group: JournalChatGroup };

export function journalPeriod(entry: JournalPhaseSource): JournalPeriod {
  const night = entry.night ?? 0;
  const day = entry.day ?? 0;
  const phase = entry.phase;

  if (!phase || !isPhase(phase)) return inferPeriodWithoutPhase(night, day, entry.text ?? "");

  switch (phase) {
    case "lobby":
      return { kind: "setup", number: 0 };
    case "night":
      return night > 0 ? { kind: "night", number: night } : { kind: "setup", number: 0 };
    case "dawn":
      return { kind: "day", number: Math.max(night, day, 1) };
    case "discussion":
    case "nominations":
    case "voting":
    case "execution":
      return { kind: "day", number: Math.max(day, night, 1) };
    case "gameover":
      if (day > 0) return { kind: "day", number: day };
      if (night > 0) return { kind: "night", number: night };
      return { kind: "setup", number: 0 };
    default: {
      const exhaustive: never = phase;
      return exhaustive;
    }
  }
}

export function periodKey(period: JournalPeriod): string {
  return `${period.kind}-${period.number}`;
}

export function periodLabel(period: JournalPeriod): string {
  switch (period.kind) {
    case "setup":
      return "Setup";
    case "night":
      return `Night ${period.number}`;
    case "day":
      return `Day ${period.number}`;
    default: {
      const exhaustive: never = period.kind;
      return exhaustive;
    }
  }
}

export function isPrivateJournalEntry(entry: Pick<JournalEntry, "private">): boolean {
  return entry.private !== false;
}

export function buildJournalFeed(entries: JournalEntry[]): JournalFeedItem[] {
  const items: JournalFeedItem[] = [];
  let lastPeriodKey: string | null = null;
  let current: JournalChatGroup | null = null;

  for (const entry of entries) {
    const period = journalPeriod(entry);
    const key = periodKey(period);
    const isPrivate = isPrivateJournalEntry(entry);

    if (key !== lastPeriodKey) {
      items.push({ type: "divider", period });
      lastPeriodKey = key;
      current = null;
    }

    if (current && current.private === isPrivate) {
      current.entries.push(entry);
      continue;
    }

    current = {
      id: entry.id,
      period,
      private: isPrivate,
      entries: [entry],
    };
    items.push({ type: "group", group: current });
  }

  return items;
}

function inferPeriodWithoutPhase(night: number, day: number, text: string): JournalPeriod {
  const lower = text.toLowerCase();
  const dawnOrDayTell =
    lower.includes("died in the night") ||
    lower.includes("no one died in the night") ||
    lower.includes("discussion begins") ||
    lower.includes("nominations are open") ||
    lower.includes("nominates ") ||
    lower.includes("is executed") ||
    lower.includes("no one is executed");

  if (dawnOrDayTell && night > 0) {
    return { kind: "day", number: Math.max(day, night) };
  }
  if (day > 0 && (night === 0 || day >= night)) {
    return { kind: "day", number: day };
  }
  if (night > 0) return { kind: "night", number: night };
  return { kind: "setup", number: 0 };
}
