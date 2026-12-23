# AgriLoop website

This directory is the project root for the responsive Next.js App Router web MVP (`website/`). Keep the application source, package manifest, lockfile and web tests here.

- Calls the separately deployed NestJS REST API (`/api/v1`) configured via `NEXT_PUBLIC_API_BASE_URL`.
- Uses Supabase Auth for email/password and Google sign-in and sends the session access token to NestJS for authenticated actions.
- In local/demo environments (`NEXT_PUBLIC_DEMO_AUTH_ENABLED=true`), provides a persona switcher backed by `POST /api/v1/auth/demo-token` (strictly disabled in production).
- Keeps backend code, database migrations and server credentials outside this directory.
- Defaults all pages to `noindex, nofollow` unless `NEXT_PUBLIC_ALLOW_INDEXING=true` is explicitly enabled after launch readiness review.
- Displays the persistent `Demo · Fictional food and payments` banner globally.

## Local commands

```powershell
cd website
npm ci
copy .env.example .env.local
npm run dev
```

Verification:

```powershell
npm run typecheck
npm run lint
npm run build
npm run test:e2e
```

See [local setup](../docs/local-setup.md), [product requirements](../docs/01-product-requirements.md), [implementation plan](../docs/04-implementation-plan.md) and [UI/UX guide](../docs/05-ui-ux.md).
