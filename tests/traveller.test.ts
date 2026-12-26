import { describe, expect, it } from "vitest";
import { applyAction, DEFAULT_SETTINGS, newGame, startGame } from "../src/engine/engine";
import { livingNonTravellerCount, voteThreshold } from "../src/engine/helpers";
import { addTravellerPlayer } from "../src/engine/travellers";
import { playerView, spectatorView } from "../src/engine/view";
import { checkWinCondition } from "../src/engine/win";
import {
  createRoomRecord,
  joinRoom,
  startRoom,
  viewFor,
} from "../src/server/store";
import type { GameState, RoleId } from "../src/engine/types";

function makeSeats(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    isBot: false,
  }));
}

function start(count = 7, seed = 42): GameState {
  return startGame(newGame({ ...DEFAULT_SETTINGS, scriptId: "tb" }, seed), makeSeats(count), { seed });
}

function skipNight(state: GameState): GameState {
  let next = state;
  let guard = 0;
  while (next.phase === "night" && guard < 25) {
    next = applyAction(next, { kind: "host" }, { type: "skipNightWait" });
    guard += 1;
  }
  return next;
}

function toDiscussion(state: GameState): GameState {
  let next = skipNight(state);
  if (next.phase === "dawn") {
    next = applyAction(next, { kind: "host" }, { type: "advancePhase" });
  }
  return next;
}

function toNominations(state: GameState): GameState {
  return applyAction(toDiscussion(state), { kind: "host" }, { type: "openNominations" });
}

function assign(state: GameState, id: string, role: RoleId): void {
  const player = state.players.find((p) => p.id === id)!;
  player.role = role;
  player.believedRole = role;
  player.poisoned = false;
  player.drunk = false;
}

function addTraveller(state: GameState, id: string, name: string, role: RoleId, alignment: "good" | "evil") {
  const traveller = addTravellerPlayer(state, { id, name });
  traveller.role = role;
  traveller.believedRole = role;
  traveller.alignmentOverride = alignment;
  return traveller;
}

describe("Spectator privacy", () => {
  it("returns a public spectator view with no hidden roles or private fields", () => {
    const room = createRoomRecord("SPEC");
    for (let i = 0; i < 7; i += 1) joinRoom(room, `P${i}`);
    startRoom(room, room.hostToken);
    const spectator = joinRoom(room, "Watcher", undefined, "spectator");
    const view = viewFor(room, { playerToken: spectator.token });
    expect("spectator" in view && view.spectator).toBe(true);
    if (!("spectator" in view)) throw new Error("expected spectator view");

    const json = JSON.stringify(view);
    expect(view.seats.every((seat) => seat.revealedRole === null || seat.isTraveller)).toBe(true);
    expect(json).not.toContain("nightPrompts");
    expect(json).not.toContain("demonBluffs");
    expect(json).not.toContain("redHerring");
    expect(json).not.toContain("spySnapshot");
    expect("you" in view).toBe(false);
    expect("grimoire" in view).toBe(false);

    const demon = room.game.players.find((p) => p.role === "imp")!;
    const player = playerView(room.game, demon.id);
    expect(player.you.bluffs.length).toBeGreaterThan(0);
    expect(JSON.stringify(view)).not.toContain(player.you.bluffs[0]!);

    const poisoned = room.game.players.find((p) => p.poisoned);
    if (poisoned) {
      expect(json.includes(`"poisoned":true`)).toBe(false);
    }
    for (const p of room.game.players) {
      if (p.role === "drunk") {
        expect(view.seats.find((s) => s.id === p.id)?.revealedRole).toBeNull();
      }
    }
    expect(view.journal.every((entry) => entry.private === false)).toBe(true);
  });

  it("lets a spectator reconnect and keeps saved-seat reconnect working", () => {
    const room = createRoomRecord("SPEC");
    const alice = joinRoom(room, "Alice");
    for (let i = 0; i < 6; i += 1) joinRoom(room, `P${i}`);
    startRoom(room, room.hostToken);
    const watcher = joinRoom(room, "", undefined, "spectator");
    const again = joinRoom(room, "Watcher", watcher.token, "spectator");
    expect(again.playerId).toBe(watcher.playerId);
    const reseat = joinRoom(room, "Alice", alice.token);
    expect(reseat.playerId).toBe(alice.playerId);
    expect(reseat.kind).toBe("player");
  });
});

