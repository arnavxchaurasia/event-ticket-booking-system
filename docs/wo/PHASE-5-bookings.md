# PHASE 5 — Bookings 🔴 (WO-050 → WO-053) — THE GRADED CORE

> **Read `docs/HANDOFF.md` first** — rules 3 (append-only history), 4 (Prisma 7 adapter), **5 (GREEN needs the integration lane)**, 6 (factory-wire plain-class repos). Conventions: `docs/API-CONTRACT.md`.
>
> This is the single most important phase. The whole assessment is really asking: *can you prevent overselling under concurrency without holds, queues, or app locks?* The answer is **one atomic conditional UPDATE inside a transaction.** Everything else is plumbing.

## 📋 PROGRESS TRACKER
```
[ ] WO-050 Book tickets (atomic decrement + booking)  🔴
[ ] WO-051 Concurrency test — 20-on-10, exactly 10 win 🔴  (authored spec)
[ ] WO-052 My bookings (GET /api/bookings/me)          🟢
[ ] WO-053 Cancel booking (atomic return, no double)   🔴
[ ] PHASE GATE: test + test:int + typecheck + lint ALL green
```

## Authored specs (DO NOT MODIFY) — your RED, commit first
- `src/application/bookings/bookings.service.spec.ts` — book/cancel/myBookings orchestration (unit).
- `test/integration/booking-concurrency.int.spec.ts` — **the money shot**: no oversell under 20-way contention + concurrent double-cancel returns seats once.

