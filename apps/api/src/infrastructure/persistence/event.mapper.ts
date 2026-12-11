import { Event } from '../../domain/entities/event.js';
import { Money } from '../../domain/value-objects/money.js';
import { EventCode } from '../../domain/value-objects/event-code.js';
import type { EventCategory } from '../../domain/value-objects/event-category.js';

// `row` is a Prisma Event record.
export function toDomainEvent(row: {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  ticketPriceCents: number;
  seatsAvailable: number;
  seatsTotal: number;
  createdAt: Date;
  updatedAt: Date;
}): Event {
  return Event.rehydrate({
    id: row.id,
    eventCode: EventCode.of(row.eventCode),
    name: row.name,
    venue: row.venue,
    category: row.category as EventCategory,
    startsAt: row.startsAt,
    price: Money.fromCents(row.ticketPriceCents),
    seatsTotal: row.seatsTotal,
    seatsAvailable: row.seatsAvailable,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}
