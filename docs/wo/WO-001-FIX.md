# WO-001-FIX — Corrections from review

> Builder: apply these exact fixes, then commit. One commit, co-author trailer required. Do ONLY these fixes.

## Fix 1 (BLOCKING) — `.env.example` is gitignored, so it never got committed
In `.gitignore`, the line `.env.*` matches `.env.example`. Add a negation **after** the env lines so the example is tracked:
```
.env
.env.*
!.env.example
```
Then `git add -f .env.example` is NOT needed once the negation is in — just `git add .gitignore .env.example`. Verify with `git check-ignore .env.example` → it should print nothing (not ignored).

## Fix 2 — Align `.env.example` with the locked contract (docs/API-CONTRACT.md) and WO-002
Replace the file contents with exactly:
```
DATABASE_URL="postgresql://booking:booking@localhost:5432/booking?schema=public"
JWT_SECRET="change-me-in-production"
JWT_EXPIRES_IN="1h"
PORT=3000
CORS_ORIGIN="http://localhost:5173"
ADMIN_BOOTSTRAP_EMAIL="admin@example.com"
ADMIN_BOOTSTRAP_PASSWORD="ChangeMe123!"
```
(DB creds now match the docker-compose in WO-002; JWT expiry is 1h per contract; PORT + CORS_ORIGIN added.)

## Fix 3 — Add `CONTRIBUTING.md` at repo root
Content (the RGR + co-author rules — source of truth is docs/HANDOFF.md):
```markdown
# Contributing

## Commit discipline — strict Red-Green-Refactor
1. Write failing test(s) first → commit `test(scope): <behavior> (RED)`
2. Minimum code to pass → commit `feat(scope): <behavior> (GREEN)`
3. Optional cleanup, tests still green → `refactor(scope): <what>`
Never combine RED and GREEN. Never squash these.

## AI co-authorship (mandatory)
Every AI-assisted commit ends with two blank lines then:
`Co-authored-by: <Tool Name> <AI@users.noreply.github.com>`

## AI chat logs
Export each build session's RAW, UNEDITED transcript into `prompts/`.
Do not summarise or edit it.

## Architecture
See docs/API-CONTRACT.md (conventions) and docs/WORKORDERS.md (backlog).
Domain layer is pure TypeScript — no framework imports.
```

## Fix 4 — README prerequisite
Change `Node.js 24+` to `Node.js 20 LTS`.

## Verify
- [ ] `git check-ignore .env.example` prints nothing
- [ ] `git ls-files | grep .env.example` shows it tracked
- [ ] `.env.example` DB creds match docker-compose (booking/booking/booking)
- [ ] `CONTRIBUTING.md` exists and is tracked
- [ ] README says Node 20 LTS

## Commit
```
fix(repo): track .env.example, align env with contract, add CONTRIBUTING

- Add !.env.example negation so the env template is committed (was gitignored)
- Correct DATABASE_URL creds, JWT_EXPIRES_IN=1h, add PORT + CORS_ORIGIN
- Add CONTRIBUTING.md with RGR + co-author rules
- README: Node 20 LTS

Co-authored-by: Kilo Code (Nemotron 3.5) <AI@users.noreply.github.com>
```

## Separately (YOU, not the builder — process)
Export Kilo Code's REAL session transcript for WO-001 and replace the summarized
`prompts/WO-001-repo-bootstrap-2026-12-10.md` with the raw export. Summarized
history risks rejection per the kata.
