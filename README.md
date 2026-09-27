# SmenaOS

Multi-tenant SaaS for fast shift reconciliation in small businesses.

## Local setup

Requirements: Node.js 22+, npm, Docker Desktop, and a Supabase project or the local Supabase stack.

```bash
npm install
copy .env.example .env.local
npx supabase start
npm run dev
```

After `supabase start`, copy the local API URL and publishable key into `.env.local`.

## Quality checks

```bash
npm run typecheck
npm run lint
npm test
npm run build
npx supabase test db
```

## Architecture

- Next.js App Router with Server Components by default.
- Supabase Auth with cookie-based SSR and verified claims.
- PostgreSQL RLS plus explicit grants for tenant isolation.
- Feature-based application modules under `src/features`.
- `business_id` on every tenant-owned row.

See [AGENTS.md](./AGENTS.md) for the project rules.
