import type { PrismaClient } from '@prisma/client';
import type { BookingRepository } from '../../domain/ports/booking-repository.js';
import type { Booking } from '../../domain/entities/booking.js';
import { InsufficientSeatsError } from '../../domain/errors/insufficient-seats.error.js';
import { BookingAlreadyCancelledError } from '../../domain/errors/booking-already-cancelled.error.js';
import { toDomainBooking } from './booking.mapper.js';

export class PrismaBookingRepository implements BookingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(booking: Booking): Promise<void> {
    await this.prisma.booking.create({
      data: {
        id: booking.id,
        userId: booking.userId,
        eventId: booking.eventId,
        tickets: booking.tickets.value,
        totalPriceCents: booking.totalPrice.toCents(),
        status: booking.status,
        createdAt: booking.createdAt,
        cancelledAt: booking.cancelledAt,
      },
    });
  }

  async createWithSeatDecrement(booking: Booking): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const affected = await tx.$executeRaw`
        UPDATE "events" SET "seats_available" = "seats_available" - ${booking.tickets.value}
        WHERE "id" = ${booking.eventId} AND "seats_available" >= ${booking.tickets.value}`;
      if (affected === 0) {
        throw new InsufficientSeatsError('Not enough seats available');
      }
      await tx.booking.create({
        data: {
          id: booking.id,
          userId: booking.userId,
          eventId: booking.eventId,
          tickets: booking.tickets.value,
          totalPriceCents: booking.totalPrice.toCents(),
          status: 'confirmed',
          createdAt: booking.createdAt,
          cancelledAt: null,
        },
      });
    });
  }

  async cancelConfirmed(booking: Booking): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const flipped = await tx.$executeRaw`
        UPDATE "bookings" SET "status" = 'cancelled', "cancelled_at" = now()
        WHERE "id" = ${booking.id} AND "status" = 'confirmed'`;
      if (flipped === 0) {
        throw new BookingAlreadyCancelledError('Booking already cancelled');
      }
      await tx.$executeRaw`
        UPDATE "events" SET "seats_available" = "seats_available" + ${booking.tickets.value}
        WHERE "id" = ${booking.eventId}`;
    });
  }

  async findById(id: string): Promise<Booking | null> {
    const row = await this.prisma.booking.findUnique({ where: { id } });
    return row ? toDomainBooking(row) : null;
  }

  async findByUser(userId: string): Promise<Booking[]> {
    const rows = await this.prisma.booking.findMany({ where: { userId } });
    return rows.map(toDomainBooking);
  }
}
