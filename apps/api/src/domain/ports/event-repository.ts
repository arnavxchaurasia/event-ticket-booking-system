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
  /** Persists mutable metadata only — never the seat counters. */
  update(event: Event): Promise<void>;
  /** Atomically adds `count` to seats_available and seats_total. Returns false if no such event. */
  addSeats(id: string, count: number): Promise<boolean>;
  /** Deletes the event; throws EventHasBookingsError if any booking row references it. */
  delete(id: string): Promise<void>;
  findById(id: string): Promise<Event | null>;
  findByEventCode(code: EventCode): Promise<Event | null>;
  /** True if the event has any booking row (confirmed or cancelled). */
  hasBookings(eventId: string): Promise<boolean>;
  listUpcoming(req: PageRequest & { now: Date }): Promise<EventPage>;
  search(filters: EventSearchFilters, page: PageRequest): Promise<EventPage>;
}
