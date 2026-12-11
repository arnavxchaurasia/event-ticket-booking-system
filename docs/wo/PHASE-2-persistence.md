# PHASE 2 — Persistence (WO-020 Prisma schema, WO-021 Repositories)

> **Builder: read `docs/HANDOFF.md` first, especially the 🚨 commit rule.** This phase connects the pure domain layer to PostgreSQL.
>
> **Prisma version:** this project uses **Prisma 7 (classic `schema.prisma` + `@prisma/client`)**. **IGNORE the `prisma-8` skill** — it is for a different, contract-based Prisma and does NOT apply here. Use classic `prisma migrate` + `@prisma/client`.
>
> **Dependency Rule still holds:** repository *interfaces* live in `src/domain/ports` (pure, no Prisma). Prisma *implementations* live in `src/infrastructure/persistence` and may import `@prisma/client`. The domain never imports Prisma.
>
> **ESM:** relative imports end in `.js`.

## 📋 PROGRESS TRACKER (tick as you go)
```
[x] WO-020 Prisma schema + migration + CHECK constraints + indexes
[x] WO-021 Repository ports + Prisma implementations + mappers (integration green)
[x] PHASE GATE: npm run test:all green (unit + integration), typecheck + lint clean
```

---

## WO-020 — Prisma schema + migration

