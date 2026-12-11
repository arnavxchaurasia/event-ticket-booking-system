# PHASE 4 — Events (WO-040 → WO-045)

> **Read `docs/HANDOFF.md` first** — rule 3 (🚫 never rewrite git history) and rule 4 (🔌 Prisma 7 driver adapter; text ids). Conventions: `docs/API-CONTRACT.md`. Depends on Phase 3 (admin guard, `DomainExceptionFilter`).
>
> ESM (`.js` imports). Domain stays framework-free. **RED commit before GREEN, per piece, in order.** Co-author trailer on every commit.

## 📋 PROGRESS TRACKER
```
[ ] WO-040 Create event (admin)          — EventsService.createEvent + POST /events
[ ] WO-041 List upcoming (public)         — EventsService/repo.listUpcoming + GET /events
[ ] WO-042 Search (public) 🔴             — repo.search + pg_trgm indexes + GET /events/search
[ ] WO-043 Update event (admin)           — EventsService.updateEvent + PATCH /events/:id
[ ] WO-044 Delete event (admin)           — EventsService.deleteEvent + DELETE /events/:id
[ ] WO-045 Add seats (admin)              — EventsService.addSeats + POST /events/:id/seats
[ ] PHASE GATE: test:all green, typecheck + lint clean
```

## Authored specs (DO NOT MODIFY) — your RED, commit first
- `src/application/events/events.service.spec.ts` — business rules (create/update/delete/add-seats).
- `test/integration/event-search.int.spec.ts` — listUpcoming + search + cursor, real Postgres.

## 🔒 Locked decisions
- **Admin-only** mutations (create/update/delete/add-seats): `@Roles('admin')` + the global guards from WO-032. **Public** reads (list/search/get-by-id): mark `@Public()` (or no auth required).
- **Search** uses Postgres **pg_trgm** GIN indexes on `name` and `venue`; matching is case-insensitive substring (`contains`, mode `insensitive`). Trigram index is for *performance* (verify with EXPLAIN; no app fallback, no external search engine — see ADR-006).
- **Cursor pagination**: stable order `ORDER BY starts_at ASC, id ASC`; opaque cursor; response `{ data, nextCursor }`. `nextCursor` is null on the last page.
- Past `startsAt` on create/update → `EventStartsInPastError` (400). Deleting an event that has bookings → `EventHasBookingsError` (409).

## New domain errors (each `extends DomainError`)
`event-code-taken.error.ts` → `EventCodeTakenError`, `event-not-found.error.ts` → `EventNotFoundError`, `event-has-bookings.error.ts` → `EventHasBookingsError`, `event-starts-in-past.error.ts` → `EventStartsInPastError`.
Extend `DomainExceptionFilter` MAP: `EventCodeTakenError`→409 `EVENT_CODE_TAKEN`, `EventNotFoundError`→404 `EVENT_NOT_FOUND`, `EventHasBookingsError`→409 `EVENT_HAS_BOOKINGS`, `EventStartsInPastError`→400 `VALIDATION_ERROR`, `InsufficientSeatsError`→400 `VALIDATION_ERROR`.

## Extend the EventRepository port — `src/domain/ports/event-repository.ts`
```ts
import type { Event } from '../entities/event.js';
import type { EventCode } from '../value-objects/event-code.js';
import type { EventCategory } from '../value-objects/event-category.js';

export interface PageRequest { cursor?: string; limit: number; }
export interface EventPage { data: Event[]; nextCursor: string | null; }
export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: EventCategory;
  startsAfter?: Date;
  startsBefore?: Date;
  minPriceCents?: number;
  maxPriceCents?: number;
}

export interface EventRepository {
  create(event: Event): Promise<void>;
  update(event: Event): Promise<void>;
  delete(id: string): Promise<void>;
  findById(id: string): Promise<Event | null>;
  findByEventCode(code: EventCode): Promise<Event | null>;
  hasConfirmedBookings(eventId: string): Promise<boolean>;
  listUpcoming(req: PageRequest & { now: Date }): Promise<EventPage>;
  search(filters: EventSearchFilters, page: PageRequest): Promise<EventPage>;
}
```

