# PHASE 3 — FIXES (post-review)

> Phase 3 was committed as "GREEN" but the **integration lane was never run** — three defects passed the unit tests and failed only against a real app + DB. All three are fixed and committed. This doc records them so the same classes of bug do not recur in Phases 4–6. **Reusable patterns at the bottom — apply them.**

## What was broken (and the fix)

### 1. 🔴 Dependency injection — auth was 100% non-functional
**Symptom:** every `register`/`login` → 500, `TypeError: Cannot read properties of undefined (reading 'user')` at `PrismaUserRepository.findByEmail`.
**Cause:** the module wired the repo with `{ provide: 'UserRepository', useClass: PrismaUserRepository }`. The repo's constructor takes `private readonly prisma: PrismaClient`, but that is a **type-only import** (erased at runtime) with no `@Inject`, so Nest had nothing to inject and set `this.prisma = undefined`.
**Fix (`src/modules/auth.module.ts`):**
```ts
{
  provide: 'UserRepository',
  useFactory: (prisma: PrismaService) => new PrismaUserRepository(prisma),
  inject: [PrismaService],
},
```

### 2. 🟡 JWT secret captured at import time
**Symptom:** valid login → 500, `secretOrPrivateKey must have a value`.
**Cause:** `JwtModule.register({ secret: process.env.JWT_SECRET })` reads `process.env` **when the module file is imported** — before the process (or a test's `beforeAll`) has set it.
**Fix:** `JwtModule.registerAsync({ useFactory: () => ({ secret: process.env.JWT_SECRET, signOptions: {...} }) })` — the factory runs at app-init time, after env is set.

### 3. 🟡 `POST /auth/login` returned `201 Created`
**Cause:** login creates no resource, but Nest defaults every `@Post` to 201.
**Fix:** `@HttpCode(HttpStatus.OK)` on the login handler.

## What was already correct (verified, no change)
- Passwords argon2-hashed, never returned; register response is `{id,email,role,createdAt}` only.
- **No privilege escalation:** `RegisterDto` has only email/password; global `whitelist + forbidNonWhitelisted` **rejects** a stray `role` field (400); `register()` hard-codes `role: 'user'`.
- `RolesGuard` reads `role` from the **verified token** (set by `JwtAuthGuard`), never the body; guard order Jwt→Roles.
- No user enumeration (unknown-email == wrong-password → identical 401). Domain layer pure.

---

## 🧱 REUSABLE PATTERNS — apply these in Phases 4–6

### P1. Wiring a plain-class (framework-free) repo/adapter through Nest DI
Our repos/hashers take their dependency as a **constructor argument** (so they stay unit-testable with fakes). Nest cannot auto-resolve a type-only constructor param. **Always use a factory provider:**
```ts
{ provide: 'EventRepository',
  useFactory: (prisma: PrismaService) => new PrismaEventRepository(prisma),
  inject: [PrismaService] },
{ provide: 'BookingRepository',
  useFactory: (prisma: PrismaService) => new PrismaBookingRepository(prisma),
  inject: [PrismaService] },
```
Same for a service that takes ports: either `@Inject('EventRepository')` on its constructor params, or a `useFactory` that news it up with the resolved providers. **Never `useClass` a plain class that has an un-injectable constructor param.**

### P2. Anything read from `process.env` for a Nest provider → read it at init, not import
Use `registerAsync`/`useFactory`, or `@nestjs/config`. Never capture env in a top-level `Module.register({...})` call or a module-scope `const`.

### P3. Non-201 success codes are explicit
`@HttpCode(200)` on POSTs that don't create (login, book-is-201-ok, add-seats returns 200, cancel returns 200). `@HttpCode(204)` on delete. Match `docs/API-CONTRACT.md`.

### P4. 🚨 "GREEN" is not green until the **integration lane** passes
A unit-green commit that hasn't run `npm run test:int` is **not** done. Before every `(GREEN)` commit on anything with a controller, repo, guard, or module:
```
npm run test        # unit
npm run test:int    # real Postgres — THIS is what caught all 3 bugs above
npm run typecheck && npm run lint
```
If the integration lane is red, the WO is not done — do not commit it as GREEN.
