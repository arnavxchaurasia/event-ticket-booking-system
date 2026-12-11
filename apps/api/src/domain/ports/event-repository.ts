import type { Event } from '../entities/event.js';
import type { EventCode } from '../value-objects/event-code.js';
import type { EventCategory } from '../value-objects/event-category.js';

export interface PageRequest {
  cursor?: string;
  limit: number;
}

export interface EventPage {
  data: Event[];
  nextCursor: string | null;
}

export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: EventCategory;
  startsAfter?: Date;
  startsBefore?: Date;
  minPriceCents?: number;
  maxPriceCents?: number;
}

export interface EventRepository {
  create(event: Event): Promise<void>;
  update(event: Event): Promise<void>;
  delete(id: string): Promise<void>;
  findById(id: string): Promise<Event | null>;
  findByEventCode(code: EventCode): Promise<Event | null>;
  hasConfirmedBookings(eventId: string): Promise<boolean>;
  listUpcoming(req: PageRequest & { now: Date }): Promise<EventPage>;
  search(filters: EventSearchFilters, page: PageRequest): Promise<EventPage>;
}
