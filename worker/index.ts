import { makeRoomCode } from "../src/engine/ids";
import { getScript } from "../src/engine/scripts";
import type { ScriptId } from "../src/engine/types";
import { TownSquareRoom } from "./room";

export { TownSquareRoom };

interface LobbyMeta {
  name?: string;
  phase: string;
  settings: { scriptId: ScriptId };
  seats: unknown[];
}

function rewriteRoomMeta(
  assetResponse: Response,
  origin: string,
  code: string,
  lobby: LobbyMeta,
): Response {
  const scriptName = getScript(lobby.settings.scriptId).name;
  const count = lobby.seats.length;
  const playerLabel = `${count} ${count === 1 ? "player" : "players"}`;
  const statusLabel = lobby.phase === "lobby" ? "in lobby" : "in progress";
  const roomLabel = lobby.name?.trim() ? `"${lobby.name.trim()}"` : `Room ${code}`;
  const title = `Join ${roomLabel} · Town Square`;
  const description = `${scriptName} · ${playerLabel} ${statusLabel} · Room ${code}`;
  const imageUrl = `${origin}/og.jpg`;

  return new HTMLRewriter()
    .on("title", {
      element(el) {
        el.setInnerContent(title);
      },
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute("content", description);
      },
    })
    .on('meta[property="og:title"]', {
      element(el) {
        el.setAttribute("content", title);
      },
    })
    .on('meta[property="og:description"]', {
      element(el) {
        el.setAttribute("content", description);
      },
    })
    .on('meta[property="og:image"]', {
      element(el) {
        el.setAttribute("content", imageUrl);
      },
    })
    .on('meta[name="twitter:title"]', {
      element(el) {
        el.setAttribute("content", title);
      },
    })
    .on('meta[name="twitter:image"]', {
      element(el) {
        el.setAttribute("content", imageUrl);
      },
    })
    .transform(assetResponse);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/api/version") {
      const asset = await env.ASSETS.fetch(new Request(new URL("/version.json", url.origin)));
      const headers = new Headers(asset.headers);
      headers.set("content-type", "application/json");
      headers.set("cache-control", "no-store, no-cache, must-revalidate");
      return new Response(asset.body, { status: asset.status, headers });
    }

    if (request.method === "POST" && url.pathname === "/api/rooms") {
      for (let attempt = 0; attempt < 12; attempt += 1) {
        const code = makeRoomCode();
        const stub = env.ROOMS.getByName(code);
        const created = await stub.fetch("https://room/create", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ code }),
        });
        if (created.status !== 409) return created;
      }
      return Response.json({ error: "Could not allocate a room code" }, { status: 503 });
    }

    const roomMatch = url.pathname.match(/^\/api\/rooms\/([A-Za-z]{4})(?:\/(.*))?$/);
    if (roomMatch) {
      const code = roomMatch[1]!.toUpperCase();
      return env.ROOMS.getByName(code).fetch(request);
    }

    if (url.pathname === "/ws") {
      const code = (url.searchParams.get("code") ?? "").toUpperCase();
      if (!/^[A-Z]{4}$/.test(code)) {
        return new Response("Missing room code", { status: 400 });
      }
      return env.ROOMS.getByName(code).fetch(request);
    }

    if (url.pathname.startsWith("/api/")) {
      return Response.json({ error: "Not found" }, { status: 404 });
    }

    // Inject lobby-specific Open Graph meta tags for shared room links
    const pageRoomMatch =
      request.method === "GET" ? url.pathname.match(/^\/(?:join|play|host)\/([A-Za-z]{4})\/?$/) : null;
    if (pageRoomMatch) {
      const code = pageRoomMatch[1]!.toUpperCase();
      const [assetRes, roomRes] = await Promise.all([
        env.ASSETS.fetch(request),
        env.ROOMS.getByName(code)
          .fetch(`https://room/api/rooms/${code}`)
          .catch(() => null),
      ]);
      if (roomRes?.ok && assetRes.headers.get("content-type")?.includes("text/html")) {
        try {
          const data = (await roomRes.json()) as { lobby?: LobbyMeta };
          if (data.lobby) {
            return rewriteRoomMeta(assetRes, url.origin, code, data.lobby);
          }
        } catch {
          // Fall back to default static HTML
        }
      }
      return assetRes;
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
