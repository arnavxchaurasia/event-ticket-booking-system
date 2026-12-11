# ADR-004: Deleting an event with bookings is blocked (409), not cascaded

**Status:** Accepted · 2026-12-11

## Context

`DELETE /api/events/:id` is admin-only. An event may have booking rows — confirmed
(active) or cancelled (historical). A booking is a financial/audit record: it
stores the user, the ticket count, and the total price **at the time of booking**.
Hard-deleting an event out from under those rows would either orphan them or
destroy history.

Two correctness hazards:

1. **Scope mismatch.** The foreign key `booking.event_id → event.id` is
   `onDelete: Restrict`, which refuses the delete if **any** booking row references
   the event. An application pre-check that only counted *confirmed* bookings would
   pass for an event with cancelled-only bookings, then the DB would reject the
   delete — surfacing as an unhandled **500**.
2. **TOCTOU race.** Even a correct pre-check and the delete are two statements; a
   booking can land in the gap, and the FK then fires at the `delete`.

## Decision

**Block the delete whenever any booking row exists**, and return a clean domain
error (`EventHasBookingsError` → **409 `EVENT_HAS_BOOKINGS`**), by two layers that
agree on scope:

- **Pre-check:** `hasBookings(eventId)` counts **any** booking row (confirmed or
  cancelled) — the same scope as the FK — so the common case is a fast, explicit
  409 with no DB error.
- **Backstop:** the repository's `delete` catches the FK violation (Prisma
  `P2003`) and throws the same `EventHasBookingsError`. This covers the TOCTOU race
  — a booking that lands after the pre-check still yields a 409, never a 500.

Admins who genuinely want an event gone cancel/retire it rather than hard-delete;
the booking history is preserved.

## Alternatives considered

- **Cascade delete** (`onDelete: Cascade`) — silently destroys booking/financial
  history; rejected.
- **Soft-delete the event** (an `archived_at` column, hidden from listings) — a
  reasonable future step and arguably better UX, but it widens the schema and every
  read path. Deferred; blocking is correct and sufficient for the kata.
- **Only confirmed bookings block** — leaves the 500 on cancelled-only events and
  treats history as disposable; rejected.

## Consequences

- Deterministic, test-backed behaviour (`event-admin-concurrency.int.spec.ts`
  deletes an event whose only booking is cancelled → 409, event survives).
- The app check and the DB constraint can never disagree.
- An admin cannot remove an event that was ever booked; documented as intended.
