import { describe, it, expect, beforeEach } from 'vitest';
import { BookingsService } from './bookings.service.js';
import { Event } from '../../domain/entities/event.js';
import { Booking } from '../../domain/entities/booking.js';
import { Money } from '../../domain/value-objects/money.js';
import { EventCode } from '../../domain/value-objects/event-code.js';
import { FixedClock } from '../../domain/ports/fixed-clock.js';
import type { IdGenerator } from '../../domain/ports/id-generator.js';
import type { BookingRepository } from '../../domain/ports/booking-repository.js';
import type { EventRepository } from '../../domain/ports/event-repository.js';
import { InsufficientSeatsError } from '../../domain/errors/insufficient-seats.error.js';
import { EventAlreadyStartedError } from '../../domain/errors/event-already-started.error.js';
import { EventNotFoundError } from '../../domain/errors/event-not-found.error.js';
import { BookingNotFoundError } from '../../domain/errors/booking-not-found.error.js';
import { NotBookingOwnerError } from '../../domain/errors/not-booking-owner.error.js';
import { BookingAlreadyCancelledError } from '../../domain/errors/booking-already-cancelled.error.js';

/**
 * RED spec authored by the orchestrator (Claude). DO NOT MODIFY.
 * Orchestration rules for booking + cancel. The ATOMIC seat decrement itself
 * is proven against a real DB in booking-concurrency.int.spec.ts; here the fake
 * repo simulates it so we can test the service's guards and error propagation.
 */
const NOW = new Date('2026-06-01T00:00:00.000Z');
const FUTURE = new Date('2027-01-01T00:00:00.000Z');
const PAST = new Date('2026-01-01T00:00:00.000Z');

function makeEvent(id: string, startsAt: Date, seats: number): Event {
  return Event.create({
    id,
    eventCode: EventCode.of(`EVT-${id}`),
    name: 'Show',
    venue: 'Arena',
    category: 'concert',
    startsAt,
    price: Money.fromCents(2500),
    seatsTotal: seats,
    createdAt: NOW,
    updatedAt: NOW,
  });
}

/** In-memory stand-in for the atomic DB operations. */
class FakeBookingRepository implements BookingRepository {
  readonly store = new Map<string, Booking>();
  constructor(private readonly events: FakeEventRepository) {}

  async createWithSeatDecrement(booking: Booking): Promise<void> {
    const event = this.events.raw.get(booking.eventId);
    if (!event || event.seatsAvailable < booking.tickets.value) {
      throw new InsufficientSeatsError('Not enough seats');
    }
    event.bookSeats(booking.tickets, new FixedClock(NOW)); // decrement the fake
    this.store.set(booking.id, booking);
  }
  async cancelConfirmed(booking: Booking): Promise<void> {
    // The service has already run the domain guards; here we mirror the DB's
    // authoritative flip + seat return. (The concurrent double-cancel race is
    // proven in booking-concurrency.int.spec.ts, not here.)
    const event = this.events.raw.get(booking.eventId);
    event?.releaseSeats(booking.tickets);
    this.store.set(booking.id, booking);
  }
  async findById(id: string): Promise<Booking | null> {
    return this.store.get(id) ?? null;
  }
  async findByUser(userId: string): Promise<Booking[]> {
    return [...this.store.values()].filter((b) => b.userId === userId);
  }
}

class FakeEventRepository {
  readonly raw = new Map<string, Event>();
  async findById(id: string): Promise<Event | null> {
    return this.raw.get(id) ?? null;
  }
}

class SeqId implements IdGenerator {
  private n = 0;
  generate(): string {
    this.n += 1;
    return `bkg-${this.n}`;
  }
}

let eventsRepo: FakeEventRepository;
let bookingRepo: FakeBookingRepository;
let service: BookingsService;

beforeEach(() => {
  eventsRepo = new FakeEventRepository();
  bookingRepo = new FakeBookingRepository(eventsRepo);
  service = new BookingsService(
    bookingRepo,
    eventsRepo as unknown as EventRepository,
    new FixedClock(NOW),
    new SeqId(),
  );
});

describe('BookingsService.book', () => {
  beforeEach(() => {
    eventsRepo.raw.set('e1', makeEvent('e1', FUTURE, 10));
  });

  it('creates a confirmed booking with price frozen at unitPrice × tickets', async () => {
    const booking = await service.book('u1', 'e1', 3);
    expect(booking.status).toBe('confirmed');
    expect(booking.userId).toBe('u1');
    expect(booking.tickets.value).toBe(3);
    expect(booking.totalPrice.toCents()).toBe(7500); // 2500 × 3
    expect((await eventsRepo.findById('e1'))!.seatsAvailable).toBe(7);
  });

  it('rejects when not enough seats remain (leaving seats unchanged in the fake)', async () => {
    eventsRepo.raw.set('e2', makeEvent('e2', FUTURE, 2));
    await expect(service.book('u1', 'e2', 5)).rejects.toBeInstanceOf(InsufficientSeatsError);
  });

  it('rejects booking an event that has already started', async () => {
    eventsRepo.raw.set('past', makeEvent('past', PAST, 10));
    await expect(service.book('u1', 'past', 1)).rejects.toBeInstanceOf(EventAlreadyStartedError);
  });

  it('rejects an invalid ticket quantity (0 / negative / non-integer)', async () => {
    await expect(service.book('u1', 'e1', 0)).rejects.toBeTruthy();
    await expect(service.book('u1', 'e1', -1)).rejects.toBeTruthy();
    await expect(service.book('u1', 'e1', 1.5)).rejects.toBeTruthy();
  });

  it('throws EventNotFoundError for a missing event', async () => {
    await expect(service.book('u1', 'nope', 1)).rejects.toBeInstanceOf(EventNotFoundError);
  });
});

describe('BookingsService.cancel', () => {
  beforeEach(async () => {
    eventsRepo.raw.set('e1', makeEvent('e1', FUTURE, 10));
    await service.book('u1', 'e1', 2); // creates bkg-1, seats 8
  });

  it('lets the owner cancel a confirmed booking before start and returns seats', async () => {
    const cancelled = await service.cancel('bkg-1', 'u1');
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.cancelledAt).not.toBeNull();
    expect((await eventsRepo.findById('e1'))!.seatsAvailable).toBe(10); // 2 returned
  });

  it('refuses a non-owner (403) and does not change seats', async () => {
    await expect(service.cancel('bkg-1', 'intruder')).rejects.toBeInstanceOf(NotBookingOwnerError);
    expect((await eventsRepo.findById('e1'))!.seatsAvailable).toBe(8);
  });

  it('refuses a double cancel', async () => {
    await service.cancel('bkg-1', 'u1');
    await expect(service.cancel('bkg-1', 'u1')).rejects.toBeInstanceOf(BookingAlreadyCancelledError);
  });

  it('throws BookingNotFoundError for a missing booking', async () => {
    await expect(service.cancel('ghost', 'u1')).rejects.toBeInstanceOf(BookingNotFoundError);
  });
});

describe('BookingsService.myBookings', () => {
  it('returns only the caller’s bookings', async () => {
    eventsRepo.raw.set('e1', makeEvent('e1', FUTURE, 10));
    await service.book('u1', 'e1', 1);
    await service.book('u2', 'e1', 1);
    const mine = await service.myBookings('u1');
    expect(mine).toHaveLength(1);
    expect(mine[0]!.userId).toBe('u1');
  });
});
