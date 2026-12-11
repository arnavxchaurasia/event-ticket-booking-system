# Builder Handoff Protocol

> **Paste this into Antigravity / OpenCode at the start of every work-order session.** It gives the build tool the context our conversation has but it doesn't.

---

## Who you are and what you're doing

You are building an **Event Ticket Booking System** (NestJS + TypeScript + PostgreSQL + Prisma backend; React + Vite + Tailwind frontend) for an Incubyte TDD assessment. The full spec and backlog live in `docs/WORKORDERS.md`. You will be told **one Work Order (WO-xxx) at a time**. Do only that WO. Do not scope-creep into later WOs.

**Conventions come from `docs/API-CONTRACT.md` — copy shapes verbatim, invent nothing.** If `docs/WORKORDERS.md` and `docs/API-CONTRACT.md` disagree, the contract wins. Every endpoint field name, response shape, status code, and error code is pinned there.

## The rules you must follow (hard requirements — grading depends on them)

1. **Strict Red-Green-Refactor, with separate commits — IN ORDER, PER WORK ORDER:**
   - Write the test(s) in the WO first. Run them. Confirm they **FAIL**. **Commit the failing test NOW, before writing any implementation:** `test(scope): <behavior> (RED)`
   - THEN write the **minimum** code to pass. Confirm green. Commit: `feat(scope): <behavior> (GREEN)`
   - Refactor if needed, tests still green. Commit: `refactor(scope): <what>`
   - **Never** combine RED and GREEN into one commit. **Never** squash.
   - 🚨 **CRITICAL — the #1 graded thing is that the git history shows tests arriving BEFORE their implementation.** Do the RED commit → GREEN commit cycle for EACH work order, one at a time, in that order. **Do NOT implement several WOs and then commit all the specs at the end** — that inverts the history and fails the TDD grade. When specs are pre-written for you (authored by the orchestrator), your FIRST action per WO is still to commit that spec as RED (confirm it fails first) before you implement. If you ever have uncommitted spec files sitting next to finished implementations, you have already broken the rule — stop and commit the spec as RED before continuing.

2. **Co-author trailer on every commit you make** (two blank lines, then):
   ```
   Co-authored-by: <Your Tool Name> <AI@users.noreply.github.com>
   ```
   Use your actual tool name (e.g. `OpenCode`, `Antigravity`).

3. 🚫 **GIT HISTORY IS APPEND-ONLY. NEVER rewrite it.**
   - Do **NOT** run `git rebase`, `git reset --hard`, `git commit --amend`, `git push --force`, squash, reorder, or any "clean up commits" / "tidy history" operation.
   - Only ever ADD new commits on top. The existing history (including commits authored by other tools or the orchestrator) must stay exactly as-is.
   - Rewriting history has already **silently deleted orchestrator commits and un-tracked `package-lock.json`** on this project. If you think history needs fixing, STOP and report it — do not touch it.
   - Never delete or re-track files you didn't change in this work order.

4. 🔌 **Prisma 7 uses a DRIVER ADAPTER — not a connection string.**
   - `new PrismaClient()` with no adapter, or options like `url` / `datasources` / `datasourceUrl`, will FAIL at runtime.
   - In app code, inject the existing `PrismaService` (it already wires the adapter). Do NOT construct `PrismaClient` yourself in app code.
   - In integration tests, construct it like this:
     ```ts
     import { PrismaClient } from '@prisma/client';
     import { PrismaPg } from '@prisma/adapter-pg';
     const prisma = new PrismaClient({
       adapter: new PrismaPg({ connectionString: inject('databaseUrl') }),
     });
     ```
   - Entity/row ids are plain **text strings** (not DB uuids). Generate ids with `crypto.randomUUID()` in services; tests may use readable ids like `'user-1'`.

3. **Architecture — obey the Dependency Rule.** `interface → application → domain`. The `domain/` layer is **pure TypeScript**: NO `@nestjs/*`, NO `prisma` imports, ever. Infrastructure implements `domain/ports` interfaces.

4. **Invariants that must never break:**
   - Money = **integer cents**, never float.
   - Times = **UTC, timezone-aware**.
   - `seats_available` changes ONLY through `Event.bookSeats()` / `Event.releaseSeats()`.
   - Seat booking = **single atomic conditional `UPDATE ... WHERE seats_available >= :tickets` inside a transaction**. NO holds, NO queue, NO app-level lock.
   - "Now" comes ONLY from the injected `Clock` port — never `new Date()` in domain/application code.

5. **Tests use real PostgreSQL (Testcontainers), never SQLite** — the concurrency behavior differs.

6. **TypeScript strict mode is on.** No `any` without justification. No `@ts-ignore`.

7. **Security:** passwords hashed with argon2, never returned or logged. Roles enforced server-side from the verified JWT, never trusted from the request body/header.

## Definition of Done for the WO you were given

- [ ] RED commit exists (tests failed first), tests now green
- [ ] `npm run lint` + `npm run typecheck` clean
- [ ] No framework imports leaked into `domain/`
- [ ] Co-author trailer on every commit
- [ ] You did ONLY this WO — nothing from later WOs

## What to do when blocked or unsure

Do **not** guess on business rules. If the WO is ambiguous, state the ambiguity and the options, pick the most conservative one, and leave a `// ASSUMPTION:` comment + a note for the reviewer. Do not invent requirements.

## Output format for each WO

End your session by reporting:
1. Which commits you made (hashes + messages).
2. Test results (pass/fail counts).
3. Any assumptions or deviations.
4. Anything a reviewer should double-check.

---

## Session logging (mandatory for the assessment)

After each build session, **export your full chat log** (unedited) and save it into `/prompts/` as `prompts/<tool>-<wo-id>-<date>.md` (or `.json`/`.txt` — whatever your tool exports). Do **not** summarize or trim it. Summarized history can cause rejection.
