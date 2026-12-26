import QRCode from "qrcode";
import type { ClientAction, HostView, PlayerStanding, PlayerView, RoomSettings, SpectatorView } from "@/engine/types";

export interface LobbySeat {
  id: string;
  name: string;
  seat: number;
  connected: boolean;
  isBot?: boolean;
}

export interface LobbySnapshot {
  code: string;
  name: string | null;
  rev: number;
  phase: string;
  designatedHostId: string | null;
  settings: RoomSettings;
  seats: LobbySeat[];
  standings?: PlayerStanding[];
}

export interface RoomPayload {
  lobby: LobbySnapshot;
  view?: HostView | PlayerView | SpectatorView;
  role?: "host" | "player" | "guest" | "spectator";
  playerId?: string;
  error?: string;
}

export type AuthInput = string | { hostToken?: string; playerToken?: string };

function authHeaders(auth: AuthInput, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  if (typeof auth === "string") {
    headers["x-host-token"] = auth;
  } else {
    if (auth.hostToken) headers["x-host-token"] = auth.hostToken;
    if (auth.playerToken) headers["x-player-token"] = auth.playerToken;
  }
  return headers;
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
  return parse(await fetch(`/api/rooms/${code}`, { headers: authHeaders(auth) })) as Promise<RoomPayload>;
}

export async function joinRoom(
  code: string,
  name: string,
  token?: string,
  kind: "player" | "spectator" | "traveller" = "player",
) {
  return parse(
    await fetch(`/api/rooms/${code}/join`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, token, kind }),
    }),
  ) as Promise<{ playerId: string; token: string; kind: "player" | "spectator" | "traveller"; lobby: LobbySnapshot }>;
}

export async function updateLobby(
  code: string,
  auth: AuthInput,
  patch: {
    name?: string | null;
    settings?: Partial<RoomSettings>;
    order?: string[];
    kickId?: string;
    rename?: { playerId: string; name: string };
    designatedHostId?: string | null;
    addBots?: number;
    clearBots?: boolean;
  },
) {
  return parse(
    await fetch(`/api/rooms/${code}/lobby`, {
      method: "POST",
      headers: authHeaders(auth, { "content-type": "application/json" }),
      body: JSON.stringify(patch),
    }),
  ) as Promise<RoomPayload>;
}

export async function startRoom(code: string, auth: AuthInput) {
  return parse(
    await fetch(`/api/rooms/${code}/start`, {
      method: "POST",
      headers: authHeaders(auth),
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
