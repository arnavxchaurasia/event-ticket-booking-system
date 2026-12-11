import { describe, it, expect, beforeEach } from 'vitest';
import { EventsService } from './events.service.js';
import { Event } from '../../domain/entities/event.js';
import { EventCode } from '../../domain/value-objects/event-code.js';
import { FixedClock } from '../../domain/ports/fixed-clock.js';
import type { IdGenerator } from '../../domain/ports/id-generator.js';
import type {
  EventRepository,
  EventSearchFilters,
  EventPage,
  PageRequest,
} from '../../domain/ports/event-repository.js';
import { EventCodeTakenError } from '../../domain/errors/event-code-taken.error.js';
import { EventNotFoundError } from '../../domain/errors/event-not-found.error.js';
import { EventHasBookingsError } from '../../domain/errors/event-has-bookings.error.js';
import { EventStartsInPastError } from '../../domain/errors/event-starts-in-past.error.js';
import { InsufficientSeatsError } from '../../domain/errors/insufficient-seats.error.js';

/**
 * RED spec authored by the orchestrator (Claude). DO NOT MODIFY.
 * The business rules for events (create / update / delete / add-seats).
 * Listing and search are DB-shaped and covered by the integration spec
 * (event-search.int.spec.ts), so the fake stubs them.
 */
class FakeEventRepository implements EventRepository {
  readonly events = new Map<string, Event>();
  readonly bookingCounts = new Map<string, number>();

  async create(event: Event): Promise<void> {
    this.events.set(event.id, event);
  }
  async update(event: Event): Promise<void> {
    this.events.set(event.id, event);
  }
  async addSeats(id: string, count: number): Promise<boolean> {
    const e = this.events.get(id);
    if (!e) return false;
    e.addSeats(count);
    return true;
  }
  async delete(id: string): Promise<void> {
    this.events.delete(id);
  }
  async findById(id: string): Promise<Event | null> {
    return this.events.get(id) ?? null;
  }
  async findByEventCode(code: EventCode): Promise<Event | null> {
    for (const e of this.events.values()) {
      if (e.eventCode.equals(code)) return e;
    }
    return null;
  }
  async hasBookings(eventId: string): Promise<boolean> {
    return (this.bookingCounts.get(eventId) ?? 0) > 0;
  }
  // DB-shaped — exercised in the integration spec, not here.
  async listUpcoming(_req: PageRequest & { now: Date }): Promise<EventPage> {
    return { data: [], nextCursor: null };
  }
  async search(_f: EventSearchFilters, _p: PageRequest): Promise<EventPage> {
    return { data: [], nextCursor: null };
  }
}

const NOW = new Date('2026-06-01T00:00:00.000Z');
const FUTURE = new Date('2026-07-01T00:00:00.000Z');
const PAST = new Date('2026-05-01T00:00:00.000Z');

class SeqIdGenerator implements IdGenerator {
  private n = 0;
  generate(): string {
    this.n += 1;
    return `evt-${this.n}`;
  }
}

const validInput = () => ({
  eventCode: 'ROCK-2026',
  name: 'Rock Night',
  venue: 'Arena',
  category: 'concert' as const,
  startsAt: FUTURE,
  priceCents: 5000,
  seatsTotal: 100,
});

let repo: FakeEventRepository;
let service: EventsService;

beforeEach(() => {
  repo = new FakeEventRepository();
  service = new EventsService(repo, new FixedClock(NOW), new SeqIdGenerator());
});

describe('EventsService.createEvent', () => {
  it('creates an event with availability equal to total and persists it', async () => {
    const event = await service.createEvent(validInput());
    expect(event.seatsTotal).toBe(100);
    expect(event.seatsAvailable).toBe(100);
    expect(event.price.toCents()).toBe(5000);
    expect(repo.events.get(event.id)).toBe(event);
  });

  it('rejects a duplicate event code and persists nothing', async () => {
    await service.createEvent(validInput());
    await expect(service.createEvent(validInput())).rejects.toBeInstanceOf(
      EventCodeTakenError,
    );
    expect(repo.events.size).toBe(1);
  });

  it('rejects an event whose start time is in the past', async () => {
    await expect(
      service.createEvent({ ...validInput(), startsAt: PAST }),
    ).rejects.toBeInstanceOf(EventStartsInPastError);
    expect(repo.events.size).toBe(0);
  });
});

describe('EventsService.updateEvent', () => {
  let id: string;
  beforeEach(async () => {
    id = (await service.createEvent(validInput())).id;
  });

  it('updates mutable fields and keeps seats untouched', async () => {
    const updated = await service.updateEvent(id, { name: 'Rock Night II', priceCents: 7500 });
    expect(updated.name).toBe('Rock Night II');
    expect(updated.price.toCents()).toBe(7500);
    expect(updated.seatsTotal).toBe(100);
    expect(updated.seatsAvailable).toBe(100);
  });

  it('allows keeping the same event code', async () => {
    const updated = await service.updateEvent(id, { eventCode: 'ROCK-2026', venue: 'Stadium' });
    expect(updated.venue).toBe('Stadium');
  });

  it('rejects changing the code to one already used by another event', async () => {
    await service.createEvent({ ...validInput(), eventCode: 'JAZZ-2026' });
    await expect(service.updateEvent(id, { eventCode: 'JAZZ-2026' })).rejects.toBeInstanceOf(
      EventCodeTakenError,
    );
  });

  it('throws EventNotFoundError for a missing event', async () => {
    await expect(service.updateEvent('nope', { name: 'x' })).rejects.toBeInstanceOf(
      EventNotFoundError,
    );
  });
});

describe('EventsService.deleteEvent', () => {
  let id: string;
  beforeEach(async () => {
    id = (await service.createEvent(validInput())).id;
  });

  it('deletes an event that has no bookings', async () => {
    await service.deleteEvent(id);
    expect(repo.events.has(id)).toBe(false);
  });

  it('refuses to delete an event that has bookings', async () => {
    repo.bookingCounts.set(id, 3);
    await expect(service.deleteEvent(id)).rejects.toBeInstanceOf(EventHasBookingsError);
    expect(repo.events.has(id)).toBe(true);
  });

  it('throws EventNotFoundError for a missing event', async () => {
    await expect(service.deleteEvent('nope')).rejects.toBeInstanceOf(EventNotFoundError);
  });
});

describe('EventsService.addSeats', () => {
  let id: string;
  beforeEach(async () => {
    id = (await service.createEvent(validInput())).id;
  });

  it('increases both total and available capacity', async () => {
    const updated = await service.addSeats(id, 50);
    expect(updated.seatsTotal).toBe(150);
    expect(updated.seatsAvailable).toBe(150);
  });

  it('rejects a non-positive seat count', async () => {
    await expect(service.addSeats(id, 0)).rejects.toBeInstanceOf(InsufficientSeatsError);
  });

  it('throws EventNotFoundError for a missing event', async () => {
    await expect(service.addSeats('nope', 10)).rejects.toBeInstanceOf(EventNotFoundError);
  });
});
