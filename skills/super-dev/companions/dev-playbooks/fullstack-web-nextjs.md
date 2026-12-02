# Playbook: `fullstack-web-nextjs`

**Use when:** Building or refactoring React / Next.js App Router applications, TypeScript UIs, Vercel deployments, or Core Web Vitals optimization.

## Engineering Sequence
1. **Architecture & Composition (`vercel-dev/composition-patterns`):** keep Server Components as default boundary; push `"use client"` strictly to interactive leaves; eliminate request waterfalls with `Promise.all` or Suspense streaming.
2. **Data & Mutations:** validate every Server Action / Route Handler payload with Zod; separate DB queries cleanly into typed service modules; use explicit cache tags (`revalidateTag`).
3. **Performance (`vercel-optimize`, `addyosmani/performance-optimization`):** minimize client JS bundle (`next/dynamic` on heavy editors/charts), lock image dimensions (`next/image`), verify zero layout shift (CLS).
4. **UI Styling Hand-Off:** apply minimalist tokens via **`super-ui`** (`linear-precision-dark`, `swiss-editorial-light`, or `tahoe-inset-workspace`).

## Verification Gate
```bash
npx next typegen && npm run lint && npm run build
```
Read: `engines/vercel-dev/skills/react-best-practices/SKILL.md` · `engines/vercel-dev/skills/deploy-to-vercel/SKILL.md`