## EventsService — `src/application/events/events.service.ts`
Make `events.service.spec.ts` green. Constructor order **must** match the spec: `(events, clock, ids)`.
```ts
import { Event } from '../../domain/entities/event.js';
import { EventCode } from '../../domain/value-objects/event-code.js';
import { Money } from '../../domain/value-objects/money.js';
import type { EventCategory } from '../../domain/value-objects/event-category.js';
import type { Clock } from '../../domain/ports/clock.js';
import type { IdGenerator } from '../../domain/ports/id-generator.js';
import type {
  EventRepository, EventSearchFilters, EventPage, PageRequest,
} from '../../domain/ports/event-repository.js';
import { EventCodeTakenError } from '../../domain/errors/event-code-taken.error.js';
import { EventNotFoundError } from '../../domain/errors/event-not-found.error.js';
import { EventHasBookingsError } from '../../domain/errors/event-has-bookings.error.js';
import { EventStartsInPastError } from '../../domain/errors/event-starts-in-past.error.js';

export interface CreateEventInput {
  eventCode: string; name: string; venue: string; category: EventCategory;
  startsAt: Date; priceCents: number; seatsTotal: number;
}
export interface UpdateEventInput {
  eventCode?: string; name?: string; venue?: string; category?: EventCategory;
  startsAt?: Date; priceCents?: number;
}

export class EventsService {
  constructor(
    private readonly events: EventRepository,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async createEvent(input: CreateEventInput): Promise<Event> {
    if (input.startsAt.getTime() <= this.clock.now().getTime()) {
      throw new EventStartsInPastError('Event must start in the future');
    }
    const code = EventCode.of(input.eventCode);
    if (await this.events.findByEventCode(code)) {
      throw new EventCodeTakenError('Event code already in use');
    }
    const now = this.clock.now();
    const event = Event.create({
      id: this.ids.generate(),
      eventCode: code,
      name: input.name,
      venue: input.venue,
      category: input.category,
      startsAt: input.startsAt,
      price: Money.fromCents(input.priceCents),
      seatsTotal: input.seatsTotal,
      createdAt: now,
      updatedAt: now,
    });
    await this.events.create(event);
    return event;
  }

  async updateEvent(id: string, changes: UpdateEventInput): Promise<Event> {
    const current = await this.events.findById(id);
    if (!current) throw new EventNotFoundError('Event not found');

    let code = current.eventCode;
    if (changes.eventCode !== undefined) {
      code = EventCode.of(changes.eventCode);
      const clash = await this.events.findByEventCode(code);
      if (clash && clash.id !== id) throw new EventCodeTakenError('Event code already in use');
    }
    if (changes.startsAt && changes.startsAt.getTime() <= this.clock.now().getTime()) {
      throw new EventStartsInPastError('Event must start in the future');
    }
    const updated = Event.rehydrate({
      id: current.id,
      eventCode: code,
      name: changes.name ?? current.name,
      venue: changes.venue ?? current.venue,
      category: changes.category ?? current.category,
      startsAt: changes.startsAt ?? current.startsAt,
      price: changes.priceCents !== undefined ? Money.fromCents(changes.priceCents) : current.price,
      seatsTotal: current.seatsTotal,
      seatsAvailable: current.seatsAvailable,
      createdAt: current.createdAt,
      updatedAt: this.clock.now(),
    });
    await this.events.update(updated);
    return updated;
  }

  async deleteEvent(id: string): Promise<void> {
    const current = await this.events.findById(id);
    if (!current) throw new EventNotFoundError('Event not found');
    if (await this.events.hasConfirmedBookings(id)) {
      throw new EventHasBookingsError('Event has bookings and cannot be deleted');
    }
    await this.events.delete(id);
  }

  async addSeats(id: string, count: number): Promise<Event> {
    const current = await this.events.findById(id);
    if (!current) throw new EventNotFoundError('Event not found');
    current.addSeats(count); // entity throws InsufficientSeatsError on bad count
    await this.events.update(current);
    return current;
  }

  listUpcoming(req: PageRequest): Promise<EventPage> {
    return this.events.listUpcoming({ ...req, now: this.clock.now() });
  }

  search(filters: EventSearchFilters, page: PageRequest): Promise<EventPage> {
    return this.events.search(filters, page);
  }
}
```

## Repository impl — `src/infrastructure/persistence/prisma-event.repository.ts`
Add `update`, `delete`, `hasConfirmedBookings`, `listUpcoming`, `search`. Use the Prisma query builder.

- **hasConfirmedBookings:** `(await prisma.booking.count({ where: { eventId, status: 'confirmed' } })) > 0`.
- **listUpcoming:** `where: { startsAt: { gte: now } }`, see pagination below.
- **search:** build `where` from filters:
  ```ts
  const where: Prisma.EventWhereInput = {};
  if (f.category) where.category = f.category;
  if (f.name) where.name = { contains: f.name, mode: 'insensitive' };
  if (f.venue) where.venue = { contains: f.venue, mode: 'insensitive' };
  if (f.startsAfter || f.startsBefore) where.startsAt = { gte: f.startsAfter, lte: f.startsBefore };
  if (f.minPriceCents != null || f.maxPriceCents != null)
    where.ticketPriceCents = { gte: f.minPriceCents, lte: f.maxPriceCents };
  ```
