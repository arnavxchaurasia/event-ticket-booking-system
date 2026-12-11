import { describe, it, expect } from 'vitest';
import { Event } from './event.js';
import { Money } from '../value-objects/money.js';
import { EventCode } from '../value-objects/event-code.js';
import { TicketQuantity } from '../value-objects/ticket-quantity.js';
import { FixedClock } from '../ports/fixed-clock.js';
import { InsufficientSeatsError } from '../errors/insufficient-seats.error.js';
import { EventAlreadyStartedError } from '../errors/event-already-started.error.js';
import { SeatReleaseExceedsCapacityError } from '../errors/seat-release-exceeds-capacity.error.js';

/**
 * RED spec authored by the orchestrator (Claude). DO NOT MODIFY.
 *
 * Event owns its seat invariants. Seats change ONLY through bookSeats /
 * releaseSeats / addSeats. There is no public setter for seatsAvailable.
 * Time-based rules go through the injected Clock (never new Date()).
 *
 * Use Event.rehydrate(props) to build an event in a known state (as if loaded
 * from the DB). Use Event.create(props) for a brand-new event (seatsAvailable
 * starts equal to seatsTotal).
 */
const FUTURE = new Date('2030-01-01T12:00:00.000Z');
const PAST = new Date('2020-01-01T12:00:00.000Z');
const NOW = new Date('2026-06-01T00:00:00.000Z');
const clock = new FixedClock(NOW);

function makeEvent(overrides: Partial<Parameters<typeof Event.rehydrate>[0]> = {}) {
  return Event.rehydrate({
    id: 'evt-1',
    eventCode: EventCode.of('ROCK-2026'),
    name: 'Rock Night',
    venue: 'Arena Hall',
    category: 'concert',
    startsAt: FUTURE,
    price: Money.fromCents(4999),
    seatsTotal: 10,
    seatsAvailable: 10,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  });
}

describe('Event — booking seats', () => {
  it('decreases available seats by the booked quantity', () => {
    const event = makeEvent();
    event.bookSeats(TicketQuantity.of(3), clock);
    expect(event.seatsAvailable).toBe(7);
  });

  it('rejects booking more than available and leaves seats unchanged', () => {
    const event = makeEvent({ seatsAvailable: 7 });
    expect(() => event.bookSeats(TicketQuantity.of(8), clock)).toThrow(
      InsufficientSeatsError,
    );
    expect(event.seatsAvailable).toBe(7);
  });

  it('allows booking exactly the remaining seats and becomes sold out', () => {
    const event = makeEvent({ seatsAvailable: 4 });
    event.bookSeats(TicketQuantity.of(4), clock);
    expect(event.seatsAvailable).toBe(0);
    expect(event.isSoldOut).toBe(true);
  });

  it('rejects booking an event that has already started', () => {
    const event = makeEvent({ startsAt: PAST });
    expect(() => event.bookSeats(TicketQuantity.of(1), clock)).toThrow(
      EventAlreadyStartedError,
    );
    expect(event.seatsAvailable).toBe(10);
  });
});

describe('Event — releasing seats (on cancellation)', () => {
  it('returns seats to availability', () => {
    const event = makeEvent({ seatsAvailable: 6 });
    event.releaseSeats(TicketQuantity.of(3));
    expect(event.seatsAvailable).toBe(9);
  });

  it('never lets availability exceed the total capacity', () => {
    const event = makeEvent({ seatsTotal: 10, seatsAvailable: 9 });
    expect(() => event.releaseSeats(TicketQuantity.of(2))).toThrow(
      SeatReleaseExceedsCapacityError,
    );
    expect(event.seatsAvailable).toBe(9);
  });
});

describe('Event — admin adds seats', () => {
  it('increases both total and available capacity', () => {
    const event = makeEvent({ seatsTotal: 10, seatsAvailable: 4 });
    event.addSeats(50);
    expect(event.seatsTotal).toBe(60);
    expect(event.seatsAvailable).toBe(54);
  });

  it('rejects non-positive additions', () => {
    const event = makeEvent();
    expect(() => event.addSeats(0)).toThrow();
    expect(() => event.addSeats(-5)).toThrow();
  });
});

describe('Event — construction', () => {
  it('create() starts with availability equal to total', () => {
    const event = Event.create({
      id: 'evt-2',
      eventCode: EventCode.of('JAZZ-2026'),
      name: 'Jazz Evening',
      venue: 'Blue Room',
      category: 'concert',
      startsAt: FUTURE,
      price: Money.fromCents(3000),
      seatsTotal: 200,
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(event.seatsTotal).toBe(200);
    expect(event.seatsAvailable).toBe(200);
  });
});
