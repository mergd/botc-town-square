import { describe, expect, it } from "vitest";
import { act, createRoomRecord, joinRoom, nextAlarmAt, startRoom, tickRoom, updateLobby } from "../src/server/store";
import { checkWinCondition } from "../src/engine/win";

function seatedRoom(count = 5) {
  const room = createRoomRecord("TEST");
  for (let i = 0; i < count; i += 1) joinRoom(room, `P${i}`);
  return room;
}

describe("win condition", () => {
  it("never ends a game in the lobby", () => {
    const room = seatedRoom();
    tickRoom(room);
    updateLobby(room, room.hostToken, { order: room.seats.map((s) => s.id).reverse() });
    tickRoom(room);
    expect(room.game.phase).toBe("lobby");
    expect(room.game.winner).toBeNull();
  });

  it("does not declare a dead Demon when none was dealt", () => {
    const room = seatedRoom();
    room.game.phase = "night";
    room.game.startedAt = Date.now();
    expect(checkWinCondition(room.game)).toBeNull();
    expect(room.game.phase).toBe("night");
  });

  it("does not end a freshly started game, and ends it once the Demon dies", () => {
    const room = seatedRoom();
    startRoom(room, room.hostToken);
    tickRoom(room);
    expect(["night", "dawn"]).toContain(room.game.phase);
    room.game.players.find((p) => p.role === "imp")!.alive = false;
    expect(checkWinCondition(room.game)).toBe("good");
  });

  it("schedules alarms from the current phase, not an expired earlier one", () => {
    const room = seatedRoom();
    startRoom(room, room.hostToken);
    for (let i = 0; i < 20 && room.game.phase === "night"; i += 1) {
      act(room, { hostToken: room.hostToken }, { type: "skipNightWait" });
    }
    act(room, { hostToken: room.hostToken }, { type: "advancePhase" });
    act(room, { hostToken: room.hostToken }, { type: "openNominations" });
    room.game.discussionEndsAt = Date.now() - 60_000;
    expect(nextAlarmAt(room)).toBe(room.game.nominationEndsAt);
  });
});
