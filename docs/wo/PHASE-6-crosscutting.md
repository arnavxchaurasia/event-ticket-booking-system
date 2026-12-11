# PHASE 6 — Cross-cutting (WO-060 → WO-063)

> **Read `docs/HANDOFF.md` first** — rules 3–6. Conventions: `docs/API-CONTRACT.md`. These harden what already works; most of it is 🟢 builder-owned. Still TDD: RED test → GREEN, per piece. **GREEN needs the integration lane** (HANDOFF rule 5).

## 📋 PROGRESS TRACKER
```
[ ] WO-060 Error contract + global exception filter (finalize)  🔴
[ ] WO-061 Rate limiting + security headers + CORS               🟢
[ ] WO-062 Validation DTO sweep                                  🟢
[ ] WO-063 Observability (pino logs + /health, no secrets)       🟢
[ ] PHASE GATE: test + test:int + typecheck + lint ALL green
```

---

## WO-060 🔴 Error contract + global exception filter (finalize)
**State:** `DomainExceptionFilter` already exists and has been extended each phase. This WO makes it complete and audited — one envelope, every domain error mapped, nothing leaked.

**Requirements:**
- **One envelope everywhere:** `{ "error": { "code": "<CODE>", "message": "<human message>" } }`. No stack traces, no raw Prisma errors, no Nest default shape reaching the client.
- **Complete the MAP** — every domain error → its `(status, code)` from `docs/API-CONTRACT.md`. The full catalog so far:
  | Error | HTTP | code |
  |---|---|---|
  | `InvalidEmailError`, `InvalidPasswordError`, `InvalidMoneyError`, `InvalidTicketQuantityError`, `EventStartsInPastError` | 400 | `VALIDATION_ERROR` |
  | `InvalidCredentialsError` | 401 | `UNAUTHORIZED` |
  | `NotBookingOwnerError` | 403 | `FORBIDDEN` |
  | `EventNotFoundError` | 404 | `EVENT_NOT_FOUND` |
  | `BookingNotFoundError` | 404 | `BOOKING_NOT_FOUND` |
  | `EventCodeTakenError` | 409 | `EVENT_CODE_TAKEN` |
  | `EmailTakenError` | 409 | `EMAIL_TAKEN` |
  | `EventHasBookingsError` | 409 | `EVENT_HAS_BOOKINGS` |
  | `InsufficientSeatsError` | 409 | `INSUFFICIENT_SEATS` |
  | `BookingAlreadyCancelledError` | 409 | `BOOKING_ALREADY_CANCELLED` |
  | `EventAlreadyStartedError`, `CannotCancelAfterStartError` | 422 | `EVENT_ALREADY_STARTED` |
  | `SeatReleaseExceedsCapacityError` | 422 | `SEAT_RELEASE_EXCEEDS_CAPACITY` |
- **Also render Nest's own exceptions in the envelope:** the guards throw `UnauthorizedException` (401) / `ForbiddenException` (403), and the global `ValidationPipe` throws `BadRequestException` (400). Add a second filter (or extend this one with `@Catch()` broad + a branch) so these become `{error:{code:'UNAUTHORIZED'|'FORBIDDEN'|'VALIDATION_ERROR', message}}`. Keep validation's field messages in `message`.
- **Unknown/unexpected errors → 500** with a generic `{error:{code:'INTERNAL',message:'Internal server error'}}` — **never** leak the original message/stack. Log the real error server-side (WO-063).

**RED (integration):** hit endpoints that trigger each class and assert the status + `error.code` + envelope shape. Include: a validation failure (400 `VALIDATION_ERROR`), a guard 401 and 403, a 404, a 409 (duplicate code), a 422 (book past event), and a forced unexpected error → 500 generic.
**GREEN:** finish the MAP + the HttpException/unknown branches, registered globally.
**Done when:** green; every error in the catalog round-trips to the right code; no 500 leaks internals. 🔴 reviewer checks the envelope is identical across all error sources.

---

## WO-061 🟢 Rate limiting + security headers + CORS
**Use `@nestjs/throttler`** (first-party — AGENTS.md). Do NOT hand-roll.
- Global sane default (e.g. 100 req / 60s / IP). **Strict** limit on `/api/auth/login` and `/api/auth/register` (e.g. 5–10 / 60s / IP) via a route-level `@Throttle`.
- `helmet` for security headers (via `app.use(helmet())` or the Nest middleware).
- **CORS allowlist from env** (`CORS_ORIGINS`, comma-separated) — not `origin: true`. Document the env var.
**RED (integration):** exceeding the login limit → **429** with the error envelope. A request from a disallowed origin is rejected.
**GREEN:** configure throttler module + guard, helmet, CORS. **Done when:** green; 429 on brute-force; headers present.

---

## WO-062 🟢 Validation DTO sweep
**State:** global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` is already on (verified in `main.ts`). This WO audits completeness.
- Every endpoint with a body or query has a class-validator DTO; no raw `@Body() body: any`.
- Unknown fields are rejected (not stripped silently) — `forbidNonWhitelisted` gives 400.
- Numeric/date query params are coerced (`@Type(() => Number)`, `@IsISO8601()`), not left as strings.
- Confirm the **role-injection defense** holds: posting `{ ..., role: 'admin' }` to register/any endpoint → 400 (non-whitelisted), never silently accepted.
**RED:** a request with an extra unknown field → 400; a malformed query type → 400.
**GREEN:** fill any gaps. **Done when:** green; every input validated.

---

## WO-063 🟢 Observability (structured logs + health, no secrets)
> ⚠️ `@nestjs/observe` / `ObserveModule` was intentionally removed (WO-002-FIX) — do NOT re-add it. Use **pino** (our choice): `nestjs-pino` or `pino-http`.
- **Structured JSON logs** with a **request id** per request (generate or read `x-request-id`); attach to each log line.
- **`GET /health`** returns `{ status: 'ok' }` (already exists from WO-002 — keep it; optionally add a readiness check that pings the DB via `@nestjs/terminus`).
- 🔒 **Never log secrets:** redact `authorization` headers, passwords, tokens, and `password_hash`. Configure pino redaction paths (`req.headers.authorization`, `*.password`, `*.passwordHash`).
- Log unexpected 500s (from WO-060) with the real error + request id, server-side only.
**RED/check:** a unit/integration check that a login request's log line does **not** contain the password or the bearer token; `/health` → 200.
**GREEN:** wire pino + redaction. **Done when:** logs are structured JSON, request-id present, no secret ever appears in a log.

---

## ✅ PHASE GATE
- [ ] `npm run test` + `npm run test:int` + `npm run typecheck` + `npm run lint` ALL green.
- [ ] Every domain + framework error renders the one envelope; 500s never leak internals.
- [ ] Brute-forcing login → 429.
- [ ] Every endpoint validated; unknown fields → 400; `role` can't be injected.
- [ ] Logs are structured JSON with request ids; no password/token/hash ever logged.
- [ ] `/health` returns ok.
- [ ] History append-only; existing migrations untouched.

## Do NOT
- Re-add `@nestjs/observe` / `ObserveModule` / `OBSERVE_*` env keys.
- Leak stack traces, Prisma errors, or internal messages in any response.
- Log passwords, tokens, or hashes.
- Hand-roll rate limiting — use `@nestjs/throttler`.
- Rewrite history or edit old migrations. RED commit before GREEN, per piece.
