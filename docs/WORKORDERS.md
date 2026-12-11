# Event Ticket Booking System — Work Order Backlog

> **Single source of truth for building this system.** Each work order (WO) is self-contained and hand-offable to a build tool (Antigravity / OpenCode) without needing any outside context. Follow them **in order**; respect `Depends on`.

---

## 0. How to use this backlog (read once)

**Roles**
- **Builder (Antigravity / OpenCode free tier):** executes one WO at a time, writes the code + tests, commits.
- **Orchestrator/Reviewer (Claude):** reviews the correctness-critical WOs (marked 🔴 **CLAUDE-REVIEW**), writes/validates the concurrency + domain tests, resolves design ambiguity. Do **not** spend Claude tokens on 🟢 boilerplate WOs.

**The non-negotiable rhythm — strict Red-Green-Refactor (this is the #1 graded thing):**
1. **RED** — write the test(s) listed in the WO. Run them. They must **fail**. Commit:
   `test(scope): <behavior> (RED)`
2. **GREEN** — write the *minimum* code to pass. Run tests. They pass. Commit:
   `feat(scope): <behavior> (GREEN)`
3. **REFACTOR** — clean up with tests still green. Commit (only if you changed something):
   `refactor(scope): <what>`

Never squash these into one commit. The reviewer reads the git log as a story.

**Every AI-assisted commit MUST end with a co-author trailer** (two blank lines, then):
```
Co-authored-by: <Tool Name> <AI@users.noreply.github.com>
```
Example tools: `Co-authored-by: OpenCode <AI@users.noreply.github.com>` / `Co-authored-by: Antigravity <AI@users.noreply.github.com>` / `Co-authored-by: Claude <AI@users.noreply.github.com>`.

**Every session's raw AI chat log goes into `/prompts`** (unedited — summarized history = rejection risk).

**Definition of Done (applies to EVERY WO):**
- [ ] Tests written first (RED commit exists), now green
- [ ] `lint` + `typecheck` pass
- [ ] No framework imports leaked into the domain layer (where applicable)
- [ ] Co-author trailer on every AI-assisted commit
- [ ] WO checkbox ticked in the tracker (bottom of this file)

**Status legend:** `[ ]` todo · `[~]` in progress · `[x]` done · 🔴 Claude-review · 🟢 builder-only

---

## Architecture contract (all WOs obey this)

```
apps/
  api/                      NestJS backend
    src/
      domain/               PURE TypeScript. NO @nestjs/*, NO prisma imports.
        value-objects/      Money, TicketQuantity, EventCode, Email
        entities/           Event, Booking, User
        errors/             Domain errors (InsufficientSeatsError, ...)
        ports/              Clock interface, repository interfaces
      application/          Services (use-cases). Depends on domain + ports only.
      infrastructure/       Prisma repositories, JWT, argon2, system clock
      interface/            Controllers, DTOs, guards, exception filter
  web/                      React + Vite + Tailwind SPA
docs/adr/                   Architecture Decision Records
prompts/                    Raw AI chat logs
```

**Dependency Rule:** arrows point inward. `interface → application → domain`. Infrastructure implements `domain/ports`. Domain depends on nothing.

**Invariants, non-negotiable:**
- Money is **integer cents**, never float. Times are **UTC, tz-aware**.
- `seats_available` changes ONLY through `Event.bookSeats()` / `Event.releaseSeats()`.
- Booking seat decrement is a **single atomic conditional UPDATE** inside a transaction. No holds. No queue. No app-level lock.
- Current time is obtained ONLY via the injected `Clock` port (never `new Date()` in domain/application).

---

# PHASE 0 — Scaffolding

### WO-001 🟢 Repo + conventions bootstrap
**Depends on:** none
**Goal:** Fresh repo with structure, tooling, and AI-transparency workflow wired from commit #1.
**Steps:**
- `git init`. First commit dated today or later (fresh-submission rule).
- Create monorepo folders per the architecture contract. Add root `README.md` skeleton with headings: Overview, Setup, My AI Usage, Design Decisions, Test Report, Screenshots.
- Create `/prompts/.gitkeep` and `docs/adr/.gitkeep`.
- Root `.gitignore` (node_modules, dist, .env, coverage, .env*).
- Add `.env.example` (DATABASE_URL, JWT_SECRET, JWT_EXPIRES_IN, ADMIN_BOOTSTRAP_EMAIL, ADMIN_BOOTSTRAP_PASSWORD).
- Add `CONTRIBUTING.md` documenting the RGR + co-author commit rules (copy from section 0).
**Done when:** repo initialized, folders exist, `git log` shows one clean initial commit with co-author trailer.

### WO-002 🟢 Backend scaffold (NestJS + TS + Prisma + Postgres)
**Depends on:** WO-001
**Goal:** Running NestJS app connected to Postgres via Prisma.
**Steps:**
- Scaffold NestJS in `apps/api` (TypeScript strict mode ON in tsconfig: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
- Add `docker-compose.yml` at root with a `postgres:16` service + volume. Document `docker compose up -d`.
- Install + init Prisma. `DATABASE_URL` from env. Empty schema for now.
- ESLint + Prettier configured; `lint`, `format`, `typecheck`, `test`, `test:watch`, `build` npm scripts.
- A `/health` controller returning `{ status: 'ok' }` (smoke test the wiring).
**Done when:** `docker compose up -d` + `npm run start:dev` boots, `GET /health` returns ok, lint+typecheck clean.

### WO-003 🟢 Test harness (Vitest/Jest + Supertest + Testcontainers)
**Depends on:** WO-002
**Goal:** Unit tests run fast in-memory; integration tests run against a **real Postgres** via Testcontainers.
**Steps:**
- Test runner is **Vitest** (locked in API-CONTRACT.md). Configure it.
- Unit test config: no DB, pure domain/application tests.
- Integration config: Testcontainers spins a throwaway `postgres:16`, runs Prisma migrations against it, tears down after.
- A trivial passing unit test + a trivial integration test that connects to the container and runs `SELECT 1`.
- **Do not use SQLite for tests** — the concurrency tests require real Postgres locking semantics.
**Done when:** `npm test` runs both suites green; integration suite provably hits a real Postgres container.

### WO-004 🟢 CI pipeline (GitHub Actions)
**Depends on:** WO-003
**Goal:** Every push runs lint + typecheck + unit + integration + build.
**Steps:**
- `.github/workflows/ci.yml`: Node setup, cache, `lint`, `typecheck`, `test`, `build`. Testcontainers works on GH runners (Docker available).
- Add CI status badge to README.
**Done when:** workflow green on a pushed branch, badge renders.

---

# PHASE 1 — Domain layer (pure TDD, framework-free) 🔴 CLAUDE-REVIEW the whole phase

> This is the craft showcase. Every object here protects its own invariants. **Tests first, always.** No Nest/Prisma imports in this phase.

### WO-010 🔴 `Money` value object
**Depends on:** WO-003
**Goal:** Immutable money as integer cents; impossible to represent invalid money.
**RED — write these tests first:**
- `Money.fromCents(1500)` → value 1500; `.toString()` → `"15.00"` (or documented format).
- `Money.fromCents(-1)` throws `InvalidMoneyError`.
- `Money.fromCents(1.5)` (non-integer) throws.
- `Money.fromCents(1000).multiply(3)` → 3000 cents, returns a **new** instance (immutability).
- Two `Money` of equal cents are `.equals()`.
**GREEN:** private readonly `cents`, private constructor, static factory with validation, `multiply`, `add`, `equals`, `toCents`, `toString`. No public mutation.
**Done when:** all tests green, class has zero setters.

### WO-011 🔴 `TicketQuantity` value object
**Depends on:** WO-003
**Goal:** Encode the kata rule "whole number ≥ 1" as a type — invalid quantities cannot be constructed.
**RED:**
- `TicketQuantity.of(2).value` → 2.
- `.of(0)`, `.of(-3)`, `.of(1.5)`, `.of(NaN)` each throw `InvalidTicketQuantityError`.
**GREEN:** static factory validates `Number.isInteger(n) && n >= 1`; `readonly value`.
**Done when:** green.

### WO-012 🔴 `EventCode` value object
**Depends on:** WO-003
**Goal:** Non-empty, trimmed, normalized event code.
**RED:** empty/whitespace throws; `"  ABC-1 "` normalizes to `"ABC-1"` (document rule: trim; case policy — decide & test); `.equals()` works.
**GREEN:** factory + normalization. **Done when:** green.

### WO-013 🔴 `Email` value object
**Depends on:** WO-003
**Goal:** Valid, lowercased email.
**RED:** invalid formats throw `InvalidEmailError`; `"A@B.com"` normalizes to `"a@b.com"`.
**GREEN:** factory + regex validation + lowercase. **Done when:** green.

### WO-014 🔴 `Clock` port + `SystemClock`
**Depends on:** WO-003
**Goal:** All "now" comes from an injectable clock so time-dependent rules are testable.
**RED:** a `FixedClock(someInstant)` returns that instant; used later by Event tests.
**GREEN:** `interface Clock { now(): Date }` in `domain/ports`; `SystemClock` in `infrastructure`; `FixedClock` test helper.
**Done when:** green. **Rule:** after this WO, `new Date()` is banned in domain + application layers.

### WO-015 🔴 `Event` entity (the heart)
**Depends on:** WO-010, WO-011, WO-014
**Goal:** Event owns its seat invariants; seats move only through behavior methods.
**RED — write first:**
- Construct event with `seatsTotal=10`, `seatsAvailable=10`, future `startsAt`.
- `event.bookSeats(TicketQuantity.of(3))` → `seatsAvailable===7`.
- `bookSeats(of(8))` when 7 left → throws `InsufficientSeatsError`, seats unchanged.
- `bookSeats` when `startsAt` is in the past (via FixedClock) → throws `EventAlreadyStartedError`.
- `event.releaseSeats(of(3))` → seats back up, never exceeds `seatsTotal` (throws `SeatReleaseExceedsCapacityError` if it would).
- `event.isSoldOut` getter true at 0.
- No public setter exists for `seatsAvailable` (compile-time: field is private).
**GREEN:** private `_seatsAvailable`; `bookSeats`, `releaseSeats`, `hasStarted(clock)`, getters `seatsAvailable`/`isSoldOut`. Pure domain errors.
**Done when:** green; reviewer confirms encapsulation + no framework imports.

### WO-016 🔴 `Booking` entity
**Depends on:** WO-010, WO-011
**Goal:** Booking owns its lifecycle; price frozen at booking time; no double-cancel.
**RED:**
- Create booking: stores userId, eventId, tickets, `totalPrice = ticketPrice.multiply(tickets)`, status `confirmed`, `createdAt`.
- `booking.cancel(clock, eventStartsAt)` when event not started → status `cancelled`, sets `cancelledAt`.
- `cancel` twice → throws `BookingAlreadyCancelledError`.
- `cancel` after event started → throws `CannotCancelAfterStartError`.
- Total price is **stored**, not recomputed (changing event price later must not affect it — assert via a unit test that holds the booking's total constant).
**GREEN:** private `_status`, `cancel()` guarded by status + time. **Done when:** green.

---

# PHASE 2 — Persistence

### WO-020 🟢 Prisma schema + migration + DB constraints
**Depends on:** WO-002
**Goal:** Tables with DB-level defense in depth.
**Steps:**
- `users(id, email UNIQUE, password_hash, role, created_at)`
- `events(id, event_code UNIQUE, name, venue, category, starts_at timestamptz, ticket_price_cents int, seats_available int, seats_total int, created_at, updated_at)` with **`CHECK (seats_available >= 0)`** and **`CHECK (seats_available <= seats_total)`**.
- `bookings(id, user_id FK, event_id FK, tickets int, total_price_cents int, status, created_at, cancelled_at nullable)`.
- Indexes: `UNIQUE(event_code)`; btree on `category`, `starts_at`, `ticket_price_cents`; composite `(category, starts_at)`. (Trigram index comes in WO-042.)
- Decide FK `ON DELETE` behavior (see WO-044 decision) and document.
**Done when:** migration applies cleanly; constraints present (verify with an integration test that an out-of-range update is rejected by the DB).

### WO-021 🔴 Repository interfaces + Prisma implementations
**Depends on:** WO-015, WO-016, WO-020
**Goal:** `domain/ports` defines `EventRepository`, `BookingRepository`, `UserRepository`; infrastructure implements them with Prisma, mapping rows ↔ domain entities.
**RED:** integration tests (Testcontainers): save an Event domain entity, load it back, assert fields + that loaded entity still enforces invariants.
**GREEN:** mappers (row → domain VO-typed entity and back). Keep Prisma types out of the domain.
**Done when:** round-trip tests green. 🔴 reviewer checks the mapping boundary.

---

# PHASE 3 — Auth

### WO-030 🟢 Register endpoint — `POST /api/auth/register`
**Depends on:** WO-021
**RED (integration):** valid register → 201 + user created, password **hashed** (argon2), never returned. Duplicate email → 409. Weak password (<8 chars, policy documented) → 400. Role defaults to `user`; client cannot set role=admin (attempt is ignored → still `user`).
**GREEN:** service hashes with argon2; DTO validation (class-validator); map domain `Email` VO.
**Done when:** green; assert no password/hash in any response body.

### WO-031 🟢 Login — `POST /api/auth/login`
**Depends on:** WO-030
**RED:** correct creds → 200 + JWT containing `sub` + `role` (not the password). Wrong password → 401. Unknown email → 401 (same message — no user enumeration).
**GREEN:** verify argon2, sign JWT (`JWT_SECRET`, `JWT_EXPIRES_IN`).
**Done when:** green.

### WO-032 🔴 Auth guard + Roles guard
**Depends on:** WO-031
**Goal:** Protect endpoints; enforce admin server-side (never trust client role).
**RED:** protected route without token → 401; with valid token → passes; admin route with `user` token → 403; with `admin` token → passes. Tampered/expired token → 401.
**GREEN:** Nest `JwtAuthGuard` + `@Roles('admin')` + `RolesGuard` reading role from verified token.
**Done when:** green. 🔴 reviewer confirms role is read from the **verified token**, not request body/header.

### WO-033 🟢 Admin bootstrap
**Depends on:** WO-030
**Goal:** A first admin can exist without a self-service admin signup hole.
**Steps:** a `prisma/seed.ts` (or migration) that creates an admin from `ADMIN_BOOTSTRAP_EMAIL`/`PASSWORD` env if absent. Idempotent. Document in README.
**Done when:** running seed creates exactly one admin; re-running is a no-op.

---

# PHASE 4 — Events

### WO-040 🟢 Create event — `POST /api/events` (admin)
**Depends on:** WO-032
**RED:** admin creates valid event → 201. Duplicate `event_code` → 409 (clear message). Non-admin → 403. Negative price/seats, past `starts_at`, missing fields → 400. On create, `seats_available === seats_total`.
**GREEN:** service builds domain `Event` (VO-typed), repo persists; catch unique violation → 409.
**Done when:** green.

### WO-041 🟢 List upcoming — `GET /api/events`
**Depends on:** WO-040
**RED:** returns only events with `starts_at > now` (FixedClock in tests), sorted ascending by `starts_at`. Past events excluded. Auth required (kata marks Events protected).
**GREEN:** repo query `WHERE starts_at > now ORDER BY starts_at`.
**Done when:** green.

### WO-042 🔴 Search — `GET /api/events/search`
**Depends on:** WO-041
**Goal:** Filter by name, venue, category, date range, price range — index-backed, cursor-paginated.
**RED:** each filter works individually and combined; empty result is `[]` not error; invalid range (min>max) → 400; fuzzy name match works (`"concrt"` finds `"Concert"` if trigram threshold allows — document threshold).
**GREEN:**
- `WHERE` built from provided filters only (no injection — parameterized / ORM).
- Name: `ILIKE` + **`pg_trgm` GIN index** migration on `name` (and `venue`).
- **Keyset/cursor pagination** (`WHERE (starts_at, id) > (:cursor) ORDER BY starts_at, id LIMIT n`), NOT `OFFSET`.
- Add `EXPLAIN ANALYZE` output for a representative query to README (before/after index).
**Done when:** green; reviewer confirms index usage via query plan + cursor (not offset) pagination.

### WO-043 🟢 Update event — `PUT /api/events/:id` (admin)
**Depends on:** WO-040
**RED:** admin updates → 200. Changing code to one that exists on another event → 409. Non-admin → 403. 404 for missing id. Updating price does NOT change totals on existing bookings (cross-check with a booking fixture).
**GREEN:** partial update, re-check unique code. **Done when:** green.

### WO-044 🟢 Delete event — `DELETE /api/events/:id` (admin)
**Depends on:** WO-040
**DECISION (document in ADR):** deleting an event **with confirmed bookings** is **blocked → 409** (safer than orphaning bookings). Soft-delete optional.
**RED:** admin deletes event with no bookings → 204. Event with confirmed bookings → 409. Non-admin → 403. 404 for missing.
**GREEN:** check bookings before delete. **Done when:** green.

### WO-045 🟢 Add seats — `POST /api/events/:id/add-seats` (admin)
**Depends on:** WO-040
**RED:** `{seats: 50}` by admin → `seats_available` and `seats_total` both +50 → 200. seats ≤ 0 or non-integer → 400. Non-admin → 403. Done atomically.
**GREEN:** atomic `UPDATE ... SET seats_available = seats_available + :n, seats_total = seats_total + :n`.
**Done when:** green.

---

# PHASE 5 — Bookings 🔴 CLAUDE-REVIEW the whole phase (this is THE graded area)

### WO-050 🔴 Book tickets — `POST /api/events/:id/book`
**Depends on:** WO-021, WO-032, WO-041
**Goal:** Correct, atomic seat decrement + booking record. **This is the centerpiece.**
**RED (write first):**
- Valid booking → 201, booking stored with user, event, tickets, `total_price_cents = price × tickets`, status `confirmed`, `created_at`. `seats_available` decreased by exactly `tickets`.
- `tickets > seats_available` → 409, seats **unchanged**.
- `tickets` = 0 / negative / non-integer → 400, seats unchanged.
- Booking a **past** event → 422 (or 409 — pick & document), seats unchanged.
- No token → 401.
**GREEN:** inside a Prisma interactive transaction:
```sql
UPDATE events SET seats_available = seats_available - :tickets
 WHERE id = :id AND seats_available >= :tickets;   -- rowCount 0 ⇒ reject
INSERT INTO bookings (...);                          -- only if decrement succeeded
```
Load/guard past-event via the domain `Event.bookSeats()` + Clock where practical; the atomic UPDATE is the concurrency guard. **No holds, no queue.**
**Done when:** green; reviewer confirms the conditional-update pattern and that rejection leaves seats untouched.

### WO-051 🔴 Concurrency test — the money shot
**Depends on:** WO-050
**Goal:** Prove no oversell under contention (real Postgres, Testcontainers).
**RED/TEST:** seed an event with **10** seats. Fire **20 concurrent** single-ticket bookings (`Promise.all` of 20 parallel HTTP calls). Assert: exactly **10** succeed (201), exactly **10** fail (409), final `seats_available === 0`, and exactly 10 confirmed bookings exist. Add a code comment explaining the race it defends.
**Done when:** test is reliably green across repeated runs (run it 3×). 🔴 reviewer owns this test.

### WO-052 🟢 My bookings — `GET /api/bookings/me`
**Depends on:** WO-050
**RED:** returns only the authenticated user's bookings (never another user's); includes event info, tickets, total, status, dates. No token → 401.
**GREEN:** query by `user_id` from verified token. **Done when:** green.

### WO-053 🔴 Cancel booking — `POST /api/bookings/:id/cancel`
**Depends on:** WO-050
**Goal:** Owner-only cancel before start; returns seats atomically; no double-cancel.
**RED:**
- Owner cancels confirmed booking before event → 200, status `cancelled`, `cancelled_at` set, event `seats_available` increased by the booking's tickets.
- Non-owner cancels → 403 (seats unchanged).
- Cancel after event started → 422, unchanged.
- Double-cancel → 409, seats returned only once.
**GREEN:** transaction — flip status with a guard `UPDATE bookings SET status='cancelled', cancelled_at=now() WHERE id=:id AND user_id=:uid AND status='confirmed'` (rowCount 0 ⇒ already cancelled/not owner), then `UPDATE events SET seats_available = seats_available + :tickets WHERE id=:eventId`. Enforce seats never exceed `seats_total` (DB CHECK backs this).
**Done when:** green; reviewer confirms seats returned exactly once under a concurrent double-cancel test.

---

# PHASE 6 — Cross-cutting

### WO-060 🔴 Error contract + global exception filter
**Depends on:** WO-050
**Goal:** One consistent error envelope; domain errors → correct HTTP codes in one place.
**RED:** each domain error maps to its code: `InsufficientSeatsError`→409, `EventAlreadyStartedError`→422, duplicate code→409, validation→400, auth→401, role→403, not found→404. Body shape `{ error: { code, message } }` everywhere.
**GREEN:** Nest exception filter mapping domain error classes → HTTP. Controllers throw domain errors; filter translates. **Done when:** green.

### WO-061 🟢 Rate limiting + security headers
**Depends on:** WO-031
**Steps:** `@nestjs/throttler` — strict limit on `/auth/login` + `/auth/register`, sane global default. `helmet`. CORS allowlist from env. **RED:** exceeding login attempts → 429. **Done when:** green.

### WO-062 🟢 Validation DTOs (sweep)
**Depends on:** WO-060
**Goal:** Every endpoint has a class-validator DTO; whitelist + forbidNonWhitelisted enabled globally; reject unknown fields. Optionally share Zod schemas with the frontend. **Done when:** validation pipe global, extra fields rejected.

### WO-063 🟢 Observability
**Depends on:** WO-002
**Steps:** `pino` structured logging with request IDs; ensure `/health`; **never log passwords/tokens**. **Done when:** logs are structured JSON, no secrets logged.

---

# PHASE 7 — Frontend (React + Vite + Tailwind)

### WO-070 🟢 FE scaffold
**Depends on:** WO-031
**Steps:** Vite + React + TS in `apps/web`. Tailwind configured. React Router. TanStack Query client. Axios/fetch wrapper that attaches the JWT and handles 401 → redirect to login. `.env` for API base URL. **Done when:** app boots, hits `/health`, Tailwind works.

### WO-071 🟢 Auth pages
**Depends on:** WO-070, WO-030, WO-031
**Steps:** Register + Login forms (React Hook Form + Zod). Store JWT (memory + guarded localStorage; document the tradeoff). Auth context. Protected routes. Logout. **Done when:** can register, log in, token persists, protected routes gated.

### WO-072 🟢 Events dashboard + search/filter
**Depends on:** WO-070, WO-041, WO-042
**Steps:** Responsive event grid (upcoming only). Search bar (**debounced ~300ms**) + filters (category, date range, price range). TanStack Query caching. Skeleton loaders. Empty state. **Done when:** list + filters work against the API, cached on revisit.

### WO-073 🔴 Booking modal + optimistic update
**Depends on:** WO-072, WO-050
**Goal:** Delightful, correct booking UX.
**Steps:** "Book" button per event opens a modal to choose ticket count (max = seats available). Button **disabled** when sold out or event started, with a label ("Sold out" / "Started"). On confirm: **optimistic** seat decrement, rollback on server error (show the 409/422 message). Prevent double-submit (disable on click). **Done when:** booking works, optimistic UI rolls back correctly on rejection. 🔴 reviewer checks rollback + disabled states.

### WO-074 🟢 My Bookings + cancel
**Depends on:** WO-073, WO-052, WO-053
**Steps:** list user's bookings with status; "Cancel" button only on confirmed, not-yet-started bookings; optimistic cancel with rollback; show totals/dates. **Done when:** cancel works end-to-end.

### WO-075 🟢 Admin UI
**Depends on:** WO-073, WO-040, WO-043, WO-044, WO-045
**Steps:** admin-only views (role from token) to create/update/delete events and add seats. Hide from non-admins. **Done when:** admin flows work, hidden from users.

---

# PHASE 8 — Docs, proof, polish

> Detailed WO: **`docs/wo/PHASE-8-docs.md`**. Do this phase AFTER Phase 9 (screenshots).

### WO-080 🟢 ADRs
**Depends on:** key decisions made
**ADR-001, ADR-004, ADR-006 are already authored (orchestrator) in `docs/adr/`.** Builder writes ADR-002/003/005.
**Write these records in `docs/adr/`:**
- ADR-001: PostgreSQL + atomic conditional UPDATE for seat concurrency (why not holds, not queues, not app locks). ✅ done
- ADR-006: REST over GraphQL — considered and rejected. ✅ done
- ADR-002: Rich domain model + value objects + Dependency Rule.
- ADR-003: Scale posture — rate-limit now; cache carefully (never seat counts); read replicas → date-partitioning → sharding **thresholds**; edge only the static frontend. Documented-and-rejected.
- ADR-004: Delete-with-bookings = block (409). ✅ done
- ADR-005: JWT stateless + argon2 + admin bootstrap.
**Done when:** 6 short ADRs committed (001/004/006 done; 002/003/005 remain).

### WO-081 🟢 README (the deliverable)
**Depends on:** most of the above
**Must include:** project overview; **setup/run instructions (backend + frontend + docker + seed + env)**; **"My AI Usage"** (which tools — Claude/Antigravity/OpenCode —, how each was used per layer, honest reflection incl. a design suggestion you rejected and why); **Design Decisions & Assumptions**; **screenshots**; **test report** (paste suite output); CI badge. **Done when:** a stranger can clone and run it from the README alone.

### WO-082 🟢 Mutation testing (Stryker)
**Depends on:** Phase 1 + 5 green
**Steps:** run Stryker on the domain + booking service; screenshot the mutation score into README. **Done when:** score reported; surviving mutants reviewed (kill the important ones).

### WO-083 🟢 Deploy (brownie points)
**Depends on:** everything green
**Steps:** frontend → Vercel/Netlify (edge static); API + Postgres → Railway/Render/Fly; env wired; live link in README. **Done when:** live URL works.

---

# PHASE 9 — Frontend hardening & test coverage

> Detailed WO: **`docs/wo/PHASE-9-frontend-hardening.md`**. From the live FE review. Do WO-090–093 before WO-094, and this phase BEFORE Phase 8 screenshots.

### WO-090 🟢 App ErrorBoundary
**Steps:** class ErrorBoundary around the router shell → branded fallback (ticket motif + reset), no white screen. **Tests (RED):** throwing child → fallback; reset re-renders. **Done when:** render errors show the fallback and recover.

### WO-091 🟢 Route code-splitting (lazy + Suspense)
**Steps:** `React.lazy` the pages (at least Admin + MyBookings) + a branded Suspense fallback; keep Layout + Events eager. **Done when:** build emits per-route chunks (report before/after gzip); lazy routes load cleanly.

### WO-092 🟢 Real ESLint (replace tsc-only lint)
**Steps:** eslint + @typescript-eslint + eslint-plugin-react-hooks (+ jsx-a11y) flat config; `lint` runs ESLint; fix all violations (esp. exhaustive-deps). **Done when:** `npm run lint` runs ESLint clean with react-hooks active.

### WO-093 🟢 Mobile nav (accessible hamburger)
**Steps:** `< md` collapse nav + auth into a hamburger menu (aria-expanded/controls, Esc + outside-click close, keyboard + focus management); `≥ md` current nav. **Tests (RED):** toggle flips aria-expanded; Esc closes. **Done when:** no overflow at 360–375px in anon/user/admin.

### WO-094 🔴 Frontend test coverage (CLAUDE-REVIEW)
**Steps:** RTL behavior specs (RED first) for EventsPage (debounce/states/pagination), Login/Register (validation + API errors), EventTicketCard (seat badge + disabled logic), MyBookings (optimistic cancel + rollback), AdminPage (gated + endpoints). Mock the network. **Done when:** each component has green behavior tests; 🔴 reviewer checks EventsPage states + MyBookings rollback.

---

## Claude-review checkpoints (where to spend tokens)

Hand these to Claude (don't burn tokens elsewhere):
1. **After Phase 1** — review the domain model: encapsulation, VOs, no framework leaks.
2. **WO-050 + WO-051** — the atomic booking + concurrency test (the single most important review).
3. **WO-053** — concurrent double-cancel correctness.
4. **WO-032 + WO-060** — auth role enforcement + error contract.
5. **WO-042** — index usage / cursor pagination / query plan.
6. **Final** — read the git log for visible RGR + co-author trailers before submission.

---
