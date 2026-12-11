import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { EventsService } from '../../application/events/events.service.js';
import type { Event } from '../../domain/entities/event.js';
import { Public } from './decorators/public.js';
import { Roles } from './decorators/roles.js';
import { CreateEventDto } from './dto/create-event.dto.js';
import { UpdateEventDto } from './dto/update-event.dto.js';
import { ListEventsQueryDto, SearchEventsQueryDto } from './dto/search-events.dto.js';
import { AddSeatsDto } from './dto/add-seats.dto.js';

export interface EventResponse {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  priceCents: number;
  seatsTotal: number;
  seatsAvailable: number;
  createdAt: string;
}

export function toEventResponse(event: Event): EventResponse {
  return {
    id: event.id,
    eventCode: event.eventCode.value,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: event.startsAt.toISOString(),
    priceCents: event.price.toCents(),
    seatsTotal: event.seatsTotal,
    seatsAvailable: event.seatsAvailable,
    createdAt: event.createdAt.toISOString(),
  };
}

@Controller('events')
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Post()
  @Roles('admin')
  @HttpCode(201)
  async create(@Body() dto: CreateEventDto): Promise<EventResponse> {
    const event = await this.events.createEvent({
      eventCode: dto.eventCode,
      name: dto.name,
      venue: dto.venue,
      category: dto.category,
      startsAt: new Date(dto.startsAt),
      priceCents: dto.priceCents,
      seatsTotal: dto.seatsTotal,
    });
    return toEventResponse(event);
  }

  @Get()
  @Public()
  async listUpcoming(@Query() query: ListEventsQueryDto) {
    const page = await this.events.listUpcoming({
      cursor: query.cursor,
      limit: query.limit ?? 20,
    });
    return {
      data: page.data.map(toEventResponse),
      nextCursor: page.nextCursor,
    };
  }

  @Get('search')
  @Public()
  async search(@Query() query: SearchEventsQueryDto) {
    const startsAfter = query.startsAfter ? new Date(query.startsAfter) : undefined;
    const startsBefore = query.startsBefore ? new Date(query.startsBefore) : undefined;
    if (startsAfter && startsBefore && startsAfter.getTime() > startsBefore.getTime()) {
      throw new BadRequestException('startsAfter must not be after startsBefore');
    }
    if (
      query.minPriceCents !== undefined &&
      query.maxPriceCents !== undefined &&
      query.minPriceCents > query.maxPriceCents
    ) {
      throw new BadRequestException('minPriceCents must not exceed maxPriceCents');
    }
    const page = await this.events.search(
      {
        name: query.name,
        venue: query.venue,
        category: query.category,
        startsAfter,
        startsBefore,
        minPriceCents: query.minPriceCents,
        maxPriceCents: query.maxPriceCents,
      },
      {
        cursor: query.cursor,
        limit: query.limit ?? 20,
      },
    );
    return {
      data: page.data.map(toEventResponse),
      nextCursor: page.nextCursor,
    };
  }

  @Get(':id')
  @Public()
  async getById(@Param('id') id: string): Promise<EventResponse> {
    const event = await this.events.getById(id);
    return toEventResponse(event);
  }

  @Put(':id')
  @Roles('admin')
  async update(@Param('id') id: string, @Body() dto: UpdateEventDto): Promise<EventResponse> {
    const event = await this.events.updateEvent(id, {
      eventCode: dto.eventCode,
      name: dto.name,
      venue: dto.venue,
      category: dto.category,
      startsAt: dto.startsAt ? new Date(dto.startsAt) : undefined,
      priceCents: dto.priceCents,
    });
    return toEventResponse(event);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(204)
  async remove(@Param('id') id: string): Promise<void> {
    await this.events.deleteEvent(id);
  }

  @Post(':id/add-seats')
  @Roles('admin')
  @HttpCode(200)
  async addSeats(@Param('id') id: string, @Body() dto: AddSeatsDto): Promise<EventResponse> {
    const event = await this.events.addSeats(id, dto.seats);
    return toEventResponse(event);
  }
}
