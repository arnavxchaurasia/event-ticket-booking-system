import type { Event } from '../entities/event.js';
import type { EventCode } from '../value-objects/event-code.js';

export interface EventRepository {
  create(event: Event): Promise<void>;
  findById(id: string): Promise<Event | null>;
  findByEventCode(code: EventCode): Promise<Event | null>;
}
