import type { PrismaClient } from "@prisma/client";
import type { BookingRepository } from "../../domain/ports/booking-repository.js";
import type { Booking } from "../../domain/entities/booking.js";
import { toDomainBooking } from "./booking.mapper.js";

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

  async findById(id: string): Promise<Booking | null> {
    const row = await this.prisma.booking.findUnique({ where: { id } });
    return row ? toDomainBooking(row) : null;
  }

  async findByUser(userId: string): Promise<Booking[]> {
    const rows = await this.prisma.booking.findMany({ where: { userId } });
    return rows.map(toDomainBooking);
  }
}
