# Playbook: `backend-api-postgres`

**Use when:** Designing Node/Bun/FastAPI services, PostgreSQL/Supabase schemas, Better Auth sessions, queues, or zero-downtime migrations.

## Engineering Sequence
1. **API Contract First (`addyosmani/api-and-interface-design`, `wshobson/api-design-principles`):** lock request/response schemas (Zod / Pydantic v2), deterministic error envelopes, idempotency keys on mutations, and pagination cursors.
2. **Database & RLS (`supabase-postgres-best-practices`, `postgresql-table-design`):** normalize entities cleanly, add B-tree/GIN/partial indexes matching actual `WHERE`/`ORDER BY` clauses, enforce `NOT NULL` & foreign keys, and enable Supabase **RLS (`auth.uid()`)** on every user-scoped table.
3. **Auth (`better-auth/best-practices`, `google-official/identity/sign-in-with-google-web`):** verify sessions and Google ID tokens server-side on every protected endpoint; never trust client-supplied `userId`/`role`.
4. **Google Official Docs & Catalog (`google-official/developers/retrieving-developer-knowledge`, `finding-google-skills`):** query official Google documentation directly (and fail loudly on 401/403/empty responses rather than guessing); lazy-fetch any additional Google Cloud skill from `google/skills/main/index.json` on demand.
5. **Zero-Downtime Migrations:** additive column/table first -> backfill -> dual-read/write -> cutover -> drop old column.

## Verification Gate
Run integration tests + schema/type checks (`pytest` / `vitest`), then scan via **`super-sec-audit`**.
Read: `engines/supabase-dev/skills/supabase-postgres-best-practices/SKILL.md` · `engines/better-auth/skills/best-practices/SKILL.md` · `engines/google-official/INDEX.md`
