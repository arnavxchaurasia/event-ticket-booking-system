# ADR-001: Seat concurrency via a single atomic conditional UPDATE

**Status:** Accepted · 2026-12-11

## Context

The seat count is the one piece of shared mutable state every concurrent request
contends for. Two buyers must never jointly take the same last seat (oversell),
and an admin editing an event must not silently undo a booking that lands at the
same moment. The kata calls this out as the graded core.

Naïve approaches fail under load:

- **SELECT availability, then UPDATE** — a classic read-modify-write; two requests
  both read "1 left" and both book → oversell.
- **Application-level locks / holds / queues** — add state to reconcile, a hold to
  expire, and a single point of contention; more moving parts, same guarantee a
  database row lock already gives for free.

## Decision

All seat mutations are expressed as **one atomic conditional UPDATE**, executed
with a parameterised `$executeRaw` inside a transaction, and the **affected row
count** is the decision:

```sql
-- book: 0 rows affected ⇒ InsufficientSeatsError, transaction rolls back
UPDATE events SET seats_available = seats_available - :n
 WHERE id = :id AND seats_available >= :n;
```

Postgres takes a row lock on the matching row, so concurrent UPDATEs serialise and
re-evaluate `seats_available >= :n` against the committed value. Exactly as many
racers as there are seats win; the rest see 0 rows and are rejected. Correct at
the default **READ COMMITTED** isolation — no `SERIALIZABLE`, no retries.

The same shape governs every seat write:

| Path | Statement | Guard |
|------|-----------|-------|
| Book | `seats_available = seats_available - :n WHERE … >= :n` | 0 rows → reject |
| Cancel | `status='cancelled' WHERE status='confirmed'`, then `seats_available = seats_available + :n` | flip is the idempotency guard — seats returned exactly once |
| Admin add-seats | `seats_available += :n, seats_total += :n` | atomic delta, never a whole-row rewrite |
| Admin update (metadata) | writes name/venue/price/… **but not the seat columns** | can't clobber a concurrent decrement |

The admin paths were brought onto this model in a later change: `addSeats` became
an atomic delta, and `updateEvent`'s persistence stopped writing `seats_available`
/ `seats_total` entirely (they are owned solely by the atomic paths). An
integration spec drives three concurrent `addSeats` against 15 racing bookings and
asserts the counter is never lost.

## Consequences

- **Pro:** correctness under contention with no bespoke concurrency machinery;
  proven by `booking-concurrency.int.spec.ts` (20-on-10 → exactly 10, 3×) and
  `event-admin-concurrency.int.spec.ts` against a real Postgres (Testcontainers).
- **Pro:** the seat counter has exactly one owner (the atomic SQL), so every other
  write path is free to ignore it.
- **Con:** seat logic lives in SQL strings, slightly outside the domain model. We
  accept this: it is the one place where the database is the source of truth, and
  the strings are parameterised and covered by integration tests.
- **Con:** no over-capacity queue / waitlist. Out of scope; a rejected booking is
  a clean 409 the client can retry.
