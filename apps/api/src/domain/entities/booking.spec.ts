import { describe, it, expect } from 'vitest';
import { Booking } from './booking.js';
import { Money } from '../value-objects/money.js';
import { TicketQuantity } from '../value-objects/ticket-quantity.js';
import { FixedClock } from '../ports/fixed-clock.js';
import { BookingAlreadyCancelledError } from '../errors/booking-already-cancelled.error.js';
import { CannotCancelAfterStartError } from '../errors/cannot-cancel-after-start.error.js';

/**
 * RED spec authored by the orchestrator (Claude). DO NOT MODIFY.
 *
 * A Booking owns its lifecycle. Total price is FROZEN at creation
 * (unitPrice * tickets) and never recomputed later — so changing the event's
 * price afterwards must not alter an existing booking. A booking can be
 * cancelled only once, and only before the event starts.
 */
const NOW = new Date('2026-06-01T00:00:00.000Z');
const EVENT_START_FUTURE = new Date('2026-07-01T00:00:00.000Z');
const EVENT_START_PAST = new Date('2026-05-01T00:00:00.000Z');
const clock = new FixedClock(NOW);

function makeBooking() {
  return Booking.create({
    id: 'bkg-1',
    userId: 'user-1',
    eventId: 'evt-1',
    tickets: TicketQuantity.of(2),
    unitPrice: Money.fromCents(4999),
    createdAt: NOW,
  });
}

describe('Booking — creation', () => {
  it('freezes total price as unitPrice * tickets', () => {
    const booking = makeBooking();
    expect(booking.totalPrice.toCents()).toBe(9998);
  });

  it('starts confirmed with no cancellation timestamp', () => {
    const booking = makeBooking();
    expect(booking.status).toBe('confirmed');
    expect(booking.cancelledAt).toBeNull();
  });

  it('total price is stored, independent of any later unit-price Money', () => {
    const booking = makeBooking();
    const frozen = booking.totalPrice.toCents();
    // Constructing a different Money must not affect the stored total.
    Money.fromCents(1);
    expect(booking.totalPrice.toCents()).toBe(frozen);
  });
});

describe('Booking — cancellation', () => {
  it('cancels a confirmed booking before the event starts', () => {
    const booking = makeBooking();
    booking.cancel(clock, EVENT_START_FUTURE);
    expect(booking.status).toBe('cancelled');
    expect(booking.cancelledAt?.toISOString()).toBe(NOW.toISOString());
  });

  it('rejects cancelling twice', () => {
    const booking = makeBooking();
    booking.cancel(clock, EVENT_START_FUTURE);
    expect(() => booking.cancel(clock, EVENT_START_FUTURE)).toThrow(
      BookingAlreadyCancelledError,
    );
  });

  it('rejects cancelling after the event has started', () => {
    const booking = makeBooking();
    expect(() => booking.cancel(clock, EVENT_START_PAST)).toThrow(
      CannotCancelAfterStartError,
    );
    expect(booking.status).toBe('confirmed');
  });
});
