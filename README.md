# Event Ticket Booking System

A full-stack **Event Ticket Booking System** built with **NestJS + TypeScript + PostgreSQL + Prisma 7** (backend) and **React 18 + Vite + Tailwind CSS + TanStack Query** (frontend), following Hexagonal Architecture (`interface → application → domain`) and strict Red-Green-Refactor TDD.

## Architecture & ADRs

- **Backend (`apps/api`):** Pure TypeScript domain (`Money` in integer cents, `TicketQuantity`, `EventCode`, `Email`, `Event`, `Booking`, `User`), application services (`AuthService`, `EventsService`, `BookingsService`), Prisma 7 + `@prisma/adapter-pg` persistence, `@nestjs/jwt` + `argon2` auth, `@nestjs/throttler`, `helmet`, `nestjs-pino` structured JSON logging with secret redaction.
- **Frontend (`apps/web`):** Editorial dark UI (*Stubhouse*) with `Bricolage Grotesque` + `Hanken Grotesk`, ticket-stub cards, `React.lazy` route code-splitting, `ErrorBoundary`, accessible mobile hamburger menu, and TanStack Query optimistic updates with rollback on server errors.

### Architecture Decision Records
- [ADR-001: Seat concurrency via a single atomic conditional UPDATE](docs/adr/ADR-001-seat-concurrency.md)
- [ADR-002: Rich domain model, value objects, and the Dependency Rule](docs/adr/ADR-002-rich-domain-dependency-rule.md)
- [ADR-003: Scale posture (documented-and-rejected for v1)](docs/adr/ADR-003-scale-posture.md)
- [ADR-004: Delete-with-bookings blocked (409), FK-safe](docs/adr/ADR-004-delete-with-bookings.md)
- [ADR-005: Stateless JWT (access-only), argon2id, and admin bootstrap](docs/adr/ADR-005-stateless-jwt-auth.md)
- [ADR-006: REST over GraphQL](docs/adr/ADR-006-rest-not-graphql.md)

## Concurrency Highlight (No Overselling)

Every seat booking executes a **single atomic conditional `UPDATE`** inside a Prisma transaction ([ADR-001](docs/adr/ADR-001-seat-concurrency.md)):

```sql
UPDATE "events"
   SET "seats_available" = "seats_available" - $1
 WHERE "id" = $2
   AND "seats_available" >= $1;
```

PostgreSQL row locks serialize concurrent `UPDATE`s on the same event row. If 0 rows are affected, `InsufficientSeatsError` (`409 INSUFFICIENT_SEATS`) is thrown and the transaction rolls back—no holds, queues, or app-level mutexes required. Cancellations use an analogous conditional flip (`WHERE id = $1 AND status = 'confirmed'`) so seats are returned exactly once.

## Setup & Run

### Prerequisites
- Node.js 20+ LTS
- Docker + Docker Compose (for local PostgreSQL and Testcontainers integration tests)

### 1. Start PostgreSQL
```bash
cp .env.example .env
docker compose up -d
```

### 2. Backend (`apps/api`)
```bash
cd apps/api
cp ../../.env.example .env
npm install
npx prisma migrate deploy
npm run db:seed            # seeds admin from ADMIN_BOOTSTRAP_EMAIL / ADMIN_BOOTSTRAP_PASSWORD
npm run start:dev          # http://localhost:3000/api
```

Key environment variables (`.env.example`):
- `DATABASE_URL` — PostgreSQL connection string
- `JWT_SECRET`, `JWT_EXPIRES_IN` — JWT signing secret and expiry (default `1h`)
- `CORS_ORIGINS` — comma-separated allowed frontend origins (e.g. `http://localhost:5173`)
- `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD` — initial admin seed credentials

### 3. Frontend (`apps/web`)
```bash
cd apps/web
cp .env.example .env       # VITE_API_URL="http://localhost:3000/api"
npm install
npm run dev                # http://localhost:5173
npm run build              # production build in dist/
```

## Deployment

A [`render.yaml`](./render.yaml) blueprint provisions Postgres + the API + the static SPA on
[Render](https://render.com) from this repo in one step. Full walkthrough (including any
Postgres + Node host) in [`DEPLOY.md`](./DEPLOY.md).

> **Note on Live Demo Performance:** The hosted Render deployment runs on Render's **free tier (`0.1` vCPU, 512 MB RAM)** and spins down after ~15 minutes of inactivity, so cold starts and initial API requests may take a few seconds to load.

## Test Report

