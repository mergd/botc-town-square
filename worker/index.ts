import { makeRoomCode } from "../src/engine/ids";
import { TownSquareRoom } from "./room";

export { TownSquareRoom };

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

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
