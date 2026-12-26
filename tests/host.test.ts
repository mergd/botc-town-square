import { describe, expect, it } from "vitest";
import { designatedHostAfterRemoval } from "../src/lib/designatedHost";
import {
  createRoomRecord,
  joinRoom,
  lobbySnapshot,
  startRoom,
  updateLobby,
} from "../src/server/store";

describe("default designated host", () => {
  it("assigns the first human joiner as mobile host", () => {
    const room = createRoomRecord("HOST");
    expect(room.designatedHostId).toBeNull();

    const first = joinRoom(room, "Alice");
    expect(room.designatedHostId).toBe(first.playerId);
    expect(lobbySnapshot(room).designatedHostId).toBe(first.playerId);

    const second = joinRoom(room, "Bob");
    expect(room.designatedHostId).toBe(first.playerId);
    expect(second.playerId).not.toBe(first.playerId);
  });

  it("does not change host when a player reconnects", () => {
    const room = createRoomRecord("HOST");
    const first = joinRoom(room, "Alice");
    joinRoom(room, "Bob");

    const rejoined = joinRoom(room, "Alice", first.token);
    expect(rejoined.playerId).toBe(first.playerId);
    expect(room.designatedHostId).toBe(first.playerId);
  });

  it("never defaults the crown to a bot", () => {
    const room = createRoomRecord("HOST");
    updateLobby(room, room.hostToken, { addBots: 3 });
    expect(room.seats.every((seat) => seat.isBot)).toBe(true);
    expect(room.designatedHostId).toBeNull();

    const human = joinRoom(room, "Alice");
    expect(room.designatedHostId).toBe(human.playerId);
    expect(room.seats.find((seat) => seat.id === room.designatedHostId)?.isBot).toBeFalsy();
  });

  it("keeps an explicit reassignment and an explicit clear", () => {
    const room = createRoomRecord("HOST");
    const alice = joinRoom(room, "Alice");
    const bob = joinRoom(room, "Bob");

    updateLobby(room, room.hostToken, { designatedHostId: bob.playerId });
    expect(room.designatedHostId).toBe(bob.playerId);

    updateLobby(room, { playerToken: bob.token }, { designatedHostId: alice.playerId });
    expect(room.designatedHostId).toBe(alice.playerId);

    updateLobby(room, room.hostToken, { designatedHostId: null });
    expect(room.designatedHostId).toBeNull();
    expect(room.designatedHostCleared).toBe(true);

    joinRoom(room, "Cara");
    expect(room.designatedHostId).toBeNull();
  });

  it("reassigns to the next remaining human when the designated host is kicked", () => {
    const room = createRoomRecord("HOST");
    const alice = joinRoom(room, "Alice");
    const bob = joinRoom(room, "Bob");
    updateLobby(room, room.hostToken, { addBots: 1 });
    const bot = room.seats.find((seat) => seat.isBot)!;

    updateLobby(room, room.hostToken, { kickId: alice.playerId });
    expect(room.designatedHostId).toBe(bob.playerId);

    updateLobby(room, room.hostToken, { kickId: bob.playerId });
    expect(room.seats.map((seat) => seat.id)).toEqual([bot.id]);
    expect(room.designatedHostId).toBeNull();
  });

  it("does not auto-reassign after the host was explicitly cleared", () => {
    const room = createRoomRecord("HOST");
    const alice = joinRoom(room, "Alice");
    const bob = joinRoom(room, "Bob");

    updateLobby(room, room.hostToken, { designatedHostId: null });
    updateLobby(room, room.hostToken, { kickId: alice.playerId });
    expect(room.seats.map((seat) => seat.id)).toEqual([bob.playerId]);
    expect(room.designatedHostId).toBeNull();
  });

  it("reassigns after the designated host is removed and a later human remains", () => {
    const room = createRoomRecord("HOST");
    joinRoom(room, "Alice");
    const bob = joinRoom(room, "Bob");
    updateLobby(room, room.hostToken, { designatedHostId: bob.playerId });

    updateLobby(room, room.hostToken, { kickId: bob.playerId });
    expect(room.designatedHostId).toBe(room.seats[0]!.id);
  });

  it("reassigns to a remaining human if a designated bot host is cleared", () => {
    const room = createRoomRecord("HOST");
    const alice = joinRoom(room, "Alice");
    updateLobby(room, room.hostToken, { addBots: 1 });
    const bot = room.seats.find((seat) => seat.isBot)!;
    updateLobby(room, room.hostToken, { designatedHostId: bot.id });
    expect(room.designatedHostId).toBe(bot.id);

    updateLobby(room, room.hostToken, { clearBots: true });
    expect(room.designatedHostId).toBe(alice.playerId);
  });

  it("lets the default mobile host start the game", () => {
    const room = createRoomRecord("HOST");
    const alice = joinRoom(room, "Alice");
    for (const name of ["Bob", "Cara", "Drew", "Eve"]) joinRoom(room, name);

    startRoom(room, { playerToken: alice.token });
    expect(room.game.phase).toBe("night");
  });

  it("picks the next remaining human for optimistic kick updates", () => {
    const seats = [
      { id: "a", isBot: false },
      { id: "bot", isBot: true },
      { id: "b", isBot: false },
    ];
    expect(designatedHostAfterRemoval(seats.slice(1), "a", "a")).toBe("b");
    expect(designatedHostAfterRemoval(seats.slice(0, 2), "b", "b")).toBe("a");
    expect(designatedHostAfterRemoval([{ id: "bot", isBot: true }], "a", "a")).toBeNull();
    expect(designatedHostAfterRemoval(seats.slice(1), null, "a")).toBeNull();
  });
});
