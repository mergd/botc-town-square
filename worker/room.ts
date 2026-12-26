import { DurableObject } from "cloudflare:workers";
import {
  act,
  createRoomRecord,
  joinRoom,
  lobbySnapshot,
  nextAlarmAt,
  roomExpired,
  setConnected,
  startRoom,
  tickRoom,
  updateLobby,
  viewFor,
  type RoomRecord,
} from "../src/server/store";
import { secretsMatch } from "../src/engine/ids";
import type { ClientAction, RoomSettings } from "../src/engine/types";

interface SocketAuth {
  hostToken?: string;
  playerToken?: string;
}

export class TownSquareRoom extends DurableObject<Env> {
  private room: RoomRecord | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    ctx.blockConcurrencyWhile(async () => {
      this.room = (await this.ctx.storage.get<RoomRecord>("room")) ?? null;
    });
  }

  async fetch(request: Request): Promise<Response> {
    await this.loadRoom();
    const url = new URL(request.url);

    if (request.method === "POST" && url.pathname === "/create") {
      if (this.room && !roomExpired(this.room)) {
        return json({ error: "Room code taken" }, 409);
      }
      const body = (await request.json()) as { code: string };
      this.room = createRoomRecord(body.code);
      await this.persist();
      return json({
        code: this.room.code,
        hostToken: this.room.hostToken,
        lobby: lobbySnapshot(this.room),
      });
    }

    if (!this.room) {
      return json({ error: "Room not found" }, 404);
    }
    if (roomExpired(this.room)) {
      this.room = null;
      await this.ctx.storage.deleteAll();
      return json({ error: "Room not found" }, 404);
    }

    if (request.headers.get("Upgrade") === "websocket") {
      return this.acceptSocket(request);
    }

    try {
      const changed = tickRoom(this.room);
      const willMutate = request.method !== "GET" || changed;
      if (willMutate) {
        this.room.rev = (this.room.rev ?? 0) + 1;
      }
      const response = await this.handleApi(request);
      if (willMutate) {
        await this.persist(false);
        this.broadcast();
      }
      return response;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Request failed";
      return json({ error: message }, 400);
    }
  }

  async alarm(): Promise<void> {
    await this.loadRoom();
    if (!this.room) return;
    if (roomExpired(this.room)) {
      this.room = null;
      await this.ctx.storage.deleteAll();
      for (const socket of this.ctx.getWebSockets()) {
        socket.close(1000, "Room expired");
      }
      return;
    }
    const changed = tickRoom(this.room);
    await this.persist(changed);
    if (changed) this.broadcast();
  }

  async webSocketMessage(): Promise<void> {
    // Clients send game actions over HTTP; sockets only receive state.
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    await this.loadRoom();
    const auth = ws.deserializeAttachment() as SocketAuth | null;
    const stillOpen = this.ctx
      .getWebSockets()
      .some(
        (other) =>
          other !== ws &&
          other.readyState === WebSocket.OPEN &&
          (other.deserializeAttachment() as SocketAuth | null)?.playerToken === auth?.playerToken,
      );
    if (this.room && auth?.playerToken && !stillOpen) {
      setConnected(this.room, auth.playerToken, false);
      await this.persist();
      this.broadcast();
    }
    if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) {
      ws.close(code, reason);
    } else {
      ws.close();
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    ws.close(1011, "WebSocket error");
  }

  private async loadRoom(): Promise<void> {
    if (this.room) return;
    this.room = (await this.ctx.storage.get<RoomRecord>("room")) ?? null;
  }

  private async acceptSocket(request: Request): Promise<Response> {
    if (!this.room) return json({ error: "Room not found" }, 404);
    const url = new URL(request.url);
    const hostToken = url.searchParams.get("hostToken") ?? undefined;
    const playerToken = url.searchParams.get("playerToken") ?? undefined;
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ hostToken, playerToken } satisfies SocketAuth);
    if (playerToken) setConnected(this.room, playerToken, true);
    await this.persist();
    if (playerToken) this.broadcast();
    else this.sendView(server, { hostToken });
    return new Response(null, { status: 101, webSocket: client });
  }

  private async handleApi(request: Request): Promise<Response> {
    const room = this.room!;
    const url = new URL(request.url);
    const hostToken = request.headers.get("x-host-token") ?? url.searchParams.get("hostToken") ?? undefined;
    const playerToken =
      request.headers.get("x-player-token") ?? url.searchParams.get("playerToken") ?? undefined;
    const rest = url.pathname.replace(/^\/api\/rooms\/[A-Za-z]{4}\/?/, "");

    if (request.method === "GET" && rest === "") {
      const lobby = lobbySnapshot(room);
      if (secretsMatch(hostToken, room.hostToken)) {
        return json({ lobby, view: viewFor(room, { hostToken }), role: "host" });
      }
      if (playerToken) {
        const seat = room.seats.find((s) => secretsMatch(s.token, playerToken));
        if (seat) {
          if (room.game.phase === "lobby" || room.game.players.length === 0) {
            return json({ lobby, role: "player", playerId: seat.id });
          }
          return json({
            lobby,
            view: viewFor(room, { playerToken }),
            role: "player",
            playerId: seat.id,
          });
        }
        const spectator = (room.spectators ?? []).find((s) => secretsMatch(s.token, playerToken));
        if (!spectator) return json({ error: "Unknown player" }, 401);
        return json({
          lobby,
          view: viewFor(room, { playerToken }),
          role: "spectator",
          playerId: spectator.id,
        });
      }
      return json({ lobby, role: "guest" });
    }

    if (request.method === "POST" && rest === "join") {
      const body = (await request.json()) as {
        name?: string;
        token?: string;
        kind?: "player" | "spectator" | "traveller";
      };
      const joined = joinRoom(room, body.name ?? "", body.token, body.kind ?? "player");
      return json({
        playerId: joined.playerId,
        token: joined.token,
        kind: joined.kind,
        lobby: lobbySnapshot(room),
      });
    }

    if (request.method === "POST" && rest === "lobby") {
      const body = (await request.json()) as {
        settings?: Partial<RoomSettings>;
        order?: string[];
        kickId?: string;
        rename?: { playerId: string; name: string };
        designatedHostId?: string | null;
      };
      updateLobby(room, { hostToken, playerToken }, body);
      return json({ lobby: lobbySnapshot(room) });
    }

    if (request.method === "POST" && rest === "start") {
      startRoom(room, { hostToken, playerToken });
      return json({ lobby: lobbySnapshot(room), view: viewFor(room, { hostToken, playerToken }) });
    }

    if (request.method === "POST" && rest === "action") {
      const body = (await request.json()) as { action: ClientAction };
      act(room, { hostToken, playerToken }, body.action);
      const view = secretsMatch(hostToken, room.hostToken)
        ? viewFor(room, { hostToken })
        : viewFor(room, { playerToken });
      return json({ lobby: lobbySnapshot(room), view });
    }

    if (request.method === "POST" && rest === "presence") {
      const body = (await request.json()) as { connected?: boolean };
      if (playerToken) setConnected(room, playerToken, body.connected !== false);
      return json({ ok: true });
    }

    return json({ error: "Not found" }, 404);
  }

  private async persist(bumpRev = true): Promise<void> {
    if (!this.room) return;
    if (bumpRev) this.room.rev = (this.room.rev ?? 0) + 1;
    await this.ctx.storage.put("room", this.room);
    const alarmAt = nextAlarmAt(this.room);
    if (alarmAt) await this.ctx.storage.setAlarm(Math.max(alarmAt, Date.now() + 250));
  }

  private broadcast(): void {
    if (!this.room) return;
    for (const socket of this.ctx.getWebSockets()) {
      const auth = (socket.deserializeAttachment() as SocketAuth | null) ?? {};
      this.sendView(socket, auth);
    }
  }

  private sendView(socket: WebSocket, auth: SocketAuth): void {
    if (!this.room) return;
    try {
      const view = viewFor(this.room, auth);
      socket.send(JSON.stringify({ type: "state", view, lobby: lobbySnapshot(this.room) }));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to load room";
      socket.send(JSON.stringify({ type: "error", error: message, lobby: lobbySnapshot(this.room) }));
    }
  }
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}
