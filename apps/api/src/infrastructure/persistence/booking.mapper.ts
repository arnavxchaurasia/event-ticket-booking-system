import { Booking } from '../../domain/entities/booking.js';
import { Money } from '../../domain/value-objects/money.js';
import { TicketQuantity } from '../../domain/value-objects/ticket-quantity.js';

// `row` is a Prisma Booking record.
export function toDomainBooking(row: {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPriceCents: number;
  status: string;
  createdAt: Date;
  cancelledAt: Date | null;
}): Booking {
  return Booking.rehydrate({
    id: row.id,
    userId: row.userId,
    eventId: row.eventId,
    tickets: TicketQuantity.of(row.tickets),
    totalPrice: Money.fromCents(row.totalPriceCents),
    status: row.status as 'confirmed' | 'cancelled',
    createdAt: row.createdAt,
    cancelledAt: row.cancelledAt,
  });
}
