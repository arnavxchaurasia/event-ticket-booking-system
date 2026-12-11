# Progress Tracker

> Tick each WO as it lands. `[ ]` todo · `[~]` in progress · `[x]` done. 🔴 = send to Claude for review. 🟢 = builder-only.
> **Build WOs in order within a phase; respect `Depends on` in `docs/WORKORDERS.md`.**

## Phase 0 — Scaffolding
- [x] 🟢 WO-001 Repo + conventions bootstrap
- [x] 🟢 WO-002 Backend scaffold (NestJS + Prisma + Postgres)
- [x] 🟢 WO-003 Test harness (Testcontainers)
- [ ] 🟢 WO-004 CI pipeline

## Phase 1 — Domain layer 🔴 (review whole phase)
- [x] 🔴 WO-010 Money
- [x] 🔴 WO-011 TicketQuantity
- [x] 🔴 WO-012 EventCode
- [x] 🔴 WO-013 Email
- [x] 🔴 WO-014 Clock port + SystemClock
- [x] 🔴 WO-015 Event entity
- [x] 🔴 WO-016 Booking entity
- **→ Claude review checkpoint #1**

## Phase 2 — Persistence
- [x] 🟢 WO-020 Prisma schema + constraints
- [x] 🔴 WO-021 Repositories + mappers

## Phase 3 — Auth
- [ ] 🟢 WO-030 Register
- [ ] 🟢 WO-031 Login + JWT
- [ ] 🔴 WO-032 Auth + Roles guards
- [ ] 🟢 WO-033 Admin bootstrap
- **→ Claude review checkpoint #4 (guards)**

## Phase 4 — Events
- [ ] 🟢 WO-040 Create event
- [ ] 🟢 WO-041 List upcoming
- [ ] 🔴 WO-042 Search (trigram + cursor pagination)
- [ ] 🟢 WO-043 Update event
- [ ] 🟢 WO-044 Delete event
- [ ] 🟢 WO-045 Add seats

## Phase 5 — Bookings 🔴 (review whole phase — THE graded area)
- [ ] 🔴 WO-050 Book tickets (atomic)
- [ ] 🔴 WO-051 Concurrency test (20 vs 10 seats)
- [ ] 🟢 WO-052 My bookings
- [ ] 🔴 WO-053 Cancel booking
- **→ Claude review checkpoint #2 + #3 (booking + cancel correctness)**

## Phase 6 — Cross-cutting
- [ ] 🔴 WO-060 Error contract + exception filter
- [ ] 🟢 WO-061 Rate limiting + helmet + CORS
- [ ] 🟢 WO-062 Validation DTOs sweep
- [ ] 🟢 WO-063 Observability (pino + health)

## Phase 7 — Frontend
- [ ] 🟢 WO-070 FE scaffold
- [ ] 🟢 WO-071 Auth pages
- [ ] 🟢 WO-072 Dashboard + search/filter
- [ ] 🔴 WO-073 Booking modal + optimistic update
- [ ] 🟢 WO-074 My Bookings + cancel
- [ ] 🟢 WO-075 Admin UI

## Phase 9 — Frontend hardening & test coverage
- [ ] 🟢 WO-090 App ErrorBoundary (branded fallback)
- [ ] 🟢 WO-091 Route code-splitting (lazy + Suspense)
- [ ] 🟢 WO-092 Real ESLint (replace tsc-only lint)
- [ ] 🟢 WO-093 Mobile nav (accessible hamburger)
- [ ] 🔴 WO-094 Frontend test coverage (RTL, the 1-of-9 gap)

## Phase 8 — Docs & polish (do AFTER Phase 9)
- [~] 🟢 WO-080 ADRs (6) — 001/004/006 done (orchestrator); 002/003/005 remain
- [ ] 🟢 WO-081 README (My AI Usage, setup, screenshots, test report) ⚠️ + RAW prompts/
- [ ] 🟢 WO-082 Mutation testing (Stryker)
- [ ] 🟢 WO-083 Deploy
- **→ Claude review checkpoint #6 (read git log for RGR + co-author trailers)**

---

| WO-020–021 | 2026-12-11 | PASS (after fixes) | 2 real blockers found + fixed: (1) Prisma 7 requires a driver adapter — PrismaService + specs used the removed `datasourceUrl`, so the app couldn't connect; added @prisma/adapter-pg. (2) `@db.Uuid` ids rejected readable fixture ids — switched to text ids. Now 53 unit + 9 integration green; CHECK constraints verified enforced. Also: builder's history rewrite had dropped orchestrator commits + untracked package-lock — re-committed. |

