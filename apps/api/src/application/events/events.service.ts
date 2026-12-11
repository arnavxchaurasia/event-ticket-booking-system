import { Inject, Injectable } from '@nestjs/common';
import { Event } from '../../domain/entities/event.js';
import { EventCode } from '../../domain/value-objects/event-code.js';
import { Money } from '../../domain/value-objects/money.js';
import type { EventCategory } from '../../domain/value-objects/event-category.js';
import type { Clock } from '../../domain/ports/clock.js';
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

export interface CreateEventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  priceCents: number;
  seatsTotal: number;
}

export interface UpdateEventInput {
  eventCode?: string;
  name?: string;
  venue?: string;
  category?: EventCategory;
  startsAt?: Date;
  priceCents?: number;
}

@Injectable()
export class EventsService {
  constructor(
    @Inject('EventRepository') private readonly events: EventRepository,
    @Inject('Clock') private readonly clock: Clock,
    @Inject('IdGenerator') private readonly ids: IdGenerator,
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
    if (await this.events.hasBookings(id)) {
      throw new EventHasBookingsError('Event has bookings and cannot be deleted');
    }
    // The repo's delete also catches the FK violation (TOCTOU backstop) and
    // throws EventHasBookingsError, so a booking that lands after this check
    // still surfaces a clean 409 rather than a 500.
    await this.events.delete(id);
  }

  async addSeats(id: string, count: number): Promise<Event> {
    const current = await this.events.findById(id);
    if (!current) throw new EventNotFoundError('Event not found');
    Event.assertValidSeatDelta(count);
    // Persist the delta atomically — never a read-modify-write of the whole row.
    const applied = await this.events.addSeats(id, count);
    if (!applied) throw new EventNotFoundError('Event not found'); // deleted concurrently
    const refreshed = await this.events.findById(id);
    if (!refreshed) throw new EventNotFoundError('Event not found');
    return refreshed;
  }

  async getById(id: string): Promise<Event> {
    const event = await this.events.findById(id);
    if (!event) throw new EventNotFoundError('Event not found');
    return event;
  }

  listUpcoming(req: PageRequest): Promise<EventPage> {
    return this.events.listUpcoming({ ...req, now: this.clock.now() });
  }

  search(filters: EventSearchFilters, page: PageRequest): Promise<EventPage> {
    return this.events.search(filters, page);
  }
}