### Step 1 (RED-ish): write the schema, then generate the migration
There is no unit test here — the "test" is that the migration applies and the constraints exist (proven by WO-021's integration tests). Still commit schema separately from the repository code.

Replace `apps/api/prisma/schema.prisma` with:
```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
}

enum UserRole {
  user
  admin
}

enum EventCategory {
  concert
  conference
  sports
  theatre
  other
}

enum BookingStatus {
  confirmed
  cancelled
}

model User {
  id           String    @id @default(uuid()) @db.Uuid
  email        String    @unique
  passwordHash String    @map("password_hash")
  role         UserRole  @default(user)
  createdAt    DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)
  bookings     Booking[]

  @@map("users")
}

model Event {
  id               String        @id @default(uuid()) @db.Uuid
  eventCode        String        @unique @map("event_code")
  name             String
  venue            String
  category         EventCategory
  startsAt         DateTime      @map("starts_at") @db.Timestamptz(3)
  ticketPriceCents Int           @map("ticket_price_cents")
  seatsAvailable   Int           @map("seats_available")
  seatsTotal       Int           @map("seats_total")
  createdAt        DateTime      @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt        DateTime      @updatedAt @map("updated_at") @db.Timestamptz(3)
  bookings         Booking[]

  @@index([category])
  @@index([startsAt])
  @@index([ticketPriceCents])
  @@index([category, startsAt])
  @@map("events")
}

model Booking {
  id              String        @id @default(uuid()) @db.Uuid
  userId          String        @map("user_id") @db.Uuid
  eventId         String        @map("event_id") @db.Uuid
  tickets         Int
  totalPriceCents Int           @map("total_price_cents")
  status          BookingStatus @default(confirmed)
  createdAt       DateTime      @default(now()) @map("created_at") @db.Timestamptz(3)
  cancelledAt     DateTime?     @map("cancelled_at") @db.Timestamptz(3)

  user  User  @relation(fields: [userId], references: [id], onDelete: Restrict)
  event Event @relation(fields: [eventId], references: [id], onDelete: Restrict)

  @@index([userId])
  @@index([eventId])
  @@map("bookings")
}
```
> Notes: money is `Int` cents. Times are `Timestamptz`. `onDelete: Restrict` is the DB backstop for "can't delete an event/user that still has bookings" (the app returns 409 — WO-044). Snake_case DB columns via `@map`.

### Step 2: generate the migration (needs Postgres up)
```
cd apps/api
docker compose up -d
npx prisma migrate dev --name init_schema
npx prisma generate
```

### Step 3: add CHECK constraints (Prisma can't express these declaratively)
Open the generated SQL file under `apps/api/prisma/migrations/<timestamp>_init_schema/migration.sql` and append:
```sql
ALTER TABLE "events" ADD CONSTRAINT "events_seats_available_non_negative" CHECK ("seats_available" >= 0);
ALTER TABLE "events" ADD CONSTRAINT "events_seats_within_total" CHECK ("seats_available" <= "seats_total");
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tickets_positive" CHECK ("tickets" >= 1);
```
Re-apply so the constraints land:
```
npx prisma migrate reset --force   # dev DB only; re-runs all migrations incl. the edited SQL
```
> These constraints are defense-in-depth: even if app logic had a bug, the DB refuses to oversell. The concurrency test (Phase 5) relies on correct app logic; these are the backstop.

### Commit
```
feat(db): Prisma schema + initial migration with CHECK constraints and indexes

Users, events, bookings with enums, snake_case columns, FK Restrict,
integer-cents money, and CHECK constraints (seats_available >= 0,
<= seats_total; tickets >= 1).

Co-authored-by: <tool> <AI@users.noreply.github.com>
```
Tick WO-020.

---

## WO-021 — Repository ports + Prisma implementations + mappers (🔴 reviewed)

**Spec already written (DO NOT MODIFY):** `test/integration/event-repository.int.spec.ts`
Your job: make it green, then mirror it for bookings.

### Step 1 — apply migrations to the test container
The integration lane starts a fresh Postgres per run but has no schema yet. Update `test/setup/postgres.global.ts` so it applies migrations after the container starts. Replace the `setup` function body with:
```ts
import { execSync } from 'node:child_process';
// ... inside setup(), after getting uri:
process.env.DATABASE_URL = uri;
execSync('npx prisma migrate deploy', {
  env: { ...process.env, DATABASE_URL: uri },
  stdio: 'inherit',
});
provide('databaseUrl', uri);
```
(Keep the container start/stop and the `provide` call. Only ADD the `migrate deploy`.)

### Step 2 — commit the Event repo spec as RED
Run `npm run test:int` → the event-repository spec FAILS (no repo/port yet). **Commit it now:**
```
test(db): PrismaEventRepository round-trip spec (RED)
Co-authored-by: Claude <AI@users.noreply.github.com>
```

### Step 3 — implement the port + Prisma repo + mapper (GREEN)

`src/domain/ports/event-repository.ts` (pure — no Prisma):
```ts
import type { Event } from '../entities/event.js';
import type { EventCode } from '../value-objects/event-code.js';

export interface EventRepository {
  create(event: Event): Promise<void>;
  findById(id: string): Promise<Event | null>;
  findByEventCode(code: EventCode): Promise<Event | null>;
}
```

`src/infrastructure/persistence/event.mapper.ts` — converts a Prisma row to a domain `Event` using `Event.rehydrate` and the value objects. Example shape:
```ts
import { Event } from '../../domain/entities/event.js';
import { Money } from '../../domain/value-objects/money.js';
import { EventCode } from '../../domain/value-objects/event-code.js';
import type { EventCategory } from '../../domain/value-objects/event-category.js';

// `row` is the Prisma Event record type.
export function toDomainEvent(row: {
  id: string; eventCode: string; name: string; venue: string;
  category: string; startsAt: Date; ticketPriceCents: number;
  seatsAvailable: number; seatsTotal: number; createdAt: Date; updatedAt: Date;
}): Event {
  return Event.rehydrate({
    id: row.id,
    eventCode: EventCode.of(row.eventCode),
    name: row.name,
    venue: row.venue,
    category: row.category as EventCategory,
    startsAt: row.startsAt,
    price: Money.fromCents(row.ticketPriceCents),
    seatsTotal: row.seatsTotal,
    seatsAvailable: row.seatsAvailable,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}
```

`src/infrastructure/persistence/prisma-event.repository.ts`:
```ts
import type { PrismaClient } from '@prisma/client';
import type { EventRepository } from '../../domain/ports/event-repository.js';
import type { Event } from '../../domain/entities/event.js';
import type { EventCode } from '../../domain/value-objects/event-code.js';
import { toDomainEvent } from './event.mapper.js';

export class PrismaEventRepository implements EventRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(event: Event): Promise<void> {
    await this.prisma.event.create({
      data: {
        id: event.id,
        eventCode: event.eventCode.value,
        name: event.name,
        venue: event.venue,
        category: event.category,
        startsAt: event.startsAt,
        ticketPriceCents: event.price.toCents(),
        seatsAvailable: event.seatsAvailable,
        seatsTotal: event.seatsTotal,
        createdAt: event.createdAt,
        updatedAt: event.updatedAt,
      },
    });
  }

  async findById(id: string): Promise<Event | null> {
    const row = await this.prisma.event.findUnique({ where: { id } });
    return row ? toDomainEvent(row) : null;
  }

  async findByEventCode(code: EventCode): Promise<Event | null> {
    const row = await this.prisma.event.findUnique({
      where: { eventCode: code.value },
    });
    return row ? toDomainEvent(row) : null;
  }
}
```
Run `npm run test:int` → event-repository spec GREEN. Commit:
```
feat(db): PrismaEventRepository + Event mapper (GREEN)
Co-authored-by: <tool> ...
```

### Step 4 — Booking repository (mirror the pattern)
Write `test/integration/booking-repository.int.spec.ts` FIRST (RED commit), covering:
- `create(booking)` then `findById` round-trips all fields (userId, eventId, tickets, totalPriceCents, status, createdAt, cancelledAt=null). Seed a user + event row first (FK).
- `findByUser(userId)` returns only that user's bookings.
- A loaded Booking is a real entity: calling `.cancel(clock, futureDate)` flips status to `cancelled`.
Then implement:
- `src/domain/ports/booking-repository.ts` → `BookingRepository` with `create(b)`, `findById(id)`, `findByUser(userId)`.
- `src/infrastructure/persistence/booking.mapper.ts` (row → `Booking.rehydrate`, mapping `totalPriceCents` → `Money.fromCents`, `tickets` → `TicketQuantity.of`).
- `src/infrastructure/persistence/prisma-booking.repository.ts`.
Commit RED then GREEN.
> Atomic booking/cancellation SQL is NOT in this WO — it comes in Phase 5. Here we only need basic create/find.

---

## ✅ PHASE GATE
- [ ] `npm run test` (unit) green; `npm run test:int` (integration) green.
- [ ] `npm run typecheck` + `npm run lint` clean.
- [ ] `event-repository.int.spec.ts` unchanged (diff it).
- [ ] No `@prisma`/`@nestjs` import anywhere under `src/domain`.
- [ ] CHECK constraints exist (the migration SQL contains them).
- [ ] History shows RED before GREEN for each repo (per the 🚨 HANDOFF rule).

Report: commit hashes (RED/GREEN per piece), `npm run test:int` output, and confirm the orchestrator's spec is untouched.

## Do NOT
- Use the `prisma-8` skill (wrong Prisma).
- Put any Prisma import in `src/domain`.
- Modify `event-repository.int.spec.ts`.
- Implement atomic concurrency SQL yet (Phase 5).
- Batch specs after implementations (commit RED first, per piece).
