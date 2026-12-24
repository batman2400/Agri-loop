# Local setup & environment variables

Milestone 1 runs **two independent TypeScript projects** against PostgreSQL (local Docker Compose or Supabase):

- `backend/` — NestJS 11 REST API (`/api/v1`) with Prisma 6 & OpenAPI contract (`backend/openapi.json`)
- `website/` — Next.js 15 App Router frontend

Both projects pin Node.js `24.x` (see `.nvmrc`).

## 1. Environment variables (no secrets committed)

### `backend/.env` (copy from `backend/.env.example`)

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | `development`, `test`, or `production` |
| `PORT` | Local API port (default `3001`) |
| `CORS_ALLOWED_ORIGINS` | Comma-separated allowed browser origins (e.g. `http://localhost:3000`) |
| `DATABASE_URL` | Pooled PostgreSQL runtime URL (Supabase transaction pooler or local Postgres) |
| `DIRECT_URL` | Direct PostgreSQL URL for Prisma migrations |
| `RUNTIME_DATABASE_URL` | Optional non-superuser role (`agriloop_runtime`) URL for RLS integration tests |
| `SUPABASE_URL` | Supabase project URL for JWKS token verification & private Storage |
| `SUPABASE_ANON_KEY` | Supabase public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase key for authorized private Storage signing |
| `SUPABASE_JWT_SECRET` | HS256 JWT secret (used for legacy Supabase tokens or local demo tokens) |
| `SUPABASE_STORAGE_BUCKET` | Private bucket name (default `agriloop-private`) |
| `SUPABASE_STORAGE_MOCK` | `true` for offline/local signed URL mock, `false` for live Supabase Storage |
| `STORAGE_SIGNING_SECRET` | HMAC secret for local mock signed URLs |
| `DEMO_AUTH_ENABLED` | `true` only in local/isolated demo environments (blocked in `production`) |
| `DEMO_RESET_ENABLED` | `true` only in local/isolated demo environments (blocked in `production`) |

### `website/.env.local` (copy from `website/.env.example`)

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | Base URL of the NestJS API without `/api/v1` (default `http://localhost:3001`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (public) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key (public only — never put service role keys here) |
| `NEXT_PUBLIC_DEMO_AUTH_ENABLED` | `true` to display the local Demo Persona Switcher on `/auth/sign-in` |
| `NEXT_PUBLIC_SITE_URL` | Canonical origin of the website (default `http://localhost:3000`) |
| `NEXT_PUBLIC_ALLOW_INDEXING` | Keep `false` on demo/preview builds (`noindex, nofollow` and empty `/sitemap.xml`) |

## 2. Start local PostgreSQL & apply migrations

Requires Docker Desktop running locally (or point `DATABASE_URL`/`DIRECT_URL` at a disposable Supabase database):

```powershell
docker compose up -d
cd backend
copy .env.example .env
npx prisma migrate deploy
npx prisma db seed
npm run test:integration
```

`backend/prisma/docker-init/01-roles.sql` creates the non-superuser `agriloop_runtime` role (`NOBYPASSRLS`) so RLS isolation across consecutive actor sessions can be verified locally.

## 3. Run backend and website locally

Terminal 1 (backend):

```powershell
cd backend
npm run start:dev
```

API base URL: `http://localhost:3001/api/v1`
OpenAPI docs (non-production): `http://localhost:3001/api/v1/docs`

Terminal 2 (website):

```powershell
cd website
npm run dev
```

Website URL: `http://localhost:3000`

## 4. Seeded demo personas

All seeded accounts, organizations, food lots and payments are fictional:

| Email | Role & Fixture |
| --- | --- |
| `operator@demo.agriloop.lk` | Platform Operator (`isOperator: true`) |
| `nimali@demo.agriloop.lk` | Multi-role: Verified Personal Vendor + Manager of Lanka Fresh Bakery + Collector of Colombo Community Kitchen |
| `rohan@demo.agriloop.lk` | Owner of Lanka Fresh Bakery (Approved Vendor Org) |
| `kasun@demo.agriloop.lk` | Staff of Lanka Fresh Bakery (publish & verify only) |
| `amara@demo.agriloop.lk` | Owner of Colombo Community Kitchen (Approved Recipient Org) |
| `dinesh@demo.agriloop.lk` | Manager of Colombo Community Kitchen |
| `suresh@demo.agriloop.lk` | Collector of Colombo Community Kitchen (assigned to fixture pickup `AGRI-DEMO-7K4M`) |
| `dilshan@demo.agriloop.lk` | Owner of Peliyagoda Wholesale Co-op (Pending Vendor Org) |
| `kavindi@demo.agriloop.lk` | Individual buyer + unverified basic personal vendor (3 retail slots) |
| `tharindu@demo.agriloop.lk` | Individual buyer + pending personal wholesale verification |
| `declined.vendor@demo.agriloop.lk` | Declined personal wholesale verification fixture (retains retail access) |

## 5. Independent Vercel deployment notes

Create two independent Vercel projects pointing to the same repository:

1. **Backend project** — Root Directory: `backend/`. Set all backend env vars above (with `DEMO_AUTH_ENABLED=false` and `DEMO_RESET_ENABLED=false` outside isolated demo deployments).
2. **Website project** — Root Directory: `website/`. Set `NEXT_PUBLIC_API_BASE_URL` to the deployed backend project URL. Keep `NEXT_PUBLIC_ALLOW_INDEXING=false` on preview/demo builds.