- **Keyset pagination helper** (shared by both):
  ```ts
  const rows = await prisma.event.findMany({
    where,
    orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    take: limit + 1,                                   // peek one extra
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > limit;
  const data = (hasMore ? rows.slice(0, limit) : rows).map(toEvent);
  const nextCursor = hasMore ? data[data.length - 1]!.id : null;
  return { data, nextCursor };
  ```
  The opaque cursor is the last row's `id`; `orderBy [startsAt, id]` keeps it stable. (Prisma's `cursor` needs a unique field — `id` — plus `skip: 1` to resume *after* it.)

## Migration — pg_trgm indexes (WO-042)
Create a new migration (do NOT edit the existing one): `npx prisma migrate dev --name add_event_search_indexes`, then edit its `migration.sql` to:
```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS events_name_trgm ON "events" USING gin ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS events_venue_trgm ON "events" USING gin ("venue" gin_trgm_ops);
```
(Prisma won't author trigram indexes itself; the SQL is yours.) The container applies it via `migrate deploy` in global setup — no reset needed. Confirm with `EXPLAIN` that an ILIKE search uses the GIN index; note it in the README.

## HTTP — `src/interface/http/events.controller.ts` + DTOs
Endpoints (see `docs/API-CONTRACT.md` for exact shapes). JSON is camelCase; prices are integer cents; dates ISO-8601 UTC.
| Method | Path | Auth | Body/Query | Success |
|---|---|---|---|---|
| POST | `/api/events` | admin | CreateEventDto | 201 event |
| GET | `/api/events` | public | `?cursor&limit` | 200 `{data,nextCursor}` |
| GET | `/api/events/search` | public | filters + `?cursor&limit` | 200 `{data,nextCursor}` |
| GET | `/api/events/:id` | public | — | 200 event / 404 |
| PATCH | `/api/events/:id` | admin | UpdateEventDto | 200 event |
| DELETE | `/api/events/:id` | admin | — | 204 |
| POST | `/api/events/:id/seats` | admin | `{ count }` | 200 event |

- DTOs with class-validator. `CreateEventDto`: `eventCode` (IsString), `name`, `venue` (IsString, non-empty), `category` (IsIn the 5 categories), `startsAt` (IsISO8601 → convert to Date), `priceCents` (IsInt, Min(0)), `seatsTotal` (IsInt, Min(1)). `UpdateEventDto`: all optional (`@IsOptional()`). Search query DTO: optional `name,venue,category,startsAfter,startsBefore,minPriceCents,maxPriceCents,cursor,limit` (coerce numbers/dates; default `limit` 20, cap e.g. 100).
- **Serialize** events to the contract shape (never leak internal field names): `{ id, eventCode, name, venue, category, startsAt (ISO), priceCents, seatsTotal, seatsAvailable, createdAt (ISO) }`. Add a small `toEventResponse(event)` mapper in the interface layer.
- Guard order: controller or routes carry `@Roles('admin')` for mutations; reads are `@Public()`.

## Integration (e2e) — write RED first
Besides the authored `event-search.int.spec.ts` (repo-level), add a thin controller e2e (`events-api.int.spec.ts`) booting `AppModule` (same pattern as Phase 3 e2e — set `process.env.DATABASE_URL = inject('databaseUrl')` and `JWT_SECRET` before `app.init()`). Cover: create as admin → 201; create as normal user → 403; create as anonymous → 401; GET list is public → 200; past `startsAt` → 400; duplicate code → 409; delete with a booking present → 409.

## ✅ PHASE GATE
- [ ] `npm run test` (incl. `events.service.spec.ts`) + `npm run test:int` (incl. `event-search.int.spec.ts`) green.
- [ ] `npm run typecheck` + `npm run lint` clean.
- [ ] Authored specs unchanged (diff them).
- [ ] No framework/Prisma import under `src/domain`.
- [ ] pg_trgm indexes exist and are used by ILIKE search (EXPLAIN).
- [ ] Mutations are admin-only (403 for a normal user); reads are public.
- [ ] Responses are the serialized contract shape — no raw DB field names, no internal data leaked.
- [ ] History append-only; existing migration untouched (new migration added).

Report: RED/GREEN commit hashes per piece, `test:all` summary, EXPLAIN output showing the trigram index in use, confirmation the authored specs are untouched.

## Do NOT
- Rewrite git history, edit the existing migration, or modify the authored specs.
- Put a framework/Prisma import in `src/domain`.
- Use `skip`/`offset` paging or load all rows then slice — use the keyset cursor.
- Trust `role` from the body — admin check is the guard on the verified token.
- Batch specs after implementations — RED commit first, per piece.
