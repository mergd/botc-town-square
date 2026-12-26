import { describe, expect, it } from "vitest";
import { startGame } from "../src/engine/engine";
import { beginDayFromDawn, finishNight } from "../src/engine/night";
import { createLobbyState } from "../src/engine/setup";
import { buildJournalFeed, journalPeriod, periodLabel } from "../src/lib/journalPhase";
import type { JournalEntry } from "../src/engine/types";

function seats(count = 7) {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `P${i + 1}`,
    isBot: true,
  }));
}

describe("journal phase metadata", () => {
  it("records night, day, and phase on setup and public log entries", () => {
    const game = startGame(createLobbyState({ discussionSeconds: 30, voteSeconds: 10, nominationSeconds: 30, teensyville: false }), seats());
    const player = game.players[0]!;
    const journal = game.journals[player.id] ?? [];

    expect(journal[0]?.phase).toBe("lobby");
    expect(journal[0]?.private).toBe(true);
    expect(journal.some((entry) => entry.text === "Night 1 begins." && entry.phase === "night" && !entry.private)).toBe(true);
    expect(game.publicLog.some((entry) => entry.phase === "lobby" || entry.phase === "night")).toBe(true);
    expect(game.publicLog.every((entry) => entry.phase)).toBe(true);
  });

  it("stamps dawn announcements as dawn so they group with the following day", () => {
    const game = startGame(createLobbyState({ discussionSeconds: 30, voteSeconds: 10, nominationSeconds: 30, teensyville: false }), seats());
    game.nightActions.deathsTonight = [];
    finishNight(game);

    const player = game.players[0]!;
    const dawnEntry = (game.journals[player.id] ?? []).find((entry) => entry.text === "No one died in the night.");
    expect(dawnEntry?.phase).toBe("dawn");
    expect(dawnEntry?.private).toBe(false);
    expect(game.publicLog.at(-1)?.phase).toBe("dawn");

    beginDayFromDawn(game);
    expect(game.dayNumber).toBe(1);
    expect((game.journals[player.id] ?? []).some((entry) => entry.text === "Day 1 discussion begins." && entry.phase === "discussion")).toBe(true);
  });
});

describe("journal period grouping", () => {
  it("derives Night and Day labels from stored metadata", () => {
    expect(periodLabel(journalPeriod({ night: 0, day: 0, phase: "lobby" }))).toBe("Setup");
    expect(periodLabel(journalPeriod({ night: 1, day: 0, phase: "night" }))).toBe("Night 1");
    expect(periodLabel(journalPeriod({ night: 1, day: 0, phase: "dawn" }))).toBe("Day 1");
    expect(periodLabel(journalPeriod({ night: 2, day: 1, phase: "dawn" }))).toBe("Day 2");
    expect(periodLabel(journalPeriod({ night: 2, day: 2, phase: "nominations" }))).toBe("Day 2");
  });

  it("falls back cleanly when older entries lack phase metadata", () => {
    expect(periodLabel(journalPeriod({ night: 1, day: 0, text: "You checked Alice and Bob." }))).toBe("Night 1");
    expect(periodLabel(journalPeriod({ night: 1, day: 0, text: "No one died in the night." }))).toBe("Day 1");
    expect(periodLabel(journalPeriod({ night: 2, day: 2, text: "Alice nominates Bob." }))).toBe("Day 2");
  });

  it("inserts phase dividers and groups consecutive private or public bubbles", () => {
    const entries: JournalEntry[] = [
      { id: "1", night: 0, day: 0, phase: "lobby", text: "You are the Chef.", private: true },
      { id: "2", night: 1, day: 0, phase: "night", text: "You learn 1.", private: true },
      { id: "3", night: 1, day: 0, phase: "night", text: "You checked Alice.", private: true },
      { id: "4", night: 1, day: 0, phase: "dawn", text: "No one died in the night.", private: false },
    ];

    const items = buildJournalFeed(entries);
    expect(items.filter((item) => item.type === "divider").map((item) => periodLabel(item.period))).toEqual([
      "Setup",
      "Night 1",
      "Day 1",
    ]);

    const nightGroup = items.find((item) => item.type === "group" && item.group.period.kind === "night");
    expect(nightGroup?.type === "group" && nightGroup.group.entries).toHaveLength(2);
  });
});