describe("Traveller late join", () => {
  it("adds a public Traveller role with a secret alignment", () => {
    const room = createRoomRecord("TRAV");
    for (let i = 0; i < 7; i += 1) joinRoom(room, `P${i}`);
    startRoom(room, room.hostToken);
    const joined = joinRoom(room, "Late", undefined, "traveller");
    const traveller = room.game.players.find((p) => p.id === joined.playerId)!;
    expect(traveller.isTraveller).toBe(true);
    expect(traveller.alignmentOverride === "good" || traveller.alignmentOverride === "evil").toBe(true);

    const other = room.game.players.find((p) => p.id !== traveller.id)!;
    const otherView = playerView(room.game, other.id);
    const seat = otherView.seats.find((s) => s.id === traveller.id)!;
    expect(seat.isTraveller).toBe(true);
    expect(seat.revealedRole).toBe(traveller.role);
    expect(seat.revealedAlignment).toBeNull();
    expect(otherView.you.alignmentHint).not.toBeUndefined();

    const selfView = playerView(room.game, traveller.id);
    expect(selfView.you.alignmentHint).toBe(traveller.alignmentOverride);
    expect(selfView.you.isTraveller).toBe(true);

    const spec = spectatorView(room.game, { id: "s", name: "Watch" });
    expect(spec.seats.find((s) => s.id === traveller.id)?.revealedRole).toBe(traveller.role);
    expect(JSON.stringify(spec)).not.toContain(`"alignmentHint":"${traveller.alignmentOverride}"`);
  });

  it("excludes living Travellers from the vote threshold and evil's two-alive win", () => {
    let state = toDiscussion(start(7, 11));
    addTraveller(state, "t1", "Trav", "bureaucrat", "good");
    expect(livingNonTravellerCount(state)).toBe(7);
    expect(voteThreshold(state)).toBe(4);

    for (const player of state.players) {
      if (!player.isTraveller) player.alive = player.seat < 2;
    }
    expect(livingNonTravellerCount(state)).toBe(2);
    expect(checkWinCondition(state)).toBe("evil");
  });
});

describe("Exile", () => {
  it("exiles a Traveller by majority of all players without spending ghost votes or a nomination", () => {
    let state = toNominations(start(7, 21));
    const traveller = addTraveller(state, "t1", "Trav", "thief", "evil");
    const ghost = state.players[0]!;
    ghost.alive = false;
    ghost.ghostVoteAvailable = true;

    state = applyAction(state, { kind: "player", playerId: state.players[1]!.id }, {
      type: "callExile",
      targetId: traveller.id,
    });
    expect(state.currentExile?.travellerId).toBe(traveller.id);
    expect(state.players[1]!.nominatedToday).toBe(false);

    for (const player of state.players) {
      if (!state.currentExile) break;
      state = applyAction(state, { kind: "player", playerId: player.id }, { type: "exileVote", yes: true });
    }

    const exiled = state.players.find((p) => p.id === traveller.id)!;
    const ghostAfter = state.players.find((p) => p.id === ghost.id)!;
    expect(exiled.alive).toBe(false);
    expect(exiled.exiled).toBe(true);
    expect(ghostAfter.ghostVoteAvailable).toBe(true);
    expect(state.nightActions.executedTodayId).toBeNull();
    expect(state.phase).toBe("nominations");
  });
});

