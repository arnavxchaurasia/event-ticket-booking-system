# PHASE 1 — Domain Layer (WO-011 → WO-016) — FULL WORK ORDER

> **Builder: this is your complete, self-contained guide for Phase 1.** Work top to bottom.
> **Golden rules (re-read before every step):**
> 1. **Pure domain** — NO `@nestjs/*`, NO `prisma`, NO framework imports in any file you create here.
> 2. **ESM** — every relative import ends in `.js` (e.g. `import { Money } from './money.js'`).
> 3. **The `*.spec.ts` files, `clock.ts`, and `fixed-clock.ts` are ALREADY WRITTEN. Never edit them.** Your job is to create the non-spec files so the specs pass.
> 4. One WO at a time. For each: confirm RED → commit spec → implement → GREEN → verify → tick the box here.
> 5. Co-author trailer on EVERY commit.

---

## 📋 PROGRESS TRACKER — update this as you go (commit the change with each WO)

```
[ ] WO-010 Money   (done prior)
[x] WO-011 TicketQuantity   (spec RED → impl GREEN)
[x] WO-012 EventCode
[x] WO-013 Email
[x] WO-014 SystemClock
[x] WO-015 Event entity     (the big one)
[x] WO-016 Booking entity
[x] PHASE GATE: npm run test:all green, typecheck + lint clean, no framework imports in domain
```
Change `[ ]` → `[x]` as each WO goes green. If you get stuck on one, leave it `[~]` and report it — do NOT move on in a way that breaks other WOs.

---

## 🔁 THE LOOP (do this for every WO below)

