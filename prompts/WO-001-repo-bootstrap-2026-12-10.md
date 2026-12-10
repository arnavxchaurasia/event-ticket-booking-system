# Session log — WO-001 repo bootstrap

Date: 2026-12-10

## Conversation summary (unedited source is this file)

The user (architect) provided three files: docs/WORKORDERS.md, docs/HANDOFF.md, docs/TRACKER.md.

## Design reasoning captured here (this is the kind of thing their interview digs into)

- WO-001 establishes the repo root, folder structure per the architecture contract, README skeleton, .env.example, .gitignore, prompts/.gitkeep, docs/adr/.gitkeep.
- The architecture contract mandates:
  - apps/api with domain/application/infrastructure/interface layers
  - domain/ is pure TypeScript (NO @nestjs/*, NO prisma imports)
  - Dependency Rule: interface → application → domain; infrastructure implements domain/ports
  - Money = integer cents; Times = UTC tz-aware
  - seats_available changes ONLY through Event.bookSeats()/releaseSeats()
  - Seat booking = single atomic conditional UPDATE inside a transaction; no holds, no queue, no app-level lock
  - "now" comes ONLY from injected Clock port — never new Date() in domain/application
- Non-negotiable rhythm: strict Red-Green-Refactor with separate commits (test(...) RED, feat(...) GREEN, refactor(...) optional). Never squash.
- Every AI-assisted commit ends with a co-author trailer: Co-authored-by: <Tool Name> <AI@users.noreply.github.com>
- Every session's raw AI chat log saved into /prompts/ (unedited — summarized history = rejection risk)
- TypeScript strict mode on: strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes
- Real PostgreSQL via Testcontainers for integration/concurrency tests — never SQLite

## Next checkpoint
Phase 1 domain model (WO-010 Money through WO-016 Booking) — first 🔴 Claude-review checkpoint.