| WO-030–033 | 2026-12-11 | PASS (after 3 fixes) | Phase 3 auth. Builder labelled it GREEN but never ran the integration lane — 3 real e2e blockers: (1) `UserRepository` wired with `useClass`, so Nest couldn't inject `PrismaService` into the plain-class repo → `this.prisma` undefined (fixed with a factory + `inject:[PrismaService]`); (2) `JwtModule.register` captured `JWT_SECRET` at import time → "secretOrPrivateKey must have a value" (fixed to `registerAsync`); (3) `POST /auth/login` returned 201 not 200 (added `@HttpCode(OK)`). Security review clean: role can't be set via body (whitelist+forbidNonWhitelisted → 400; register forces 'user'), RolesGuard reads role from verified token, no user enumeration, domain pure. Now unit 74 + int 36 green, typecheck+lint clean. NOTE: builder raced into Phase 4 concurrently before Phase 3 was verified. |

| WO-050–053 | 2026-12-11 | PASS (clean, first try) | 🔴 THE GRADED CORE. Atomic booking verified: single conditional `UPDATE events SET seats_available = seats_available - :n WHERE id=:id AND seats_available >= :n` via parameterized `$executeRaw` in a `$transaction`, `affected===0`→InsufficientSeatsError→rollback. No SELECT-then-UPDATE, no lock/hold/queue — correct at READ COMMITTED (UPDATE re-checks WHERE on the locked row). Concurrency spec (20-on-10 → exactly 10, seats=0) passed **3/3** consecutive runs. Cancel: `WHERE status='confirmed'` flip → seats returned exactly once; concurrent double-cancel proven. Security: book/cancel/me identity from verified token (@CurrentUser), never body; no leaks. unit 84 + int 47 green, typecheck+lint clean. No fixes needed — builder applied HANDOFF rules 5/6 correctly this time. |