| Suite | Command | Result |
|---|---|---|
| Backend Unit (`apps/api`) | `npm run test` | **14 files, 89 tests passed** |
| Backend Integration (`apps/api`, Testcontainers Postgres 16) | `npm run test:int` | **All integration suites green** (includes 20-on-10 concurrency & double-cancel race) |
| Backend Typecheck & Lint (`apps/api`) | `npm run typecheck && npm run lint` | **0 errors, 0 warnings** (`oxlint --type-aware`) |
| Mutation Testing (`apps/api` domain + services) | `npm run test:mutation` | **81.95% total / 84.50% covered** (218/266 mutants killed; 40 error-message string literals & 8 getter/rehydrate mutants left alive) |
| Frontend Unit/Component (`apps/web`, Vitest + RTL) | `npm run test` | **9 files, 36 tests passed** |
| Frontend Lint, Typecheck & Build (`apps/web`) | `npm run lint && npm run typecheck && npm run build` | **0 errors** (`eslint` with `react-hooks` + `tsc -b` + `vite build`) |

### Bundle Code-Splitting (`WO-091`)
- **Before `React.lazy`:** `index.js` = `366.68 kB` (`110.72 kB` gzip)
- **After `React.lazy`:** initial `index.js` = `260.24 kB` (`81.95 kB` gzip), with `AdminPage` (`2.81 kB` gzip), `MyBookingsPage` (`2.17 kB` gzip), `LoginPage` (`1.31 kB` gzip), `RegisterPage` (`1.27 kB` gzip), and form libraries (`26.09 kB` gzip) split into on-demand chunks.

### Search Indexing Verification (`pg_trgm`)
`events.name` and `events.venue` use PostgreSQL `pg_trgm` GIN indexes (`events_name_trgm`, `events_venue_trgm` in migration `20261211170000_add_event_search_indexes`), verified with `EXPLAIN` (`Bitmap Index Scan on events_name_trgm`).

## My AI Usage

- **Tools & Roles:**
  - **Claude** acted as **orchestrator, architect, and reviewer**: authored the per-phase work orders (`docs/wo/PHASE-*.md`), `docs/API-CONTRACT.md`, the frontend design skill (`docs/frontend-design-SKILL.md`), and the correctness-critical RED specs (`auth.service.spec.ts`, `events.service.spec.ts`, `event-search.int.spec.ts`, `bookings.service.spec.ts`, `booking-concurrency.int.spec.ts`, and admin atomic write-path specs).
  - **Antigravity** and **Kilo Code (Nemotron)** acted as **builders**, implementing each work order under strict Red-Green-Refactor (`RED` test commit → `GREEN` implementation commit) and documenting architectural decisions.
- **Reflection:**
  Separating the spec/review role from the builder role caught real production issues early—for example, Prisma 7 requiring `@prisma/adapter-pg` instead of `datasourceUrl`, `JwtModule.register` reading `JWT_SECRET` at import time before test env setup, and `eslint-plugin-react-hooks` catching impure `Date.now()` calls during React render. A final conformance audit by the reviewer also caught the implementation drifting from its own `docs/API-CONTRACT.md` (event update shipped as `PATCH` and add-seats as `/seats { count }` instead of the contracted `PUT` and `/add-seats { seats }`), and a missing admin "update event" form—both reconciled before submission. Running real PostgreSQL via Testcontainers in every integration suite ensured concurrency and `pg_trgm` behavior were verified against the actual database engine rather than mocks.
- **Raw Session Logs:** Stored in `prompts/` as exported by each tool. Per the brief's allowance, only credentials and personal data were redacted (email, JWT tokens, the dev `JWT_SECRET`, the demo password, and local DB credentials); the conversation history is otherwise intact.

## Screenshots

### Events dashboard
Asymmetric ticket-stub grid with live, colour-coded seat availability (green = plenty, amber = running low, red = sold out).

![Events dashboard — desktop](docs/screenshots/events-desktop.jpg)

### Booking modal
Focus-trapped dialog with a ticket stepper capped at availability, a live total, and an optimistic confirm that rolls back on a server rejection.

![Booking modal](docs/screenshots/booking-modal.jpg)

### My Bookings
The signed-in user's reservations with status chips; Cancel appears only on confirmed, not-yet-started bookings.

![My Bookings](docs/screenshots/my-bookings.jpg)

### Admin console (admin only)
Publish events, add seats, and remove unbooked listings. Hidden from normal users, and the API enforces the role regardless.

![Admin console](docs/screenshots/admin-console.jpg)

### Responsive (mobile, 375px)
Single-column layout with an accessible hamburger menu (`aria-expanded`/`aria-controls`, Esc to close, focus management).

| Events | Menu |
| --- | --- |
| ![Events — mobile](docs/screenshots/events-mobile.jpg) | ![Mobile menu](docs/screenshots/mobile-menu.jpg) |
