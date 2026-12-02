# Playbook: `cloudflare-edge-workers`

**Use when:** Building Cloudflare Workers, Durable Objects (SQLite DO / coordination), D1/R2/KV storage, Turnstile protection, or deploying Astro/Next.js/Hono onto Cloudflare.

## Engineering Sequence
1. **Runtime Fit (`cloudflare-dev/cloudflare`, `durable-objects`):** keep stateless HTTP/proxy handlers in standard Workers; move stateful locks, WebSockets, cron alarms, and per-tenant SQLite state into Durable Objects.
2. **CLI & Local Parity:** test locally with `npx wrangler dev`, manage typed secrets via `wrangler secret put` (never commit `.dev.vars`), use `cf` CLI where applicable (`cloudflare-dev/cf-cli`).
3. **Bot & Edge Hardening (`turnstile-spin`, `web-perf`):** protect forms/auth with Cloudflare Turnstile + server-side `siteverify`; tune `Cache-Control` headers cleanly at the edge.

## Verification Gate
```bash
npx wrangler types && npx wrangler deploy --dry-run
```
Read: `engines/cloudflare-dev/skills/cloudflare/SKILL.md` · `engines/cloudflare-dev/skills/durable-objects/SKILL.md`
