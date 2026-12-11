# WO-002-FIX — Corrections from review

> Builder: apply these exact fixes, then commit (one commit, co-author trailer). Do ONLY these. The scaffold itself works (typecheck passes, health endpoint correct) — this is cleanup of template pollution + a gitignore gap.

## Fix 1 (BLOCKING) — ignore agent-tool cruft so it never gets committed
The scaffold created `.agents/`, `.claude/`, `.cursor/` skill-dump folders under `apps/api`. They are NOT tracked yet, but they are also NOT ignored — a future `git add .` would commit megabytes of tool cruft.
Add to the ROOT `.gitignore`:
```
# AI build-tool scaffolding (not project code)
.agents/
.claude/
.cursor/
**/.agents/
**/.claude/
**/.cursor/
```
Verify: `git check-ignore apps/api/.cursor` prints the path (ignored).

## Fix 2 — Remove unrequested external telemetry (`@nestjs/observe`)
The scaffold added `@nestjs/observe` with placeholder secrets (`YOUR_APP_KEY`/`YOUR_APP_SECRET`). We did not ask for this; observability is WO-063 (pino, our own). Remove it:
- In `src/app.module.ts`: delete the `createObserveModule` import, the `export const { ObserveModule, ObserveInstrument } = ...` line, and the `ObserveModule.forRoot({...})` entry from `imports`.
- In `src/main.ts`: remove `ObserveInstrument` from the import and remove `{ instrument: ObserveInstrument }` from `NestFactory.create(AppModule, ...)` → just `NestFactory.create(AppModule)`.
- Uninstall the package: `npm remove @nestjs/observe`.
- Confirm `npm run typecheck` and `npm run build` still pass.

## Fix 3 — Clean package.json scripts
- Remove `"postinstall": "prisma skills sync || exit 0"` (agent-tooling, not needed to run the app).
- Remove `"deploy": "nest deploy"` (not used).
Keep: build, typecheck, format, start, start:dev, start:prod, lint, test, test:watch, test:cov, test:e2e.

## Verify (acceptance)
- [ ] `git check-ignore apps/api/.cursor apps/api/.claude apps/api/.agents` → all ignored
- [ ] No `@nestjs/observe` anywhere (grep returns nothing)
- [ ] `npm run typecheck` clean, `npm run build` succeeds
- [ ] `docker compose up -d` then `npm run start:dev` boots; `curl http://localhost:3000/api/health` → `{"status":"ok"}`
- [ ] package.json has no `postinstall`/`deploy` scripts

## Commit
```
fix(api): remove scaffold telemetry, ignore agent cruft, clean scripts

- gitignore .agents/.claude/.cursor tool dumps
- remove unrequested @nestjs/observe module + placeholder secrets
- drop prisma-skills postinstall and nest deploy script

Co-authored-by: <tool you used> <AI@users.noreply.github.com>
```

---

## DECISION PENDING (do not change until the architect confirms)
The scaffold used **Vitest** (not Jest) and **oxlint** (not ESLint), and is **ESM**. These differ from the original lock but are valid, modern, faster tools. Recommendation: **accept them and update docs/API-CONTRACT.md** rather than rip them out (rework risk). WO-003 must then configure Vitest integration tests with **no file parallelism** (`--no-file-parallelism` / `singleThread`) so Testcontainers tests share one Postgres safely. Await the architect's confirmation before any test-runner change.