1. **Read the spec file** named in the WO. It is the source of truth for behavior.
2. **Run `npm run test`** → the new suite FAILS (RED). Good.
3. **Commit the spec as RED** (only if it isn't already committed):
   `test(domain): <name> spec (RED)` + `Co-authored-by: Claude <AI@users.noreply.github.com>`
4. **Create the files** listed in the WO, using the implementation guide (code is given — type it exactly, adjust only if the spec demands).
5. **Run `npm run test`** → suite PASSES (GREEN).
6. **Commit:** `feat(domain): implement <name> (GREEN)` + your tool's co-author trailer.
7. **Verify:** `npm run typecheck` clean, `npm run lint` clean.
8. **Tick the box** in the tracker above.

> Already-existing shared files (DO NOT TOUCH): `src/domain/errors/domain-error.ts`, `src/domain/ports/clock.ts`, `src/domain/ports/fixed-clock.ts`, and all `*.spec.ts`.
> Pattern reminder — every domain error extends the existing base:
> ```ts
> import { DomainError } from './domain-error.js';
> export class XxxError extends DomainError {}
> ```

---

## WO-011 — TicketQuantity
**Spec:** `src/domain/value-objects/ticket-quantity.spec.ts`
**Create 2 files:**

`src/domain/errors/invalid-ticket-quantity.error.ts`
```ts
import { DomainError } from './domain-error.js';

export class InvalidTicketQuantityError extends DomainError {}
```

`src/domain/value-objects/ticket-quantity.ts`
```ts
import { InvalidTicketQuantityError } from '../errors/invalid-ticket-quantity.error.js';

/** Whole number of tickets, at least 1. Invalid quantities cannot be constructed. */
export class TicketQuantity {
  private constructor(public readonly value: number) {}

  static of(n: number): TicketQuantity {
    if (!Number.isSafeInteger(n) || n < 1) {
      throw new InvalidTicketQuantityError(`Invalid ticket quantity: ${n}`);
    }
    return new TicketQuantity(n);
  }
}
```
**Self-check:** `npm run test` → TicketQuantity suite green.

---

## WO-012 — EventCode
**Spec:** `src/domain/value-objects/event-code.spec.ts`
**Decision baked in:** normalize to UPPERCASE + trim, so uniqueness is case-insensitive.
**Create 2 files:**

`src/domain/errors/invalid-event-code.error.ts`
```ts
import { DomainError } from './domain-error.js';

export class InvalidEventCodeError extends DomainError {}
```

`src/domain/value-objects/event-code.ts`
```ts
import { InvalidEventCodeError } from '../errors/invalid-event-code.error.js';

/** Unique event code, normalized to UPPERCASE + trimmed. */
export class EventCode {
  private constructor(private readonly code: string) {}

  static of(raw: string): EventCode {
    const normalized = raw.trim().toUpperCase();
    if (normalized.length === 0) {
      throw new InvalidEventCodeError('Event code must not be empty');
    }
    return new EventCode(normalized);
  }

  get value(): string {
    return this.code;
  }

  equals(other: EventCode): boolean {
    return this.code === other.code;
  }
}
```

---

## WO-013 — Email
**Spec:** `src/domain/value-objects/email.spec.ts`
**Create 2 files:**

`src/domain/errors/invalid-email.error.ts`
```ts
import { DomainError } from './domain-error.js';

export class InvalidEmailError extends DomainError {}
```

`src/domain/value-objects/email.ts`
```ts
import { InvalidEmailError } from '../errors/invalid-email.error.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Email address, normalized to lowercase + trimmed, basic shape validated. */
export class Email {
  private constructor(private readonly address: string) {}

  static of(raw: string): Email {
    const normalized = raw.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalized)) {
      throw new InvalidEmailError(`Invalid email: ${raw}`);
    }
    return new Email(normalized);
  }

  get value(): string {
    return this.address;
  }

  equals(other: Email): boolean {
    return this.address === other.address;
  }
}
```

---

## WO-014 — SystemClock
**Spec:** `src/infrastructure/clock/system-clock.spec.ts` (Clock port + FixedClock already exist)
**Create 1 file:**

`src/infrastructure/clock/system-clock.ts`
```ts
import type { Clock } from '../../domain/ports/clock.js';

/** Production clock: the real system time. (Nest DI wiring comes in a later WO.) */
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
```
> This is the ONE place in the codebase allowed to call `new Date()`. Nowhere else in domain/application.

---

## WO-015 — Event entity ⭐ (the heart — take your time)
**Spec:** `src/domain/entities/event.spec.ts` — read ALL of it before coding.

**Step A — create the category type:** `src/domain/value-objects/event-category.ts`
```ts
export type EventCategory = 'concert' | 'conference' | 'sports' | 'theatre' | 'other';
```

**Step B — create 3 error files** (each `extends DomainError`):
```ts
// src/domain/errors/insufficient-seats.error.ts
import { DomainError } from './domain-error.js';
export class InsufficientSeatsError extends DomainError {}
```
```ts
// src/domain/errors/event-already-started.error.ts
import { DomainError } from './domain-error.js';
export class EventAlreadyStartedError extends DomainError {}
```
```ts
// src/domain/errors/seat-release-exceeds-capacity.error.ts
import { DomainError } from './domain-error.js';
export class SeatReleaseExceedsCapacityError extends DomainError {}
```

**Step C — create the entity:** `src/domain/entities/event.ts`
```ts
import type { Clock } from '../ports/clock.js';
import type { EventCategory } from '../value-objects/event-category.js';
import type { EventCode } from '../value-objects/event-code.js';
import type { Money } from '../value-objects/money.js';
import type { TicketQuantity } from '../value-objects/ticket-quantity.js';
import { InsufficientSeatsError } from '../errors/insufficient-seats.error.js';
import { EventAlreadyStartedError } from '../errors/event-already-started.error.js';
import { SeatReleaseExceedsCapacityError } from '../errors/seat-release-exceeds-capacity.error.js';

interface EventState {
  id: string;
  eventCode: EventCode;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  price: Money;
  seatsTotal: number;
  seatsAvailable: number;
  createdAt: Date;
  updatedAt: Date;
}

export class Event {
  private _seatsTotal: number;
  private _seatsAvailable: number;

  private constructor(private readonly state: EventState) {
    this._seatsTotal = state.seatsTotal;
    this._seatsAvailable = state.seatsAvailable;
  }

  /** Build from stored state (as loaded from the DB). */
  static rehydrate(props: EventState): Event {
    return new Event({ ...props });
  }

  /** Build a brand-new event: availability starts equal to total. */
  static create(props: Omit<EventState, 'seatsAvailable'>): Event {
    return new Event({ ...props, seatsAvailable: props.seatsTotal });
  }

  // --- behavior: seats change ONLY through these methods ---

  bookSeats(quantity: TicketQuantity, clock: Clock): void {
    if (this.hasStarted(clock)) {
      throw new EventAlreadyStartedError('Cannot book an event that has started');
    }
    if (quantity.value > this._seatsAvailable) {
      throw new InsufficientSeatsError(
        `Only ${this._seatsAvailable} seats remain`,
      );
    }
    this._seatsAvailable -= quantity.value;
  }

  releaseSeats(quantity: TicketQuantity): void {
    if (this._seatsAvailable + quantity.value > this._seatsTotal) {
      throw new SeatReleaseExceedsCapacityError(
        'Releasing seats would exceed total capacity',
      );
    }
    this._seatsAvailable += quantity.value;
  }

  addSeats(count: number): void {
    if (!Number.isSafeInteger(count) || count < 1) {
      throw new InsufficientSeatsError(`Invalid seat count to add: ${count}`);
    }
    this._seatsTotal += count;
    this._seatsAvailable += count;
  }

  hasStarted(clock: Clock): boolean {
    return clock.now().getTime() >= this.state.startsAt.getTime();
  }

  // --- read-only getters (NO setters) ---
  get id(): string { return this.state.id; }
  get eventCode(): EventCode { return this.state.eventCode; }
  get name(): string { return this.state.name; }
  get venue(): string { return this.state.venue; }
  get category(): EventCategory { return this.state.category; }
  get startsAt(): Date { return this.state.startsAt; }
  get price(): Money { return this.state.price; }
  get seatsTotal(): number { return this._seatsTotal; }
  get seatsAvailable(): number { return this._seatsAvailable; }
  get isSoldOut(): boolean { return this._seatsAvailable === 0; }
  get createdAt(): Date { return this.state.createdAt; }
  get updatedAt(): Date { return this.state.updatedAt; }
}
```
**Self-check:** run `npm run test` → the whole Event suite is green. If a case fails, re-read that `it(...)` block and fix the method — do NOT touch the spec.

---

## WO-016 — Booking entity
**Spec:** `src/domain/entities/booking.spec.ts`

**Step A — create 2 error files:**
```ts
// src/domain/errors/booking-already-cancelled.error.ts
import { DomainError } from './domain-error.js';
export class BookingAlreadyCancelledError extends DomainError {}
```
```ts
// src/domain/errors/cannot-cancel-after-start.error.ts
import { DomainError } from './domain-error.js';
export class CannotCancelAfterStartError extends DomainError {}
```

**Step B — create the entity:** `src/domain/entities/booking.ts`
```ts
import type { Clock } from '../ports/clock.js';
import type { Money } from '../value-objects/money.js';
import type { TicketQuantity } from '../value-objects/ticket-quantity.js';
import { BookingAlreadyCancelledError } from '../errors/booking-already-cancelled.error.js';
import { CannotCancelAfterStartError } from '../errors/cannot-cancel-after-start.error.js';

export type BookingStatus = 'confirmed' | 'cancelled';

interface BookingState {
  id: string;
  userId: string;
  eventId: string;
  tickets: TicketQuantity;
  totalPrice: Money;
  status: BookingStatus;
  createdAt: Date;
  cancelledAt: Date | null;
}

export class Booking {
  private _status: BookingStatus;
  private _cancelledAt: Date | null;

  private constructor(private readonly state: BookingState) {
    this._status = state.status;
    this._cancelledAt = state.cancelledAt;
  }

  /** New booking: total price FROZEN at creation = unitPrice * tickets. */
  static create(props: {
    id: string;
    userId: string;
    eventId: string;
    tickets: TicketQuantity;
    unitPrice: Money;
    createdAt: Date;
  }): Booking {
    return new Booking({
      id: props.id,
      userId: props.userId,
      eventId: props.eventId,
      tickets: props.tickets,
      totalPrice: props.unitPrice.multiply(props.tickets.value),
      status: 'confirmed',
      createdAt: props.createdAt,
      cancelledAt: null,
    });
  }

  /** Build from stored state (as loaded from the DB). */
  static rehydrate(props: BookingState): Booking {
    return new Booking({ ...props });
  }

  cancel(clock: Clock, eventStartsAt: Date): void {
    if (this._status === 'cancelled') {
      throw new BookingAlreadyCancelledError('Booking is already cancelled');
    }
    if (clock.now().getTime() >= eventStartsAt.getTime()) {
      throw new CannotCancelAfterStartError(
        'Cannot cancel after the event has started',
      );
    }
    this._status = 'cancelled';
    this._cancelledAt = clock.now();
  }

  // --- read-only getters (NO setters) ---
  get id(): string { return this.state.id; }
  get userId(): string { return this.state.userId; }
  get eventId(): string { return this.state.eventId; }
  get tickets(): TicketQuantity { return this.state.tickets; }
  get totalPrice(): Money { return this.state.totalPrice; }
  get status(): BookingStatus { return this._status; }
  get createdAt(): Date { return this.state.createdAt; }
  get cancelledAt(): Date | null { return this._cancelledAt; }
}
```

---

## ✅ PHASE GATE (do this after WO-016)
Run and confirm:
- [ ] `npm run test` → ALL domain suites green (Money, TicketQuantity, EventCode, Email, Clock, Event, Booking).
- [ ] `npm run typecheck` clean.
- [ ] `npm run lint` clean.
- [ ] Every `*.spec.ts`, `clock.ts`, `fixed-clock.ts` unchanged (`git diff` shows none of them modified).
- [ ] Framework check: searching the `src/domain` folder for `@nestjs` or `prisma` returns NOTHING.
- [ ] `new Date(` appears ONLY in `src/infrastructure/clock/system-clock.ts`, nowhere in `src/domain`.

Then update the progress tracker to all `[x]` and report to the orchestrator:
1. Commit hashes for each WO (RED + GREEN).
2. Final `npm run test` summary (total tests passed).
3. Confirm no spec was modified.
4. Anything you couldn't make pass.

## Learning note (why it's built this way)
- **Value objects** (`Money`, `TicketQuantity`, `EventCode`, `Email`) make invalid states *impossible to construct* — validation lives in the type, not scattered in `if` checks across services.
- **Private fields + behavior methods + getters-only** = encapsulation. `seatsAvailable` can only move through `bookSeats`/`releaseSeats`/`addSeats`, so the "never oversell / never exceed capacity" rule is enforced in exactly one place.
- **Injected Clock** makes time testable — that's why "past event" and "after start" rules are deterministic unit tests, not flaky real-time ones.
- **Frozen `totalPrice`** on Booking means a later price change can't rewrite history — the kata requires the price *at the time of booking*.
