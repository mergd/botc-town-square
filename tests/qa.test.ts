import { describe, expect, it } from "vitest";
import {
  act,
  createRoomRecord,
  joinRoom,
  startRoom,
  tickRoom,
  updateLobby,
  viewFor,
} from "../src/server/store";
import { applyAction, startGame, newGame, tick } from "../src/engine/engine";
import { currentNightStep } from "../src/engine/night";
import { OUTSIDER_IDS } from "../src/engine/roles";
import type { PlayerView } from "../src/engine/types";

function seatedRoom(count = 7) {
  const room = createRoomRecord("TEST");
  const tokens: { id: string; token: string; name: string }[] = [];
  for (let i = 0; i < count; i += 1) {
    const joined = joinRoom(room, `P${i + 1}`);
    tokens.push({ id: joined.playerId, token: joined.token, name: `P${i + 1}` });
  }
  return { room, tokens };
}

function advanceThroughNight(room: ReturnType<typeof createRoomRecord>) {
  for (let i = 0; i < 30 && room.game.phase === "night"; i += 1) {
    act(room, { hostToken: room.hostToken }, { type: "skipNightWait" });
  }
}

describe("host restart, rename, and drag reorder", () => {
  it("allows host to redeal mid-game or return to lobby while preserving seats", () => {
    const { room } = seatedRoom(6);
    startRoom(room, room.hostToken);
    expect(room.game.phase).toBe("night");

    // Direct redeal mid-game
    const prevSeed = room.game.rngSeed;
    act(room, { hostToken: room.hostToken }, { type: "restartGame" });
    expect(room.game.phase).toBe("night");
    expect(room.game.nightNumber).toBe(1);
    expect(room.game.players).toHaveLength(6);
    expect(room.game.rngSeed).not.toBe(prevSeed);

    // Return to lobby mid-game
    act(room, { hostToken: room.hostToken }, { type: "playAgain" });
    expect(room.game.phase).toBe("lobby");
    expect(room.seats).toHaveLength(6);
    expect(room.game.players).toHaveLength(6);
  });

  it("allows host to rename players in lobby and mid-game with duplicate checks", () => {
    const { room, tokens } = seatedRoom(5);
    updateLobby(room, room.hostToken, {
      rename: { playerId: tokens[0]!.id, name: "Alice" },
    });
    expect(room.seats[0]!.name).toBe("Alice");
    expect(room.game.players[0]!.name).toBe("Alice");

    expect(() =>
      updateLobby(room, room.hostToken, {
        rename: { playerId: tokens[1]!.id, name: "alice" },
      }),
    ).toThrow("already taken");

    startRoom(room, room.hostToken);
    act(
      room,
      { hostToken: room.hostToken },
      { type: "renamePlayer", playerId: tokens[1]!.id, name: "Bob" },
    );
    expect(room.seats[1]!.name).toBe("Bob");
    expect(room.game.players.find((p) => p.id === tokens[1]!.id)!.name).toBe("Bob");
  });

  it("reorders seats in lobby", () => {
    const { room, tokens } = seatedRoom(5);
    const reversed = [...tokens].reverse().map((t) => t.id);
    updateLobby(room, room.hostToken, { order: reversed });
    expect(room.seats.map((s) => s.id)).toEqual(reversed);
  });
});

describe("skipOutsiders option", () => {
  it("excludes all Outsiders plus Baron and Librarian across player counts 5..15", () => {
    for (let count = 5; count <= 15; count += 1) {
      for (let trial = 0; trial < 5; trial += 1) {
        const state = newGame(
          {
            discussionSeconds: 180,
            voteSeconds: 45,
            nominationSeconds: 180,
            teensyville: false,
            skipOutsiders: true,
          },
          1000 + count * 100 + trial,
        );
        const seats = Array.from({ length: count }, (_, i) => ({
          id: `p${i}`,
          name: `P${i}`,
          isBot: false,
        }));
        const started = startGame(state, seats);
        expect(started.players).toHaveLength(count);
        for (const player of started.players) {
          expect(OUTSIDER_IDS).not.toContain(player.role);
          expect(player.role).not.toBe("baron");
          expect(player.role).not.toBe("librarian");
        }
        expect(started.demonBluffs).toHaveLength(3);
      }
    }
  });
});

