import { makeRoomCode } from "../src/engine/ids";
import { TownSquareRoom } from "./room";

export { TownSquareRoom };

const TTS_SPEAKERS = new Set([
  "draco",
  "odysseus",
  "athena",
  "pandora",
  "orpheus",
  "jupiter",
  "apollo",
  "helena",
] as const);

type TtsSpeaker =
  | "draco"
  | "odysseus"
  | "athena"
  | "pandora"
  | "orpheus"
  | "jupiter"
  | "apollo"
  | "helena";

const DEFAULT_TTS_SPEAKER: TtsSpeaker = "draco";
const MAX_TTS_CHARS = 320;

async function handleTts(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  let rawText = "";
  let rawSpeaker = "";

  if (request.method === "GET") {
    const url = new URL(request.url);
    rawText = url.searchParams.get("text") ?? "";
    rawSpeaker = url.searchParams.get("speaker") ?? "";
  } else if (request.method === "POST") {
    const body = (await request.json().catch(() => null)) as { text?: unknown; speaker?: unknown } | null;
    rawText = typeof body?.text === "string" ? body.text : "";
    rawSpeaker = typeof body?.speaker === "string" ? body.speaker : "";
  } else {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const text = rawText.replace(/\s+/g, " ").trim();
  if (!text) {
    return Response.json({ error: "Missing text" }, { status: 400 });
  }
  if (text.length > MAX_TTS_CHARS) {
    return Response.json({ error: "Text too long" }, { status: 400 });
  }

  const normalizedSpeaker = rawSpeaker.trim().toLowerCase();
  const speaker: TtsSpeaker = TTS_SPEAKERS.has(normalizedSpeaker as TtsSpeaker)
    ? (normalizedSpeaker as TtsSpeaker)
    : DEFAULT_TTS_SPEAKER;

  const cacheKey = new Request(
    `https://tts-cache.local/v1/aura-2-en?speaker=${encodeURIComponent(speaker)}&text=${encodeURIComponent(text)}`,
    { method: "GET" },
  );

  let cache: Cache | null = null;
  try {
    cache = caches.default;
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  } catch {
    cache = null;
  }

  if (!env.AI) {
    return Response.json({ error: "Voice API unavailable" }, { status: 503 });
  }

  try {
    const aiResponse = await env.AI.run(
      "@cf/deepgram/aura-2-en",
      { text, speaker, encoding: "mp3" },
      { returnRawResponse: true },
    );

    if (!aiResponse.ok) {
      return Response.json({ error: "Voice synthesis failed" }, { status: 502 });
    }

    const audioBuffer = await aiResponse.arrayBuffer();
    if (audioBuffer.byteLength === 0) {
      return Response.json({ error: "Empty audio response" }, { status: 502 });
    }

    const response = new Response(audioBuffer, {
      status: 200,
      headers: {
        "content-type": "audio/mpeg",
        "cache-control": "public, max-age=604800, immutable",
      },
    });

    if (cache) {
      ctx.waitUntil(cache.put(cacheKey, response.clone()).catch(() => undefined));
    }

    return response;
  } catch {
    return Response.json({ error: "Voice synthesis failed" }, { status: 502 });
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/api/version") {
      const asset = await env.ASSETS.fetch(new Request(new URL("/version.json", url.origin)));
      const headers = new Headers(asset.headers);
      headers.set("content-type", "application/json");
      headers.set("cache-control", "no-store, no-cache, must-revalidate");
      return new Response(asset.body, { status: asset.status, headers });
    }

    if ((request.method === "GET" || request.method === "POST") && url.pathname === "/api/tts") {
      return handleTts(request, env, ctx);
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
