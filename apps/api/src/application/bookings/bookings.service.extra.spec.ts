import { describe, it, expect, beforeEach } from 'vitest';
import { BookingsService } from './bookings.service.js';
import { Booking } from '../../domain/entities/booking.js';
import { Money } from '../../domain/value-objects/money.js';
import { TicketQuantity } from '../../domain/value-objects/ticket-quantity.js';
import { FixedClock } from '../../domain/ports/fixed-clock.js';
import type { IdGenerator } from '../../domain/ports/id-generator.js';
import type { BookingRepository } from '../../domain/ports/booking-repository.js';
import type { EventRepository } from '../../domain/ports/event-repository.js';
import { EventNotFoundError } from '../../domain/errors/event-not-found.error.js';

const NOW = new Date('2026-06-01T00:00:00.000Z');

describe('BookingsService (extra mutation-killing specs)', () => {
  let store: Map<string, Booking>;
  let service: BookingsService;

  beforeEach(() => {
    store = new Map();
    const bookingRepo: BookingRepository = {
      async createWithSeatDecrement() {},
      async cancelConfirmed() {},
      async findById(id) {
        return store.get(id) ?? null;
      },
      async findByUser() {
        return [];
      },
    };
    const eventRepo = {
      async findById() {
        return null;
      },
    } as unknown as EventRepository;
    const ids: IdGenerator = { generate: () => 'bkg-1' };
    service = new BookingsService(bookingRepo, eventRepo, new FixedClock(NOW), ids);
  });

  it('throws EventNotFoundError on cancel when the booking event no longer exists', async () => {
    const booking = Booking.create({
      id: 'bkg-1',
      userId: 'u1',
      eventId: 'missing-evt',
      tickets: TicketQuantity.of(1),
      unitPrice: Money.fromCents(1000),
      createdAt: NOW,
    });
    store.set(booking.id, booking);

    await expect(service.cancel('bkg-1', 'u1')).rejects.toBeInstanceOf(
      EventNotFoundError,
    );
  });
});
