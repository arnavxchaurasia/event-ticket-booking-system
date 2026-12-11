# ADR-005: Stateless JWT (access-only), argon2id, and admin bootstrap

**Status:** Accepted · 2026-12-11

## Context

The API needs authentication for booking/cancelling tickets and role-based authorization
(`admin` vs `user`) for event management, without session-store infrastructure.

## Decision

- **Stateless access-only JWT:** `POST /api/auth/login` issues a signed JWT with
  minimal claims (`{ sub, role, iat, exp }`, default `1h` expiry). No refresh tokens
  are issued in v1.
- **Server-side trust:** `JwtAuthGuard` and `RolesGuard` read `sub` and `role`
  exclusively from the verified JWT signature. `POST /api/auth/register` always
  assigns `role: 'user'` and `ValidationPipe` (`forbidNonWhitelisted: true`) rejects
  any `role` field in request bodies.
- **Password hashing:** Passwords (minimum 8 characters) are hashed with `argon2`
  (`Argon2PasswordHasher`) and never returned in responses or logged (`pino` redacts
  `authorization`, `password`, and `passwordHash`).
- **Admin bootstrap:** `apps/api/prisma/seed.ts` idempotently seeds an admin account
  from `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD` when run via `npm run db:seed`.
- **Frontend token storage:** `apps/web/src/lib/api.ts` stores the JWT in memory with
  a `localStorage` mirror so page reloads preserve sessions. The XSS tradeoff is
  documented in `api.ts` and mitigated by `helmet()` CSP headers and avoiding raw
  HTML injection.

## Consequences

- **Positive:** Zero DB lookup per authenticated request; simple horizontal scaling of
  the API tier; clear separation between user registration and admin provisioning.
- **Negative:** Compromised tokens remain valid until `exp` (1h); `localStorage`
  mirroring requires strict XSS hygiene on the frontend.

## Alternatives

- **HttpOnly cookie + refresh token rotation:** Eliminates `localStorage` XSS
  exposure, at the cost of CSRF protection and refresh-token revocation storage.
- **Opaque session tokens in Postgres/Redis:** Instant revocation, but adds a store
  round-trip on every authenticated request.
