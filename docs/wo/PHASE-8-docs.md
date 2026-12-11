# PHASE 8 — Docs, proof, polish — WO-080 → WO-083

> **Read `docs/HANDOFF.md`.** This phase is what turns working code into a submission that scores — and avoids the two things that cause **immediate rejection**: a summarized `prompts/` history, and a missing "My AI Usage" section. Do this phase **after Phase 9** so screenshots show the hardened UI.
>
> The backend (Phases 0–6) and frontend (Phase 7, hardened in Phase 9) are complete and reviewed. Everything here is additive docs/quality — no behavior changes except tests added by WO-082.

## 📋 PROGRESS TRACKER
```
[~] WO-080 ADRs — 001/004/006 already authored (orchestrator); builder writes 002/003/005
[ ] WO-081 README (overview, setup, test report, screenshots, My AI Usage)  ⚠️ + raw prompts/
[ ] WO-082 Mutation testing (Stryker) on domain + booking/event services
[ ] WO-083 Deploy (optional — brownie points)
[ ] PHASE GATE: all ADRs present; README complete; prompts/ RAW; mutation score reported
```

---

## WO-080 🟢 ADRs (Architecture Decision Records)
**Status:** `docs/adr/` already contains, authored by the orchestrator:
- **ADR-001** — seat concurrency via a single atomic conditional UPDATE (covers booking, cancel, and the admin add-seats/update paths).
- **ADR-004** — delete-with-bookings blocked (409), FK-safe (`P2003` → `EventHasBookingsError`).
- **ADR-006** — REST over GraphQL (considered and rejected).

**Author the remaining three** (same template: **Status · Context · Decision · Consequences · Alternatives**; short, honest, cross-link with `[[...]]`/relative links):
- **ADR-002 — Rich domain model + value objects + the Dependency Rule.** Why the domain layer is framework-free; Money/EventCode/TicketQuantity as value objects (integer cents, no floats); ports & adapters (hexagonal); why business rules live in entities, not controllers.
- **ADR-003 — Scale posture (documented-and-rejected).** What we'd do at 10×/100× and why we *didn't* now: rate-limit today; cache read-heavy lists but **never seat counts**; thresholds for read replicas → date-partitioning of events/bookings → sharding; edge/CDN only the static frontend. Make the thresholds concrete.
- **ADR-005 — Auth: stateless JWT (access-only) + argon2 + admin bootstrap.** Why access-only (no refresh) for a kata; argon2id for hashing; how the first admin is seeded; the XSS/localStorage tradeoff on the client (link the frontend note).
**Done when:** ADR-002/003/005 exist beside 001/004/006; the README links an ADR index.

## WO-081 🟢 README — the deliverable ⚠️ (highest marks + rejection-avoidance)
**Depends on:** Phase 9 (for screenshots), WO-082 (for the mutation score).
**Write `README.md` at the repo root** with:
- **Overview** — what it is, the stack, a one-line architecture summary + link to the ADRs.
- **Setup & run (copy-pasteable)** — **backend**: env vars, Postgres via `docker-compose`, `prisma migrate deploy`, start; **frontend**: `VITE_API_URL`, install, `dev`, `build`. Include **admin bootstrap** steps and how to create test data.
- **Test report** — commands for unit / integration / frontend tests, with the latest results pasted (backend **unit 84 + integration 63** green; frontend component tests; + the **mutation score** from WO-082). A screenshot or copy of the run output.
- **Screenshots** — events grid, booking modal, My Bookings, admin UI; **desktop + mobile**. (Take them against the Phase-9 UI.)
- **"My AI Usage" (MANDATORY)** — which tools: **Claude** as orchestrator/reviewer + author of the correctness-critical test specs and work orders; **Antigravity + Kilo Code (Nemotron)** as the builder. **How**: Claude wrote per-phase WOs, authored the RED specs for the graded logic, and reviewed/fixed the builder's output; the builder implemented each WO under TDD. An honest **reflection** on how this split affected speed/quality (e.g. "the builder passed what it ran and failed what it didn't, which is why the review lane caught the real integration bugs").
- **Concurrency highlight** — the crown jewel: the atomic `UPDATE … WHERE seats_available >= :n` snippet + link to ADR-001, and the admin-path hardening.
- **Links** — ADR index; live demo (if WO-083).
**⚠️ `prompts/` — CRITICAL, rejection risk:** the folder must contain the **RAW, unedited** AI chat exports (`.md`/`.json`/`.jsonl`/`.txt`, or public share links) for **every** session — Claude's **and** the builder's. Replace any summarized/edited transcripts with the real exports. *"Summarised or edited history may lead to immediate rejection."* Redact only credentials, personal info, and local paths.
**Done when:** README has every section incl. My AI Usage + screenshots + test report; `prompts/` holds raw transcripts for every session used.

## WO-082 🟢 Mutation testing (Stryker)
**Depends on:** backend test suite.
**Steps:** add Stryker (`@stryker-mutator/core` + the Vitest runner) for `apps/api`. Target the **correctness-critical** code: the domain (Money, Event, Booking, value objects) and the booking/event **services** — not the whole app. Run it; **record the mutation score in the README test report**. Review surviving mutants and **kill the meaningful ones** with added tests (RED→GREEN). Don't chase 100% — note any mutants intentionally left alive and why.
**Done when:** Stryker runs, the score is in the README, and important survivors are killed with new green tests.

## WO-083 🟢 Deploy (optional — brownie points)
**Steps:** deploy the **static frontend** (Vercel/Netlify) + the **API** (Render/Fly/Railway) + a **managed Postgres**. Set `CORS_ORIGINS` to the deployed frontend origin and `VITE_API_URL` to the deployed API; run migrations on deploy; seed an admin. Add the live URL to the README.
**Done when:** the live URL works end-to-end (register → book → cancel) and is linked in the README. *(Skip if time-boxed — it's optional.)*

---

## ✅ PHASE GATE
- [ ] ADR-001–006 all present (002/003/005 authored this phase).
- [ ] README complete: overview, setup (BE + FE), test report (with mutation score), screenshots (desktop + mobile), **My AI Usage**, ADR links.
- [ ] `prompts/` contains **raw** transcripts for every session (Claude + builder) — no summaries.
- [ ] Mutation score reported; meaningful survivors killed.
- [ ] (Optional) live deployment linked.

## Do NOT
- Summarize, edit, or convert the `prompts/` history — it risks immediate rejection.
- Commit secrets (`.env`, real keys) or a live DB URL.
- Claim a test count or mutation score you didn't actually run.
- Rewrite git history.