| WO-060–063 | 2026-12-11 | PASS (clean, no fixes) | Cross-cutting. Error filter `@Catch()` broad: complete domain MAP, HttpExceptions (guard 401/403, validation 400, throttler 429) rendered in the same `{error:{code,message}}` envelope with field messages, unknown→500 generic `INTERNAL` (logged server-side, no leak). Rate limiting via @nestjs/throttler (login/register 10/60s → 429, proven). helmet + CORS allowlist from CORS_ORIGINS (not origin:true). pino structured logs with request-id, redacts authorization header + password/passwordHash. Validation sweep: global whitelist+forbidNonWhitelisted. unit 84 + int 60 green, typecheck+lint clean. Minor hardening note: redact list could also cover accessToken (response bodies aren't logged, low risk). Backend Phases 0–6 complete and submission-ready. |

| WO-070–075 | 2026-12-11 | PASS (clean) | React/Vite/Tailwind frontend. 🔴 BookingModal verified: correct optimistic update (snapshots ['events'], decrements cache) with rollback-on-error + API message, no double-submit (CTA+steppers disabled while pending, onClick guarded), relabel (Started/Sold out/Booking…/Confirm·$total), stepper capped at availability, real focus trap + Esc. API client: in-memory+localStorage JWT (XSS tradeoff documented), Bearer attach, 401 clears token + redirects (not on /auth/), parses error envelope. Design faithful to docs/frontend-design-SKILL.md: tokens in :root mapped to Tailwind, ticket-stub perforation motif, Bricolage+Hanken fonts loaded via Google Fonts, semantic seat colors (go/warn/stop), focus rings, prefers-reduced-motion — NOT generic AI UI. build passes, 4 component tests green. Nits: modal doesn't restore focus to trigger on close; web `lint` is just tsc (no eslint). |

### Review log (fill as Claude reviews)
| WO | Reviewed | Verdict | Notes |
|----|----------|---------|-------|
| WO-001 | 2026-12-10 | PASS (after fix) | Blocking bug caught: .env.example was gitignored. Fixed via WO-001-FIX (+ CONTRIBUTING, env aligned, Node 20). Process risk: prompts/ log must be the RAW builder export, not a summary. |
| WO-002 | 2026-12-10 | PASS | Scaffold works. WO-002-FIX landed: cruft ignored, @nestjs/observe removed, scripts trimmed. DECISION: accepted Vitest+oxlint+ESM; contract updated. |
| WO-003 | 2026-12-11 | PASS | Both lanes run green: unit (2 tests, 1.4s, no DB) and integration (real Postgres via Testcontainers, SELECT 1 passed, fileParallelism off). Configs/deps/scripts exact. First container run ~78s (image pull), cached after. |
| WO-010 | 2026-12-11 | PASS | Money: spec byte-identical to orchestrator's (builder didn't touch tests), 18 tests green, private ctor + readonly field + safe-integer guards + immutable multiply, no framework imports, clean RED→GREEN commits. Also fixed AGENTS.md Observe trap. |
| WO-011–016 | 2026-12-11 | PASS (after history rewrite) | Code excellent: 53 tests green, pure domain (no framework/new Date), full encapsulation, no setters, specs untouched. BUT builder had committed all specs AFTER the implementations (inverted TDD). Rewrote local history into interleaved per-WO RED→GREEN with correct co-authors (Claude=specs, Kilo=impl); tests still green. Backup at tag `phase1-backup`. Also: ignored .devin + tsbuildinfo, tracked package-lock. |
| HARDEN-admin-conc | 2026-12-11 | FIXED (Claude, TDD) | Orchestrator-driven concurrency hardening of the admin write-paths (prompted by a cross-role review: "what if a user is booking while admin deletes/edits?"). Found 3 real gaps the booking path didn't have: (1) `addSeats` was a read-modify-write → lost updates under concurrent adds/bookings; (2) `updateEvent` rewrote the whole row incl. seat counters → a stale edit clobbered a concurrent booking's decrement; (3) `deleteEvent` pre-check counted only *confirmed* bookings while the FK restricts on *any* row → cancelled-only event delete leaked a raw P2003 as a 500. Fix (RED c5ffcd9 → GREEN 72549b6): atomic `addSeats` delta via `$executeRaw`; `update()` persists metadata only (seat columns owned solely by atomic paths); `delete()` catches P2003→EventHasBookingsError + service pre-check uses `hasBookings` (any row). New spec `event-admin-concurrency.int.spec.ts` (3 cases). unit 84 + int 63 green, tsc+oxlint clean. ADR-001 (extended to admin paths) + ADR-004 + ADR-006 (REST-not-GraphQL) authored. |
| WO-090–094 + WO-080–082 | 2026-12-11 | PASS (after 1 fix) | Phase 9 (FE hardening) + Phase 8 (docs) verified. RED→GREEN intact (WO-090 c98055e→ec44f11, WO-093 817e15a→7531cee), history append-only, co-authors correct (Antigravity/Claude <AI@users.noreply.github.com>). WO-090 ErrorBoundary: proper class boundary (getDerivedStateFromError+componentDidCatch+reporter hook), branded fallback, reset — tested. WO-091 lazy+Suspense: build emits per-route chunks (Login/Register/MyBookings/Admin split; initial index 260KB/82KB gz). WO-092 ESLint replaces tsc-only lint, clean. WO-093 hamburger: accessible (aria-expanded/controls, Esc+focus return, first-link focus) — verified LIVE at 375px, no overflow. WO-094: 8 test files/24 tests (was 1/4) covering every listed behavior (debounce single-query, 3 states, optimistic rollback, badge logic, admin gating). WO-080 ADR-002/003/005 added (6 total). WO-082 Stryker config + mutation-killing specs; score 81.95%/84.50% (218/266) in README. Web 24 + api 89 unit + 63 int green. FIX (Claude): WO-082 stub repo implemented the pre-concurrency port (hasConfirmedBookings, no addSeats/hasBookings) → tsc --noEmit failed though Vitest passed; corrected. ⚠️ TWO DELIVERABLE GAPS (not code): (1) README Screenshots section is a placeholder — NO image files committed (brief requires screenshots); (2) prompts/ holds only 2 summary files while README claims "Raw Session Logs: Stored unedited" — the #1 rejection risk; needs real raw Antigravity/Kilo + Claude exports. |
| screenshots | 2026-12-11 | DONE (Claude) | Gap #1 from the Phase 9/8 review closed: captured 6 screenshots against the running app (events desktop + mobile, booking modal, my bookings, admin console, mobile hamburger menu) into `docs/screenshots/` and embedded them in the README Screenshots section (3ca289d). Gap #2 (raw prompts/) still OPEN — user must export the real Antigravity/Kilo + Claude transcripts. |
