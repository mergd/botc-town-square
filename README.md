# Town Square

Unofficial automated Storyteller for Trouble Brewing. Host on a shared screen, join from phones with a 4-letter room code.

## Local

```bash
bun install
bun run build
bunx wrangler dev
```

## Deploy

`wrangler.jsonc` lives at the repo root. After `CLOUDFLARE_API_TOKEN` is set:

```bash
bun install
bun run build
bunx wrangler deploy
```

The Worker serves the SPA from `dist/client` and keeps each room in a Durable Object named by its 4-letter code.
