# WO-002 (DETAILED) — Backend scaffold: NestJS + Prisma + Postgres

> **For the builder (Kilo Code / Nemotron).** Do ONLY this work order. Follow the steps exactly. Do not add features from later work orders. Read `docs/HANDOFF.md` first. All conventions come from `docs/API-CONTRACT.md` — do not invent any.
>
> **Prerequisite:** WO-001 is done (repo initialized, folders exist). If `apps/api` does not exist yet, create it in this WO.

## Goal
A running NestJS backend connected to a real PostgreSQL via Prisma, with a `/health` endpoint, strict TypeScript, lint/format, and all npm scripts. **No business logic yet** — just the skeleton wired up and provably working.

## Exact steps

### 1. Postgres via Docker (root of repo)
Create `docker-compose.yml`:
```yaml
services:
  db:
    image: postgres:16
    container_name: booking_db
    restart: unless-stopped
    environment:
      POSTGRES_USER: booking
      POSTGRES_PASSWORD: booking
      POSTGRES_DB: booking
    ports:
      - "5432:5432"
    volumes:
      - booking_pgdata:/var/lib/postgresql/data
volumes:
  booking_pgdata:
```
Run it: `docker compose up -d`.

### 2. Scaffold NestJS in `apps/api`
```
npx @nestjs/cli new api --package-manager npm --skip-git
```
(Generate it so the result lives at `apps/api`. If the CLI creates a nested folder, move contents so the NestJS app root is `apps/api`.)

### 3. `apps/api/tsconfig.json` — turn on strict mode
Ensure these compilerOptions are present:
```json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "forceConsistentCasingInFileNames": true
  }
}
```

### 4. Prisma
```
cd apps/api
npm install prisma --save-dev
npm install @prisma/client
npx prisma init --datasource-provider postgresql
```
Set `apps/api/.env` → `DATABASE_URL="postgresql://booking:booking@localhost:5432/booking?schema=public"`.
Leave `schema.prisma` models empty for now (models come in WO-020). Add `prisma generate` to a postinstall or run it manually.

Create a `PrismaService` (`apps/api/src/prisma/prisma.service.ts`) that extends `PrismaClient`, connects `onModuleInit`, disconnects `onModuleDestroy`, and a `PrismaModule` that provides+exports it (global).

### 5. Health endpoint
Create `apps/api/src/health/health.controller.ts`:
```ts
import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  @Get()
  check() {
    return { status: 'ok' };
  }
}
```
Register it in a module imported by `AppModule`. Keep the global route prefix as `api` (set `app.setGlobalPrefix('api')` in `main.ts`), so the route is **`GET /api/health`**.

### 6. Global setup in `main.ts`
- `app.setGlobalPrefix('api')`
- Global `ValidationPipe` with `{ whitelist: true, forbidNonWhitelisted: true, transform: true }`
- CORS enabled (origin from env `CORS_ORIGIN`, default `http://localhost:5173`)
- Listen on `process.env.PORT ?? 3000`

### 7. ESLint + Prettier
NestJS ships these. Confirm `npm run lint` and formatting work. Add a `.prettierrc` if missing (`{ "singleQuote": true, "trailingComma": "all" }`).

### 8. npm scripts (`apps/api/package.json`)
Ensure these exist and work:
```
"start:dev", "build", "lint", "format", "typecheck", "test", "test:watch"
```
`typecheck` = `tsc --noEmit`.

### 9. `.env.example` (repo root OR apps/api — document which)
```
DATABASE_URL="postgresql://booking:booking@localhost:5432/booking?schema=public"
JWT_SECRET="change-me-in-prod"
JWT_EXPIRES_IN="1h"
PORT=3000
CORS_ORIGIN="http://localhost:5173"
ADMIN_BOOTSTRAP_EMAIL="admin@example.com"
ADMIN_BOOTSTRAP_PASSWORD="change-me"
```

## Verify before you commit (acceptance)
- [ ] `docker compose up -d` starts Postgres, `docker ps` shows it healthy.
- [ ] `cd apps/api && npm run start:dev` boots with no errors.
- [ ] `curl http://localhost:3000/api/health` → `{"status":"ok"}`.
- [ ] `npm run lint` clean. `npm run typecheck` clean. `npm run build` succeeds.
- [ ] Prisma connects (no connection error on boot).

## Commit (co-author trailer required)
This WO is scaffolding, so it's a normal commit (no RED/GREEN cycle — there's no behavior to test yet beyond the smoke test; a simple health e2e test is optional-good):
```
chore(api): scaffold NestJS + Prisma + Postgres with health endpoint

Scaffolded the backend skeleton, wired Prisma to a dockerized Postgres,
added global validation + api prefix, and a /api/health smoke endpoint.

Co-authored-by: Kilo Code (Nemotron 3.5) <AI@users.noreply.github.com>
```

## Report back (to the orchestrator)
1. Commit hash + message.
2. Output of the health curl.
3. Any deviation from these steps and why.
4. Confirm: did any file under a future `domain/` folder get framework imports? (Should be none — none exist yet.)

## Do NOT (scope guard)
- Do NOT create any Prisma models/tables (that's WO-020).
- Do NOT add auth, events, or bookings code.
- Do NOT add Testcontainers yet (that's WO-003).
- Do NOT install extra libraries beyond: @nestjs/cli output, prisma, @prisma/client.

---

## Next in queue after this: WO-003 (test harness + Testcontainers)
Keep that WO from `docs/WORKORDERS.md` ready. I'll produce a detailed version like this one when WO-002 lands.
