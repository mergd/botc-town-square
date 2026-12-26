import QRCode from "qrcode";
import type { ClientAction, HostView, PlayerView, RoomSettings } from "@/engine/types";

export interface LobbySeat {
  id: string;
  name: string;
  seat: number;
  connected: boolean;
}

export interface LobbySnapshot {
  code: string;
  rev: number;
  phase: string;
  settings: RoomSettings;
  seats: LobbySeat[];
}

export interface RoomPayload {
  lobby: LobbySnapshot;
  view?: HostView | PlayerView;
  role?: "host" | "player" | "guest";
  playerId?: string;
  error?: string;
}

async function parse(res: Response) {
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data;
}

export async function createRoom() {
  return parse(
    await fetch("/api/rooms", { method: "POST" }),
  ) as Promise<{ code: string; hostToken: string; lobby: LobbySnapshot }>;
}

export async function fetchRoom(code: string, auth: { hostToken?: string; playerToken?: string }) {
  const headers: Record<string, string> = {};
  if (auth.hostToken) headers["x-host-token"] = auth.hostToken;
  if (auth.playerToken) headers["x-player-token"] = auth.playerToken;
  return parse(await fetch(`/api/rooms/${code}`, { headers })) as Promise<RoomPayload>;
}

export async function joinRoom(code: string, name: string, token?: string) {
  return parse(
    await fetch(`/api/rooms/${code}/join`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, token }),
    }),
  ) as Promise<{ playerId: string; token: string; lobby: LobbySnapshot }>;
}

export async function updateLobby(
  code: string,
  hostToken: string,
  patch: {
    settings?: Partial<RoomSettings>;
    order?: string[];
    kickId?: string;
    rename?: { playerId: string; name: string };
  },
) {
  return parse(
    await fetch(`/api/rooms/${code}/lobby`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-host-token": hostToken },
      body: JSON.stringify(patch),
    }),
  ) as Promise<RoomPayload>;
}

export async function startRoom(code: string, hostToken: string) {
  return parse(
    await fetch(`/api/rooms/${code}/start`, {
      method: "POST",
      headers: { "x-host-token": hostToken },
    }),
  ) as Promise<RoomPayload>;
}

export async function sendAction(
  code: string,
  auth: { hostToken?: string; playerToken?: string },
  action: ClientAction,
) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (auth.hostToken) headers["x-host-token"] = auth.hostToken;
  if (auth.playerToken) headers["x-player-token"] = auth.playerToken;
  return parse(
    await fetch(`/api/rooms/${code}/action`, {
      method: "POST",
      headers,
      body: JSON.stringify({ action }),
      signal: AbortSignal.timeout(10_000),
    }),
  ) as Promise<RoomPayload>;
}

export async function fetchQr(url: string) {
  const dataUrl = await QRCode.toDataURL(url, { margin: 1, width: 280 });
  return { dataUrl };
}
