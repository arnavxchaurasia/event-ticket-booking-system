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
import { EventNotFoundError } from '../../domain/errors/event-not-found.error.js';
import { EventStartsInPastError } from '../../domain/errors/event-starts-in-past.error.js';

class StubEventRepository implements EventRepository {
  readonly events = new Map<string, Event>();
  lastUpcomingReq: (PageRequest & { now: Date }) | null = null;
  lastSearch: { filters: EventSearchFilters; page: PageRequest } | null = null;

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
  async hasBookings(): Promise<boolean> {
    return false;
  }
  async listUpcoming(req: PageRequest & { now: Date }): Promise<EventPage> {
    this.lastUpcomingReq = req;
    return { data: [...this.events.values()], nextCursor: null };
  }
  async search(filters: EventSearchFilters, page: PageRequest): Promise<EventPage> {
    this.lastSearch = { filters, page };
    return { data: [...this.events.values()], nextCursor: null };
  }
}

const NOW = new Date('2026-06-01T00:00:00.000Z');
const FUTURE = new Date('2026-07-01T00:00:00.000Z');

class SeqId implements IdGenerator {
  private n = 0;
  generate(): string {
    this.n += 1;
    return `evt-${this.n}`;
  }
}

describe('EventsService (extra mutation-killing specs)', () => {
  let repo: StubEventRepository;
  let service: EventsService;

  beforeEach(() => {
    repo = new StubEventRepository();
    service = new EventsService(repo, new FixedClock(NOW), new SeqId());
  });

  it('rejects updateEvent when startsAt is in the past or equal to now', async () => {
    const created = await service.createEvent({
      eventCode: 'ROCK-1',
      name: 'Rock',
      venue: 'Hall',
      category: 'concert',
      startsAt: FUTURE,
      priceCents: 1000,
      seatsTotal: 50,
    });

    await expect(
      service.updateEvent(created.id, { startsAt: NOW }),
    ).rejects.toBeInstanceOf(EventStartsInPastError);
  });

  it('preserves createdAt and updates timestamps on updateEvent', async () => {
    const created = await service.createEvent({
      eventCode: 'ROCK-1',
      name: 'Rock',
      venue: 'Hall',
      category: 'concert',
      startsAt: FUTURE,
      priceCents: 1000,
      seatsTotal: 50,
    });
    const updated = await service.updateEvent(created.id, { name: 'Rock II' });
    expect(updated.createdAt).toEqual(NOW);
    expect(updated.updatedAt).toEqual(NOW);
  });

  it('getById returns event or throws EventNotFoundError', async () => {
    const created = await service.createEvent({
      eventCode: 'ROCK-1',
      name: 'Rock',
      venue: 'Hall',
      category: 'concert',
      startsAt: FUTURE,
      priceCents: 1000,
      seatsTotal: 50,
    });

    expect((await service.getById(created.id)).id).toBe(created.id);
    await expect(service.getById('missing')).rejects.toBeInstanceOf(EventNotFoundError);
  });

  it('delegates listUpcoming with clock.now() and search with filters', async () => {
    await service.listUpcoming({ limit: 10, cursor: 'c1' });
    expect(repo.lastUpcomingReq).toEqual({ limit: 10, cursor: 'c1', now: NOW });

    await service.search({ name: 'rock' }, { limit: 5 });
    expect(repo.lastSearch).toEqual({ filters: { name: 'rock' }, page: { limit: 5 } });
  });
});