describe("player skip phase", () => {
  it("advances discussion to nominations and nominations to execution once 2/3 of living players skip", () => {
    const { room, tokens } = seatedRoom(5);
    startRoom(room, room.hostToken);
    advanceThroughNight(room);
    act(room, { hostToken: room.hostToken }, { type: "advancePhase" });
    expect(room.game.phase).toBe("discussion");

    const discussionView = viewFor(room, { playerToken: tokens[0]!.token }) as PlayerView;
    // 5 living -> ceil(2/3 * 5) = 4
    expect(discussionView.skipThreshold).toBe(4);

    act(room, { playerToken: tokens[0]!.token }, { type: "skipPhase" });
    act(room, { playerToken: tokens[1]!.token }, { type: "skipPhase" });
    act(room, { playerToken: tokens[2]!.token }, { type: "skipPhase" });
    expect(room.game.phase).toBe("discussion");
    // Toggle off and back on
    act(room, { playerToken: tokens[2]!.token }, { type: "skipPhase" });
    expect((viewFor(room, { playerToken: tokens[2]!.token }) as PlayerView).skipCount).toBe(2);
    act(room, { playerToken: tokens[2]!.token }, { type: "skipPhase" });
    expect(room.game.phase).toBe("discussion");
    act(room, { playerToken: tokens[3]!.token }, { type: "skipPhase" });
    expect(room.game.phase).toBe("nominations");

    // 2/3 skip nominations -> ends day
    act(room, { playerToken: tokens[0]!.token }, { type: "skipPhase" });
    act(room, { playerToken: tokens[1]!.token }, { type: "skipPhase" });
    act(room, { playerToken: tokens[2]!.token }, { type: "skipPhase" });
    expect(room.game.phase).toBe("nominations");
    act(room, { playerToken: tokens[3]!.token }, { type: "skipPhase" });
    expect(room.game.phase).toBe("execution");
  });
});

