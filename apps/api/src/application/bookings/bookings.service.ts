import { Inject, Injectable } from '@nestjs/common';
import { Booking } from '../../domain/entities/booking.js';
import { TicketQuantity } from '../../domain/value-objects/ticket-quantity.js';
import type { Clock } from '../../domain/ports/clock.js';
import type { IdGenerator } from '../../domain/ports/id-generator.js';
import type { BookingRepository } from '../../domain/ports/booking-repository.js';
import type { EventRepository } from '../../domain/ports/event-repository.js';
import { EventNotFoundError } from '../../domain/errors/event-not-found.error.js';
import { EventAlreadyStartedError } from '../../domain/errors/event-already-started.error.js';
import { BookingNotFoundError } from '../../domain/errors/booking-not-found.error.js';
import { NotBookingOwnerError } from '../../domain/errors/not-booking-owner.error.js';

@Injectable()
export class BookingsService {
  constructor(
    @Inject('BookingRepository') private readonly bookings: BookingRepository,
    @Inject('EventRepository') private readonly events: EventRepository,
    @Inject('Clock') private readonly clock: Clock,
    @Inject('IdGenerator') private readonly ids: IdGenerator,
  ) {}

  async book(userId: string, eventId: string, ticketsRaw: number): Promise<Booking> {
    const tickets = TicketQuantity.of(ticketsRaw);
    const event = await this.events.findById(eventId);
    if (!event) throw new EventNotFoundError('Event not found');
    if (event.hasStarted(this.clock)) {
      throw new EventAlreadyStartedError('Event already started');
    }
    const booking = Booking.create({
      id: this.ids.generate(),
      userId,
      eventId,
      tickets,
      unitPrice: event.price,
      createdAt: this.clock.now(),
    });
    await this.bookings.createWithSeatDecrement(booking);
    return booking;
  }

  async cancel(bookingId: string, userId: string): Promise<Booking> {
    const booking = await this.bookings.findById(bookingId);
    if (!booking) throw new BookingNotFoundError('Booking not found');
    if (booking.userId !== userId) {
      throw new NotBookingOwnerError('Not your booking');
    }
    const event = await this.events.findById(booking.eventId);
    if (!event) throw new EventNotFoundError('Event not found');
    booking.cancel(this.clock, event.startsAt);
    await this.bookings.cancelConfirmed(booking);
    return booking;
  }

  myBookings(userId: string): Promise<Booking[]> {
    return this.bookings.findByUser(userId);
  }
}
