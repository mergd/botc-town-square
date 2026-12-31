import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TownSquare } from "../src/components/TownSquare";
import { TownSquareList } from "../src/components/TownSquareList";
import { votePosition } from "../src/components/VoteHand";
import { applyAction, DEFAULT_SETTINGS, newGame, startGame, tick } from "../src/engine/engine";
import { publicView } from "../src/engine/view";
import { createRoomRecord, nextAlarmAt } from "../src/server/store";

function ballot() {
  const seats = ["a", "b", "c", "d", "e"].map((id) => ({ id, name: id, isBot: false }));
  const game = startGame(newGame({ ...DEFAULT_SETTINGS, voteSeconds: 18 }, 10), seats, { seed: 10 });
  game.phase = "nominations";
  game.players.forEach((p) => { p.role = p.id === "e" ? "imp" : "chef"; });
  return applyAction(game, player("a"), { type: "nominate", targetId: "c" });
}

const player = (playerId: string) => ({ kind: "player" as const, playerId });
const yes = { type: "vote", yes: true, nomineeId: "c" } as const;
const skip = { type: "skipVoteTurn", nomineeId: "c" } as const;

describe("clockwise nomination vote", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("points the table and list at the same seat after reconnecting mid-vote", () => {
    const game = ballot();
    vi.advanceTimersByTime(6500);
    tick(game);
    const view = publicView(game);
    const vote = votePosition(view.currentNomination, view.timer.remainingMs);
    expect(vote?.playerId).toBe("e");
    const props = { seats: view.seats, vote };
    const table = renderToStaticMarkup(createElement(TownSquare, props));
    const list = renderToStaticMarkup(createElement(TownSquareList, props));
    expect(table).toContain('class="vote-hand"');
    expect(table.match(/is-counting/g)).toHaveLength(1);
    expect(list.match(/is-counting/g)).toHaveLength(1);
  });

  it("starts after the nominee and schedules the next outstanding cutoff", () => {
    const room = createRoomRecord("TEST");
    room.game = ballot();
    const turns = room.game.currentNomination!.turns!;
    expect(turns.map((t) => t.playerId)).toEqual(["d", "e", "a", "b", "c"]);
    expect(nextAlarmAt(room)).toBe(turns[0]!.endsAt);
    room.game = applyAction(room.game, player("d"), yes);
    expect(nextAlarmAt(room)).toBe(turns[1]!.endsAt);
    expect(() => applyAction(room.game, player("d"), { ...yes, yes: false })).toThrow(/already voted/);
  });

  it("accepts a last-moment lock but rejects a late vote even before the alarm runs", () => {
    const game = ballot();
    const first = game.currentNomination!.turns![0]!;
    vi.setSystemTime(first.endsAt - 1);
    expect(applyAction(game, player("d"), yes).currentNomination?.votes.d).toBe(true);
    vi.setSystemTime(first.endsAt);
    expect(() => applyAction(game, player("d"), yes)).toThrow(/passed/);
    tick(game);
    expect(game.currentNomination?.votes).toEqual({ d: false });
    expect(publicView(game).seats.find((p) => p.id === "d")?.currentVote).toBe(false);
  });

  it("only shortens a locked player's own slot and preserves later turn lengths", () => {
    let game = ballot();
    expect(() => applyAction(game, player("a"), skip)).toThrow(/Lock/);
    game = applyAction(game, player("a"), { ...yes, yes: false });
    const old = game.currentNomination!.turns!;
    game = applyAction(game, player("a"), skip);
    const next = game.currentNomination!.turns!;
    expect(next.slice(0, 2)).toEqual(old.slice(0, 2));
    expect(next[2]!.endsAt - next[2]!.startsAt).toBe(250);
    expect(next[3]!.startsAt).toBe(next[2]!.endsAt);
    expect(next[3]!.endsAt - next[3]!.startsAt).toBe(old[3]!.endsAt - old[3]!.startsAt);
    expect(game.currentNomination!.endsAt).toBeLessThan(old.at(-1)!.endsAt);
    expect(applyAction(game, player("a"), skip).currentNomination!.turns).toEqual(next);
  });

  it("continues from the same angle on a mid-turn skip and catches up after delayed alarms", () => {
    let game = applyAction(ballot(), player("d"), yes);
    vi.advanceTimersByTime(3000);
    const position = () => {
      const view = publicView(game);
      return votePosition(view.currentNomination, view.timer.remainingMs)!;
    };
    const angle = position().angle;
    game = applyAction(game, player("d"), skip);
    expect(position().angle).toBeCloseTo(angle);
    vi.advanceTimersByTime(250);
    expect(position().playerId).toBe("e");
    tick(game, game.currentNomination!.endsAt);
    expect(game.phase).toBe("nominations");
    expect(game.nominationsToday.at(-1)).toMatchObject({ yesIds: ["d"], noIds: ["a", "b", "c", "e"] });
  });
});