## 🔒 The concurrency rule (non-negotiable — ADR-001)
```sql
-- Inside ONE transaction:
UPDATE events SET seats_available = seats_available - :tickets
 WHERE id = :eventId AND seats_available >= :tickets;   -- affected rows = 0 ⇒ REJECT
INSERT INTO bookings (...);                              -- only runs if decrement won
```
- The `WHERE seats_available >= :tickets` **is** the guard. Postgres row locks serialize concurrent UPDATEs on the same row, so exactly `seats` racers win. **No `SELECT` then `UPDATE`** (that's the oversell bug). **No holds, no queue, no `SELECT ... FOR UPDATE` loop, no app mutex, no advisory lock.**
- If affected rows = 0 → throw `InsufficientSeatsError` → the transaction rolls back → booking is NOT inserted and seats are untouched.
- The DB `CHECK (seats_available >= 0)` from WO-020 is the backstop; the conditional WHERE is the primary guard.

## Domain errors to add (each `extends DomainError`)
`booking-not-found.error.ts` → `BookingNotFoundError`, `not-booking-owner.error.ts` → `NotBookingOwnerError`.
(`InsufficientSeatsError`, `EventAlreadyStartedError`, `BookingAlreadyCancelledError`, `CannotCancelAfterStartError`, `EventNotFoundError` already exist.)
Extend `DomainExceptionFilter` MAP: `BookingNotFoundError`→404 `BOOKING_NOT_FOUND`, `NotBookingOwnerError`→403 `FORBIDDEN`, `BookingAlreadyCancelledError`→409 `BOOKING_ALREADY_CANCELLED`, `CannotCancelAfterStartError`→422 `EVENT_ALREADY_STARTED`, `EventAlreadyStartedError`→422 `EVENT_ALREADY_STARTED`, `InsufficientSeatsError`→409 `INSUFFICIENT_SEATS`.

## Extend the BookingRepository port — `src/domain/ports/booking-repository.ts`
```ts
import type { Booking } from '../entities/booking.js';

export interface BookingRepository {
  /** Atomic: conditional seat decrement + booking INSERT in one tx.
   *  Throws InsufficientSeatsError if the decrement affects 0 rows. */
  createWithSeatDecrement(booking: Booking): Promise<void>;

  /** Atomic: flip this booking to cancelled IFF still confirmed, then return
   *  its seats to the event — in one tx. Throws BookingAlreadyCancelledError
   *  if another tx already cancelled it (0 rows flipped) so seats return once. */
  cancelConfirmed(booking: Booking): Promise<void>;

  findById(id: string): Promise<Booking | null>;
  findByUser(userId: string): Promise<Booking[]>;
}
```

## Repository impl — `src/infrastructure/persistence/prisma-booking.repository.ts`
Use `prisma.$transaction(async (tx) => { ... })` and **`tx.$executeRaw`** (returns affected-row count). Prisma 7 tagged-template `$executeRaw` parameterizes safely — do NOT string-concatenate.
```ts
import { PrismaClient } from '@prisma/client';
import { InsufficientSeatsError } from '../../domain/errors/insufficient-seats.error.js';
import { BookingAlreadyCancelledError } from '../../domain/errors/booking-already-cancelled.error.js';

async createWithSeatDecrement(booking: Booking): Promise<void> {
  await this.prisma.$transaction(async (tx) => {
    const affected = await tx.$executeRaw`
      UPDATE "events" SET "seats_available" = "seats_available" - ${booking.tickets.value}
      WHERE "id" = ${booking.eventId} AND "seats_available" >= ${booking.tickets.value}`;
    if (affected === 0) throw new InsufficientSeatsError('Not enough seats available');
    await tx.booking.create({
      data: {
        id: booking.id,
        userId: booking.userId,
        eventId: booking.eventId,
        tickets: booking.tickets.value,
        totalPriceCents: booking.totalPrice.toCents(),
        status: 'confirmed',
        createdAt: booking.createdAt,
        cancelledAt: null,
      },
    });
  });
}

async cancelConfirmed(booking: Booking): Promise<void> {
  await this.prisma.$transaction(async (tx) => {
    const flipped = await tx.$executeRaw`
      UPDATE "bookings" SET "status" = 'cancelled', "cancelled_at" = now()
      WHERE "id" = ${booking.id} AND "status" = 'confirmed'`;
    if (flipped === 0) throw new BookingAlreadyCancelledError('Booking already cancelled');
    await tx.$executeRaw`
      UPDATE "events" SET "seats_available" = "seats_available" + ${booking.tickets.value}
      WHERE "id" = ${booking.eventId}`;
  });
}
```
(Use the actual `@map` column names from `schema.prisma` in the raw SQL — `seats_available`, `cancelled_at`, etc.) `findById` / `findByUser` map rows → `Booking.rehydrate` via a `booking.mapper.ts`.

## Application — `src/application/bookings/bookings.service.ts`
Make `bookings.service.spec.ts` green. Constructor order **must** match the spec: `(bookings, events, clock, ids)`.
```ts
export class BookingsService {
  constructor(
    private readonly bookings: BookingRepository,
    private readonly events: EventRepository,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async book(userId: string, eventId: string, ticketsRaw: number): Promise<Booking> {
    const tickets = TicketQuantity.of(ticketsRaw);          // 400 on bad qty
    const event = await this.events.findById(eventId);
    if (!event) throw new EventNotFoundError('Event not found');     // 404
    if (event.hasStarted(this.clock)) throw new EventAlreadyStartedError('Event already started'); // 422
    const booking = Booking.create({
      id: this.ids.generate(),
      userId, eventId,
      tickets,
      unitPrice: event.price,                                // price FROZEN here
      createdAt: this.clock.now(),
    });
    await this.bookings.createWithSeatDecrement(booking);    // atomic guard (409 if full)
    return booking;
  }

  async cancel(bookingId: string, userId: string): Promise<Booking> {
    const booking = await this.bookings.findById(bookingId);
    if (!booking) throw new BookingNotFoundError('Booking not found');   // 404
    if (booking.userId !== userId) throw new NotBookingOwnerError('Not your booking'); // 403
    const event = await this.events.findById(booking.eventId);
    if (!event) throw new EventNotFoundError('Event not found');
    booking.cancel(this.clock, event.startsAt);              // 409 double / 422 after start
    await this.bookings.cancelConfirmed(booking);            // atomic flip + seat return
    return booking;
  }

  myBookings(userId: string): Promise<Booking[]> {
    return this.bookings.findByUser(userId);
  }
}
```
> Note the ordering in `book`: validate qty → load event → past-event guard (domain) → build booking (freeze price) → **atomic decrement is the authoritative seats guard**. The in-memory `Event.bookSeats` is NOT used for the seat check here — a read-modify-write would oversell.

## HTTP — `src/interface/http/bookings.controller.ts` + DTOs
| Method | Path | Auth | Body | Success |
|---|---|---|---|---|
| POST | `/api/events/:id/book` | user (any logged-in) | `{ tickets }` | 201 booking |
| GET | `/api/bookings/me` | user | — | 200 `[booking…]` |
| POST | `/api/bookings/:id/cancel` | user | — | 200 booking |

- All three are authenticated (NOT `@Public`) — the global `JwtAuthGuard` covers them; no `@Roles` (any user). Get the caller id from `@CurrentUser()` (the verified token), **never** the body.
- `BookTicketsDto`: `tickets` (IsInt, Min(1)). `@HttpCode(201)` on book, `@HttpCode(200)` on cancel.
- Serialize bookings to the contract shape: `{ id, eventId, tickets, totalPriceCents, status, createdAt, cancelledAt }` (+ event summary on `/me` if the contract says so — check `docs/API-CONTRACT.md`). Never leak another user's data: `/me` and cancel use the token's `sub`.
- Wire `BookingsService` + repos in a `BookingsModule` using **factory providers** (HANDOFF rule 6).

## Integration (e2e) — write RED first (besides the authored concurrency spec)
A thin controller e2e (`bookings-api.int.spec.ts`, boot `AppModule`, set env before `init()` per Phase 3): book as a logged-in user → 201 and seats decremented; book without a token → 401; book more than available → 409; book a past event → 422; `GET /bookings/me` returns only the caller's bookings; cancel someone else's booking → 403.

## ✅ PHASE GATE
- [ ] `npm run test` (incl. `bookings.service.spec.ts`) + `npm run test:int` (incl. `booking-concurrency.int.spec.ts`) green. **Run the concurrency spec 3× — it must pass every time.**
- [ ] `npm run typecheck` + `npm run lint` clean.
- [ ] Authored specs unchanged (diff them).
- [ ] No framework/Prisma import under `src/domain`.
- [ ] Seats never oversell: 20-on-10 → exactly 10 confirmed, `seats_available === 0`.
- [ ] A rejected booking leaves seats AND bookings untouched (transaction rollback).
- [ ] Concurrent double-cancel returns seats exactly once.
- [ ] Caller identity for book/cancel/me comes from the verified token, not the body.
- [ ] History append-only; existing migrations untouched.

Report: RED/GREEN hashes per piece, `test:all` summary, the concurrency spec passing 3×, confirmation the authored specs are untouched.

## Do NOT
- `SELECT` seats then `UPDATE` (read-modify-write oversells). Use the single conditional `UPDATE ... WHERE seats_available >= :n`.
- Add holds, queues, `FOR UPDATE` loops, app mutexes, or advisory locks.
- Trust `userId`/`role` from the body — use `@CurrentUser()` from the token.
- Rewrite history, edit old migrations, or modify the authored specs.
- Batch specs after implementations — RED commit first, per piece.
