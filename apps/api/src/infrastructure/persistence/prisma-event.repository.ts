import type { Prisma, PrismaClient } from '@prisma/client';
import type {
  EventPage,
  EventRepository,
  EventSearchFilters,
  PageRequest,
} from '../../domain/ports/event-repository.js';
import type { Event } from '../../domain/entities/event.js';
import type { EventCode } from '../../domain/value-objects/event-code.js';
import { toDomainEvent } from './event.mapper.js';

export class PrismaEventRepository implements EventRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(event: Event): Promise<void> {
    await this.prisma.event.create({
      data: {
        id: event.id,
        eventCode: event.eventCode.value,
        name: event.name,
        venue: event.venue,
        category: event.category,
        startsAt: event.startsAt,
        ticketPriceCents: event.price.toCents(),
        seatsAvailable: event.seatsAvailable,
        seatsTotal: event.seatsTotal,
        createdAt: event.createdAt,
        updatedAt: event.updatedAt,
      },
    });
  }

  async update(event: Event): Promise<void> {
    await this.prisma.event.update({
      where: { id: event.id },
      data: {
        eventCode: event.eventCode.value,
        name: event.name,
        venue: event.venue,
        category: event.category,
        startsAt: event.startsAt,
        ticketPriceCents: event.price.toCents(),
        seatsAvailable: event.seatsAvailable,
        seatsTotal: event.seatsTotal,
        updatedAt: event.updatedAt,
      },
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.event.delete({ where: { id } });
  }

  async findById(id: string): Promise<Event | null> {
    const row = await this.prisma.event.findUnique({ where: { id } });
    return row ? toDomainEvent(row) : null;
  }

  async findByEventCode(code: EventCode): Promise<Event | null> {
    const row = await this.prisma.event.findUnique({
      where: { eventCode: code.value },
    });
    return row ? toDomainEvent(row) : null;
  }

  async hasConfirmedBookings(eventId: string): Promise<boolean> {
    const count = await this.prisma.booking.count({
      where: { eventId, status: 'confirmed' },
    });
    return count > 0;
  }

  async listUpcoming(req: PageRequest & { now: Date }): Promise<EventPage> {
    return this.paginate({ startsAt: { gte: req.now } }, req);
  }

  async search(filters: EventSearchFilters, page: PageRequest): Promise<EventPage> {
    const where: Prisma.EventWhereInput = {};
    if (filters.category) where.category = filters.category;
    if (filters.name) where.name = { contains: filters.name, mode: 'insensitive' };
    if (filters.venue) where.venue = { contains: filters.venue, mode: 'insensitive' };
    if (filters.startsAfter || filters.startsBefore) {
      where.startsAt = {
        ...(filters.startsAfter ? { gte: filters.startsAfter } : {}),
        ...(filters.startsBefore ? { lte: filters.startsBefore } : {}),
      };
    }
    if (filters.minPriceCents != null || filters.maxPriceCents != null) {
      where.ticketPriceCents = {
        ...(filters.minPriceCents != null ? { gte: filters.minPriceCents } : {}),
        ...(filters.maxPriceCents != null ? { lte: filters.maxPriceCents } : {}),
      };
    }
    return this.paginate(where, page);
  }

  private async paginate(
    where: Prisma.EventWhereInput,
    page: PageRequest,
  ): Promise<EventPage> {
    const rows = await this.prisma.event.findMany({
      where,
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      take: page.limit + 1,
      ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > page.limit;
    const data = (hasMore ? rows.slice(0, page.limit) : rows).map(toDomainEvent);
    const nextCursor = hasMore ? data[data.length - 1]!.id : null;
    return { data, nextCursor };
  }
}
