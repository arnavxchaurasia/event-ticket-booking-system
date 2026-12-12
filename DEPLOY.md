# Deploying the Event Ticket Booking System

The app is three pieces: a **PostgreSQL** database, a **NestJS API** (`apps/api`), and a
static **React/Vite SPA** (`apps/web`). The included [`render.yaml`](./render.yaml) provisions
all three on [Render](https://render.com) from this one repo. Any Postgres + Node host works
the same way — the commands and env vars below are the whole contract.

> Because this is an assessment, the steps use Render's **free tier (`0.1` vCPU, 512 MB RAM)**.
> Free web services sleep after ~15 min idle and cold-start on the next request, so initial API
> responses and cold-start queries may take several seconds — fine for a demo.

---

## Option A — Render Blueprint (recommended, ~10 min)

### 1. Make sure the repo is reachable
Render reads `render.yaml` from your GitHub repo. A **public** repo works out of the box; for a
private one, authorize Render's GitHub app on it.

### 2. Create the Blueprint
Render Dashboard → **New +** → **Blueprint** → pick
`arnavxchaurasia/event-ticket-booking-system`. Render detects `render.yaml` and shows a plan:
one database (`booking-db`) and two services (`booking-api`, `booking-web`). Click **Apply**.

`DATABASE_URL` and `JWT_SECRET` are wired automatically. Three values are intentionally left
blank (they depend on the URLs Render hands out):

| Service | Variable | Set it to |
|---|---|---|
| booking-api | `CORS_ORIGINS` | the SPA's URL, e.g. `https://booking-web.onrender.com` |
| booking-api | `ADMIN_BOOTSTRAP_EMAIL` | the admin login you want, e.g. `admin@demo.com` |
| booking-api | `ADMIN_BOOTSTRAP_PASSWORD` | a strong admin password |
| booking-web | `VITE_API_URL` | the API's URL **+ `/api`**, e.g. `https://booking-api.onrender.com/api` |

### 3. Second pass — wire the two URLs
The API and SPA each need the other's URL, so there's one back-fill after the first deploy:

1. When both services are up, copy their `onrender.com` URLs from the dashboard.
2. **booking-api** → Environment → set `CORS_ORIGINS` to the SPA URL → Save (redeploys).
3. **booking-web** → Environment → set `VITE_API_URL` to the API URL + `/api` → **Manual Deploy**
   (it's a build-time variable, so the SPA must rebuild).

### 4. Admin user — automatic
On every boot the API runs `prisma7 migrate deploy` (schema) and then `npm run db:seed`,
which creates the admin from `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD`. It's
idempotent (a no-op once the admin exists) and best-effort (a seed hiccup can't block
startup), so just set those two env vars on **booking-api** (step 2) and the admin is ready
after the first deploy — **no shell needed** (Render's Shell is a paid feature anyway).

Regular users self-register in the UI; only the admin is bootstrapped this way.

### 5. Smoke test
- `https://<api-url>/api/health` → `200`
- Open the SPA, register, log in, book a ticket, cancel it.
- Log in as the admin → **Manage Events** → create / edit / add-seats / delete.

---

## Option B — any other host (Railway, Fly.io, a VPS)

Provision a Postgres 14+ and point the two apps at it with these exact commands:

**API (`apps/api`)**
```bash
# build
npm install && npx prisma7 generate && npm run build
# release (idempotent) + start
npx prisma7 migrate deploy && node dist/main
```
Env: `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN=1h`, `CORS_ORIGINS=<spa-origin>`,
and (for the one-off seed) `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD`.
The server listens on `$PORT` (default 3000).

**SPA (`apps/web`)**
```bash
VITE_API_URL=https://<api-host>/api npm install && npm run build
# serve the static ./dist with SPA fallback to index.html
```

---

## Notes
- **Migrations & `pg_trgm`:** `prisma7 migrate deploy` runs both migrations, including
  `CREATE EXTENSION IF NOT EXISTS pg_trgm` and the GIN search indexes. Managed Postgres
  (Render, Railway, Fly, Supabase, RDS) all ship `pg_trgm`.
- **Secrets:** never commit a real `.env`. `JWT_SECRET` must be a strong random value in prod
  (Render's `generateValue` handles it). `.env.example` lists every variable.
- **CORS:** `CORS_ORIGINS` is a comma-separated allow-list of exact origins (scheme + host, no
  trailing slash), e.g. `https://booking-web.onrender.com`.
