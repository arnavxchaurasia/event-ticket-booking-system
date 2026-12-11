import type { PrismaClient } from "@prisma/client";
import type { EventRepository } from "../../domain/ports/event-repository.js";
import type { Event } from "../../domain/entities/event.js";
import type { EventCode } from "../../domain/value-objects/event-code.js";
import { toDomainEvent } from "./event.mapper.js";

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
}
