import { useCallback, useEffect, useRef, useState } from "react";
import { fetchRoom, type LobbySnapshot, type RoomPayload } from "./api";
import type { HostView, PlayerView, SpectatorView } from "@/engine/types";

export function useRoom(
  code: string,
  auth: { hostToken?: string; playerToken?: string },
  enabled = true,
) {
  const [lobby, setLobby] = useState<LobbySnapshot | null>(null);
  const [view, setView] = useState<HostView | PlayerView | SpectatorView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const authRef = useRef(auth);
  authRef.current = auth;
  const lastRev = useRef(0);

  // HTTP replies can arrive after a newer socket push; applying one would show a finished check-in.
  const applyPayload = useCallback((payload: Pick<RoomPayload, "lobby" | "view">) => {
    if (payload.lobby.rev < lastRev.current) return;
    lastRev.current = payload.lobby.rev;
    setLobby(payload.lobby);
    if (payload.view) setView(payload.view);
  }, []);

  useEffect(() => {
    if (!code || !enabled) return;
    let closed = false;
    lastRev.current = 0;
    let socket: WebSocket | null = null;
    let current: WebSocket | null = null;
    let poll: number | null = null;
    let reconnect: number | null = null;
    let ping: number | null = null;

    const apply = (payload: RoomPayload) => {
      if (closed) return;
      applyPayload(payload);
      setError(null);
    };

    const refresh = async () => {
      try {
        apply(await fetchRoom(code, authRef.current));
      } catch (err) {
        if (!closed) setError(err instanceof Error ? err.message : "Could not load room");
      }
    };

    const stopPoll = () => {
      if (poll !== null) {
        window.clearInterval(poll);
        poll = null;
      }
    };

    const startPoll = () => {
      if (poll !== null || closed) return;
      poll = window.setInterval(() => void refresh(), 1500);
    };

    const connect = () => {
      if (closed) return;
      const params = new URLSearchParams({ code });
      if (authRef.current.hostToken) params.set("hostToken", authRef.current.hostToken);
      if (authRef.current.playerToken) params.set("playerToken", authRef.current.playerToken);
      const protocol = window.location.protocol === "https:" ? "wss" : "ws";
      const ws = new WebSocket(`${protocol}://${window.location.host}/ws?${params.toString()}`);
      socket = ws;
      current = ws;
      ws.onopen = () => {
        stopPoll();
        if (ping !== null) window.clearInterval(ping);
        ping = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) ws.send("ping");
        }, 25000);
      };
      ws.onmessage = (event) => {
        if (event.data === "pong") return;
        const message = JSON.parse(event.data) as {
          type: string;
          view?: HostView | PlayerView | SpectatorView;
          lobby?: LobbySnapshot;
          error?: string;
        };
        if (message.type === "state") {
          if (message.lobby) applyPayload({ lobby: message.lobby, view: message.view });
          setError(null);
        } else if (message.type === "error") {
          if (message.lobby) setLobby(message.lobby);
          setError(message.error ?? "Unable to load room");
        }
      };
      ws.onerror = () => {
        ws.close();
      };
      ws.onclose = () => {
        if (current !== ws) return;
        if (ping !== null) {
          window.clearInterval(ping);
          ping = null;
        }
        if (closed) return;
        startPoll();
        reconnect = window.setTimeout(connect, 800);
      };
    };

    void refresh();
    connect();

    return () => {
      closed = true;
      stopPoll();
      if (reconnect !== null) window.clearTimeout(reconnect);
      if (ping !== null) window.clearInterval(ping);
      socket?.close();
    };
  }, [code, auth.hostToken, auth.playerToken, enabled, applyPayload]);

  return { lobby, view, error, applyPayload, setLobby };
}

export function formatMs(ms: number | null | undefined) {
  if (ms == null) return "0:00";
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