describe("Traveller abilities", () => {
  it("counts a Bureaucrat target as 3 votes and a Thief target as negative", () => {
    let state = toNominations(start(7, 5));
    const bureaucrat = addTraveller(state, "tb", "Bureau", "bureaucrat", "good");
    const thief = addTraveller(state, "tt", "Thief", "thief", "evil");
    state.bureaucratTargetId = state.players[0]!.id;
    state.thiefTargetId = state.players[1]!.id;

    const nominator = state.players[2]!;
    const nominee = state.players[3]!;
    state = applyAction(state, { kind: "player", playerId: nominator.id }, { type: "nominate", targetId: nominee.id });
    for (const player of state.players) {
      if (state.phase !== "voting") break;
      const yes = player.id === state.players[0]!.id || player.id === state.players[1]!.id || player.id === bureaucrat.id;
      if (!player.hasVotedThisNomination && (player.alive || player.ghostVoteAvailable)) {
        state = applyAction(state, { kind: "player", playerId: player.id }, { type: "vote", yes });
      }
    }
    const record = state.nominationsToday.at(-1)!;
    // p0 yes = 3, p1 yes = -1, bureaucrat yes = 1 → tally 3
    expect(record.tally).toBe(3);
    expect(thief.role).toBe("thief");
  });

  it("lets the Gunslinger kill a player who voted after the first tally", () => {
    let state = toNominations(start(7, 8));
    const gunslinger = addTraveller(state, "tg", "Gun", "gunslinger", "good");
    const nominator = state.players[0]!;
    const nominee = state.players[1]!;
    state = applyAction(state, { kind: "player", playerId: nominator.id }, { type: "nominate", targetId: nominee.id });
    const voters: string[] = [];
    for (const player of [...state.players]) {
      if (state.phase !== "voting") break;
      if (!player.hasVotedThisNomination && player.alive) {
        voters.push(player.id);
        state = applyAction(state, { kind: "player", playerId: player.id }, { type: "vote", yes: true });
      }
    }
    expect(state.firstVoteTallied).toBe(true);
    const targetId = voters.find((id) => id !== gunslinger.id && state.players.find((p) => p.id === id)?.alive)!;
    state = applyAction(state, { kind: "player", playerId: gunslinger.id }, {
      type: "gunslingerShot",
      targetId,
    });
    expect(state.players.find((p) => p.id === targetId)?.alive).toBe(false);
    expect(state.gunslingerUsedToday).toBe(true);
    expect(state.players.find((p) => p.id === gunslinger.id)?.role).toBe("gunslinger");
  });

  it("may redirect an execution onto the Scapegoat of the same alignment", () => {
    let redirected = false;
    for (let seed = 1; seed < 80; seed += 1) {
      let state = toNominations(start(7, seed));
      const scapegoat = addTraveller(state, "ts", "Cape", "scapegoat", "good");
      const victim = state.players.find((p) => !p.isTraveller && (p.alignmentOverride ?? "good") === "good" && p.role !== "saint")
        ?? state.players.find((p) => !p.isTraveller)!;
      victim.alignmentOverride = "good";
      scapegoat.alignmentOverride = "good";
      for (const p of state.players) {
        if (p.role === "fool" || p.role === "sailor" || p.role === "pacifist" || p.role === "tealady") {
          assign(state, p.id, "soldier");
        }
      }
      state.onBlockId = victim.id;
      state.onBlockVotes = 4;
      state = applyAction(state, { kind: "host" }, { type: "endDay" });
      const cape = state.players.find((p) => p.id === scapegoat.id)!;
      const target = state.players.find((p) => p.id === victim.id)!;
      if (!cape.alive && target.alive) {
        redirected = true;
        break;
      }
    }
    expect(redirected).toBe(true);
  });

  it("lets the Butcher nominate again after the first execution", () => {
    let state = toNominations(start(7, 13));
    const butcher = addTraveller(state, "tbu", "Butch", "butcher", "good");
    const victim = state.players.find((p) => !p.isTraveller && p.role !== "saint" && p.role !== "fool")!;
    for (const p of state.players) {
      if (p.role === "pacifist" || p.role === "sailor" || p.role === "tealady" || p.role === "fool") {
        assign(state, p.id, "soldier");
      }
    }
    victim.role = victim.role === "saint" ? "soldier" : victim.role;
    state.onBlockId = victim.id;
    state.onBlockVotes = 4;
    state = applyAction(state, { kind: "host" }, { type: "endDay" });
    expect(state.phase).toBe("nominations");
    expect(state.butcherExtraOpen).toBe(true);
    expect(state.players.find((p) => p.id === butcher.id)?.nominatedToday).toBe(false);
    const nextNominee = state.players.find((p) => p.alive && !p.isTraveller && p.id !== victim.id)!;
    state = applyAction(state, { kind: "player", playerId: butcher.id }, {
      type: "nominate",
      targetId: nextNominee.id,
    });
    expect(state.currentNomination?.nomineeId).toBe(nextNominee.id);
  });
});