describe("engine QA fixes", () => {
  it("skipNightWait only skips one wave even when everyone else is ready", () => {
    const { room } = seatedRoom(12);
    room.game.rngSeed = 42;
    startRoom(room, room.hostToken);
    let tested = false;
    for (let guard = 0; guard < 15 && room.game.phase === "night"; guard += 1) {
      const hasChoose = Object.values(room.game.nightPrompts).some((p) => p.kind === "choose");
      if (hasChoose) {
        const beforeIndex = room.game.nightIndex;
        for (const p of room.game.players) {
          if (room.game.nightPrompts[p.id]?.kind !== "choose") {
            room.game.nightReadyIds.push(p.id);
          }
        }
        act(room, { hostToken: room.hostToken }, { type: "skipNightWait" });
        if (room.game.phase === "night") {
          expect(room.game.nightIndex).toBe(beforeIndex + 1);
        }
        tested = true;
        break;
      }
      act(room, { hostToken: room.hostToken }, { type: "skipNightWait" });
    }
    expect(tested).toBe(true);
  });

  it("pauses nomination timer during voting so day does not instantly end after vote", () => {
    const { room, tokens } = seatedRoom(5);
    startRoom(room, room.hostToken);
    advanceThroughNight(room);
    act(room, { hostToken: room.hostToken }, { type: "advancePhase" });
    act(room, { hostToken: room.hostToken }, { type: "openNominations" });
    // Pretend only 5 seconds left on nomination timer
    room.game.nominationEndsAt = Date.now() + 5000;
    // Nominate a non-virgin
    const nominee = room.game.players.find((p) => p.role !== "virgin")!;
    act(room, { playerToken: tokens[0]!.token }, { type: "nominate", targetId: nominee.id });
    expect(room.game.phase).toBe("voting");
    // Resolve vote
    act(room, { hostToken: room.hostToken }, { type: "advancePhase" });
    expect(room.game.phase).toBe("nominations");
    // Tick immediately: should NOT end day
    tickRoom(room);
    expect(room.game.phase).toBe("nominations");
    expect(room.game.nominationEndsAt).toBeGreaterThan(Date.now() + 10_000);
  });

  it("never shows Washerwoman, Librarian, or Investigator themselves", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const state = newGame(
        {
          discussionSeconds: 180,
          voteSeconds: 45,
          nominationSeconds: 180,
          teensyville: false,
          skipOutsiders: false,
        },
        seed * 7919,
      );
      const seats = Array.from({ length: 8 }, (_, i) => ({
        id: `p${i}`,
        name: `Player_${i}`,
        isBot: false,
      }));
      let g = startGame(state, seats);
      for (let step = 0; step < 20 && g.phase === "night"; step += 1) {
        for (const p of g.players) {
          const prompt = g.nightPrompts[p.id];
          if (
            prompt?.kind === "info" &&
            (prompt.title === "Washerwoman" || prompt.title === "Librarian" || prompt.title === "Investigator")
          ) {
            expect(prompt.body).not.toContain(p.name);
          }
        }
        g = applyAction(g, { kind: "host" }, { type: "skipNightWait" });
      }
    }
  });

  it("allows Butler to vote No even before master votes Yes, while blocking Yes", () => {
    const { room, tokens } = seatedRoom(5);
    startRoom(room, room.hostToken);
    advanceThroughNight(room);
    act(room, { hostToken: room.hostToken }, { type: "advancePhase" });
    act(room, { hostToken: room.hostToken }, { type: "openNominations" });

    // Force seat 0 to be Butler with seat 1 as master
    const butler = room.game.players[0]!;
    const master = room.game.players[1]!;
    butler.role = "butler";
    butler.believedRole = "butler";
    butler.poisoned = false;
    butler.masterId = master.id;
    const target = room.game.players[2]!;
    target.role = "chef";

    act(room, { playerToken: tokens[3]!.token }, { type: "nominate", targetId: target.id });
    const butlerView = viewFor(room, { playerToken: tokens[0]!.token }) as PlayerView;
    expect(butlerView.you.canVote).toBe(true);
    expect(butlerView.you.canVoteYes).toBe(false);

    // Voting Yes before master should fail, voting No should succeed
    expect(() => act(room, { playerToken: tokens[0]!.token }, { type: "vote", yes: true })).toThrow();
    act(room, { playerToken: tokens[0]!.token }, { type: "vote", yes: false });
    expect((viewFor(room, { playerToken: tokens[0]!.token }) as PlayerView).you.hasVoted).toBe(true);
  });

  it("records structured lastSlayerShot event and slayer log kind on hit and miss", () => {
    const { room, tokens } = seatedRoom(5);
    startRoom(room, room.hostToken);
    advanceThroughNight(room);
    act(room, { hostToken: room.hostToken }, { type: "advancePhase" });

    const imp = room.game.players.find((p) => p.role === "imp")!;
    const others = room.game.players.filter((p) => p.id !== imp.id);
    for (const p of others) {
      p.role = "chef";
      p.believedRole = "chef";
      p.poisoned = false;
    }
    const shooter = others[0]!;
    const slayer = others[1]!;
    slayer.role = "slayer";
    slayer.believedRole = "slayer";
    const tokenOf = (id: string) => tokens.find((t) => t.id === id)!.token;

    // Miss when non-slayer shoots slayer
    act(room, { playerToken: tokenOf(shooter.id) }, { type: "slayerShot", targetId: slayer.id });
    expect(room.game.lastSlayerShot?.hit).toBe(false);
    expect(room.game.lastSlayerShot?.targetId).toBe(slayer.id);
    expect(room.game.publicLog.at(-1)?.kind).toBe("slayer");

    // Hit when real sober Slayer shoots Imp
    act(room, { playerToken: tokenOf(slayer.id) }, { type: "slayerShot", targetId: imp.id });
    expect(room.game.lastSlayerShot?.hit).toBe(true);
    expect(room.game.lastSlayerShot?.targetId).toBe(imp.id);
    expect(room.game.phase).toBe("gameover");
    expect(room.game.winner).toBe("good");
  });

  it("does not reveal night kills on host or player views until dawn", () => {
    const { room, tokens } = seatedRoom(6);
    startRoom(room, room.hostToken);
    // Simulate a night kill during Night 1 (still in night phase)
    const victim = room.game.players.find((p) => p.role !== "imp")!;
    const victimIndex = room.game.players.findIndex((p) => p.id === victim.id);
    victim.alive = false;
    victim.ghostVoteAvailable = true;
    room.game.nightActions.deathsTonight.push(victim.id);

    // While still night, both hostView and victim's playerView must still show alive
    const hvNight = viewFor(room, { hostToken: room.hostToken });
    expect(hvNight.seats.find((s) => s.id === victim.id)?.alive).toBe(true);
    expect(hvNight.seats.find((s) => s.id === victim.id)?.ghostVoteAvailable).toBe(false);
    expect(hvNight.livingCount).toBe(6);

    const pvNight = viewFor(room, { playerToken: tokens[victimIndex]!.token }) as PlayerView;
    expect(pvNight.you.alive).toBe(true);
    expect(pvNight.you.ghostVoteAvailable).toBe(false);

    // Once night ends (dawn), the death is revealed
    advanceThroughNight(room);
    expect(room.game.phase).toBe("dawn");
    const hvDawn = viewFor(room, { hostToken: room.hostToken });
    expect(hvDawn.seats.find((s) => s.id === victim.id)?.alive).toBe(false);
    expect(hvDawn.seats.find((s) => s.id === victim.id)?.ghostVoteAvailable).toBe(true);
    expect(hvDawn.livingCount).toBe(5);
  });

  it("ignores known ghosts when advancing night ready check-ins", () => {
    const { room, tokens } = seatedRoom(6);
    room.game.rngSeed = 7;
    startRoom(room, room.hostToken);
    advanceThroughNight(room);
    act(room, { hostToken: room.hostToken }, { type: "advancePhase" });
    // Kill a non-demon player on Day 1 so Night 2 has a known ghost
    const ghost = room.game.players.find((p) => p.role !== "imp")!;
    ghost.alive = false;
    ghost.ghostVoteAvailable = true;
    act(room, { hostToken: room.hostToken }, { type: "endDay" });
    act(room, { hostToken: room.hostToken }, { type: "advancePhase" });
    expect(room.game.phase).toBe("night");
    expect(room.game.nightNumber).toBe(2);

    const startRound = room.game.nightRound;
    const tokenOf = (id: string) => tokens.find((t) => t.id === id)!.token;
    // Have only living players ready/act on this step (ghost never taps Ready)
    const living = room.game.players.filter((p) => p.alive);
    for (const p of living) {
      if (room.game.phase !== "night" || room.game.nightRound !== startRound) break;
      const prompt = room.game.nightPrompts[p.id];
      if (!prompt || prompt.kind === "sleep" || prompt.kind === "ready") {
        act(room, { playerToken: tokenOf(p.id) }, { type: "nightReady" });
      } else if (prompt.kind === "choose") {
        const candidates = room.game.players.filter((c) =>
          !(prompt.forbiddenIds ?? []).includes(c.id) && (prompt.allowDead || c.alive) && (prompt.allowSelf !== false || c.id !== p.id),
        );
        const pickIds = candidates.slice(0, prompt.chooseCount ?? 1).map((c) => c.id);
        act(room, { playerToken: tokenOf(p.id) }, { type: "nightChoose", targetIds: pickIds });
        if (room.game.phase === "night" && room.game.nightPrompts[p.id]?.kind === "info") {
          act(room, { playerToken: tokenOf(p.id) }, { type: "nightConfirm" });
        }
      } else {
        act(room, { playerToken: tokenOf(p.id) }, { type: "nightConfirm" });
      }
    }
    // Step must have advanced without waiting for the ghost!
    expect(room.game.phase !== "night" || room.game.nightRound !== startRound).toBe(true);
  });

  it("batches Night 1 into at most 2 check-ins (1 without Poisoner) and Night 2+ into at most 3", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const { room } = seatedRoom(10);
      room.game.rngSeed = seed * 1337;
      startRoom(room, room.hostToken);
      const hasPoisoner = room.game.players.some(
        (p) => p.role === "poisoner" || (p.role === "drunk" && p.believedRole === "poisoner"),
      );
      let night1Rounds = 0;
      while (room.game.phase === "night") {
        night1Rounds += 1;
        act(room, { hostToken: room.hostToken }, { type: "skipNightWait" });
      }
      expect(night1Rounds).toBeLessThanOrEqual(hasPoisoner ? 2 : 1);

      // Advance to Night 2
      act(room, { hostToken: room.hostToken }, { type: "advancePhase" });
      act(room, { hostToken: room.hostToken }, { type: "endDay" });
      act(room, { hostToken: room.hostToken }, { type: "advancePhase" });
      expect(room.game.phase).toBe("night");

      let night2Rounds = 0;
      while (room.game.phase === "night") {
        night2Rounds += 1;
        act(room, { hostToken: room.hostToken }, { type: "skipNightWait" });
      }
      expect(night2Rounds).toBeLessThanOrEqual(3);
    }
  });

  it("keeps an unused ghost vote available until the hand passes", () => {
    const { room, tokens } = seatedRoom(5);
    startRoom(room, room.hostToken);
    advanceThroughNight(room);
    act(room, { hostToken: room.hostToken }, { type: "advancePhase" });
    act(room, { hostToken: room.hostToken }, { type: "openNominations" });

    // Make seat 0 a ghost with an available ghost vote, and avoid Virgin/Butler quirks
    for (const p of room.game.players) {
      if (p.role !== "imp") {
        p.role = "chef";
        p.believedRole = "chef";
      }
    }
    const ghost = room.game.players.find((p) => p.role !== "imp")!;
    ghost.alive = false;
    ghost.ghostVoteAvailable = true;

    const living = room.game.players.filter((p) => p.alive);
    const tokenOf = (id: string) => tokens.find((t) => t.id === id)!.token;
    act(room, { playerToken: tokenOf(living[0]!.id) }, { type: "nominate", targetId: living[1]!.id });
    expect(room.game.phase).toBe("voting");

    // Living votes alone must not close the ghost’s window.
    for (const p of living) {
      act(room, { playerToken: tokenOf(p.id) }, { type: "vote", yes: false });
    }
    expect(room.game.phase).toBe("voting");
    const turn = room.game.currentNomination!.turns!.find((t) => t.playerId === ghost.id)!;
    tick(room.game, turn.endsAt);
    expect(room.game.phase).toBe("nominations");
    expect(room.game.players.find((p) => p.id === ghost.id)?.ghostVoteAvailable).toBe(true);
    expect(room.game.nominationsToday.at(-1)?.noIds).toContain(ghost.id);
  });

  it("clears onBlock as soon as the day ends so it never lingers into execution, night, or dawn", () => {
    const { room, tokens } = seatedRoom(5);
    startRoom(room, room.hostToken);
    advanceThroughNight(room);
    act(room, { hostToken: room.hostToken }, { type: "advancePhase" });
    act(room, { hostToken: room.hostToken }, { type: "openNominations" });

    for (const p of room.game.players) {
      if (p.role !== "imp") {
        p.role = "chef";
        p.believedRole = "chef";
      }
    }
    const nonImp = room.game.players.filter((p) => p.role !== "imp");
    const tokenOf = (id: string) => tokens.find((t) => t.id === id)!.token;
    act(room, { playerToken: tokenOf(nonImp[0]!.id) }, { type: "nominate", targetId: nonImp[1]!.id });
    for (const p of room.game.players) {
      act(room, { playerToken: tokenOf(p.id) }, { type: "vote", yes: true });
    }
    expect(viewFor(room, { hostToken: room.hostToken }).onBlock?.id).toBe(nonImp[1]!.id);

    // End day -> execution phase: onBlock must be cleared!
    act(room, { hostToken: room.hostToken }, { type: "endDay" });
    expect(room.game.phase).toBe("execution");
    expect(viewFor(room, { hostToken: room.hostToken }).onBlock).toBeNull();
    expect(viewFor(room, { hostToken: room.hostToken }).seats.some((s) => s.isOnBlock)).toBe(false);

    // Advance into Night 2: still null!
    act(room, { hostToken: room.hostToken }, { type: "advancePhase" });
    expect(room.game.phase).toBe("night");
    expect(viewFor(room, { hostToken: room.hostToken }).onBlock).toBeNull();
  });
});
