# SmenaOS

SmenaOS is a multi-tenant SaaS for small businesses.

Core promise:

> Close a shift in minutes instead of spending 1–2 hours on manual reconciliation.

## Product principles

- Keep employee workflows extremely fast.
- Mobile-first for employees.
- Desktop-first dashboard for owners.
- Do not turn the product into a full ERP.
- Shift management is the core feature.
- Prefer simple business rules over configurable enterprise abstractions.

## Engineering

- Next.js App Router
- React
- TypeScript
- PostgreSQL + Drizzle ORM, self-hosted Better Auth
- Tailwind + shadcn/ui
- TanStack Query
- React Hook Form + Zod
- Vitest + Playwright

Prefer Server Components by default.

Avoid unnecessary `useEffect`.

Keep business logic outside JSX.

Every tenant-owned entity must be scoped by `business_id`.

Never trust `business_id` received directly from the client without authorization checks.

Use PostgreSQL RLS as an additional security layer. Runtime queries use smena_backend and SET LOCAL ROLE smena_app with the identity derived from a verified server session. Never use the migration administrator connection in request handlers.

## AI-generated code

AI output must be treated as draft code.

Before accepting changes:
- inspect architecture
- check edge cases
- run typecheck
- run lint
- run tests

Never make unrelated refactors while implementing a feature.
