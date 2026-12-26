export interface HostSession {
  code: string;
  hostToken: string;
}

export interface PlayerSession {
  code: string;
  token: string;
  playerId: string;
  name: string;
  kind?: "player" | "spectator" | "traveller";
}

const HOST_KEY = "town-square-host";
const PLAYER_KEY = "town-square-player";

export function saveHost(session: HostSession) {
  localStorage.setItem(HOST_KEY, JSON.stringify(session));
  localStorage.setItem(`${HOST_KEY}:${session.code}`, session.hostToken);
}

export function loadHost(code?: string): HostSession | null {
  try {
    if (code) {
      const upper = code.toUpperCase();
      const token = localStorage.getItem(`${HOST_KEY}:${upper}`);
      if (token) return { code: upper, hostToken: token };
      const raw = localStorage.getItem(HOST_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as HostSession;
      return parsed.code?.toUpperCase() === upper ? parsed : null;
    }
    const raw = localStorage.getItem(HOST_KEY);
    return raw ? (JSON.parse(raw) as HostSession) : null;
  } catch {
    return null;
  }
}

export function savePlayer(session: PlayerSession) {
  localStorage.setItem(PLAYER_KEY, JSON.stringify(session));
  localStorage.setItem(`${PLAYER_KEY}:${session.code.toUpperCase()}`, JSON.stringify(session));
}

export function loadPlayer(code: string): PlayerSession | null {
  try {
    const raw = localStorage.getItem(`${PLAYER_KEY}:${code.toUpperCase()}`);
    return raw ? (JSON.parse(raw) as PlayerSession) : null;
  } catch {
    return null;
  }
}

export function clearPlayer(code: string) {
  localStorage.removeItem(`${PLAYER_KEY}:${code.toUpperCase()}`);
}
