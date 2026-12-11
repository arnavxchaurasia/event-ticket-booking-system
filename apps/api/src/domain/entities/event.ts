import type { Clock } from '../ports/clock.js';
import type { EventCategory } from '../value-objects/event-category.js';
import type { EventCode } from '../value-objects/event-code.js';
import type { Money } from '../value-objects/money.js';
import type { TicketQuantity } from '../value-objects/ticket-quantity.js';
import { InsufficientSeatsError } from '../errors/insufficient-seats.error.js';
import { EventAlreadyStartedError } from '../errors/event-already-started.error.js';
import { SeatReleaseExceedsCapacityError } from '../errors/seat-release-exceeds-capacity.error.js';

interface EventState {
  id: string;
  eventCode: EventCode;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  price: Money;
  seatsTotal: number;
  seatsAvailable: number;
  createdAt: Date;
  updatedAt: Date;
}

export class Event {
  private _seatsTotal: number;
  private _seatsAvailable: number;

  private constructor(private readonly state: EventState) {
    this._seatsTotal = state.seatsTotal;
    this._seatsAvailable = state.seatsAvailable;
  }

  /** Build from stored state (as loaded from the DB). */
  static rehydrate(props: EventState): Event {
    return new Event({ ...props });
  }

  /** Build a brand-new event: availability starts equal to total. */
  static create(props: Omit<EventState, 'seatsAvailable'>): Event {
    return new Event({ ...props, seatsAvailable: props.seatsTotal });
  }

  // --- behavior: seats change ONLY through these methods ---

  bookSeats(quantity: TicketQuantity, clock: Clock): void {
    if (this.hasStarted(clock)) {
      throw new EventAlreadyStartedError('Cannot book an event that has started');
    }
    if (quantity.value > this._seatsAvailable) {
      throw new InsufficientSeatsError(
        `Only ${this._seatsAvailable} seats remain`,
      );
    }
    this._seatsAvailable -= quantity.value;
  }

  releaseSeats(quantity: TicketQuantity): void {
    if (this._seatsAvailable + quantity.value > this._seatsTotal) {
      throw new SeatReleaseExceedsCapacityError(
        'Releasing seats would exceed total capacity',
      );
    }
    this._seatsAvailable += quantity.value;
  }

  /**
   * Validates a seat delta without mutating. The application layer calls this
   * before persisting the delta atomically (so it never read-modify-writes the
   * whole row and clobbers a concurrent booking's decrement).
   */
  static assertValidSeatDelta(count: number): void {
    if (!Number.isSafeInteger(count) || count < 1) {
      throw new InsufficientSeatsError(`Invalid seat count to add: ${count}`);
    }
  }

  addSeats(count: number): void {
    Event.assertValidSeatDelta(count);
    this._seatsTotal += count;
    this._seatsAvailable += count;
  }

  hasStarted(clock: Clock): boolean {
    return clock.now().getTime() >= this.state.startsAt.getTime();
  }

  // --- read-only getters (NO setters) ---
  get id(): string { return this.state.id; }
  get eventCode(): EventCode { return this.state.eventCode; }
  get name(): string { return this.state.name; }
  get venue(): string { return this.state.venue; }
  get category(): EventCategory { return this.state.category; }
  get startsAt(): Date { return this.state.startsAt; }
  get price(): Money { return this.state.price; }
  get seatsTotal(): number { return this._seatsTotal; }
  get seatsAvailable(): number { return this._seatsAvailable; }
  get isSoldOut(): boolean { return this._seatsAvailable === 0; }
  get createdAt(): Date { return this.state.createdAt; }
  get updatedAt(): Date { return this.state.updatedAt; }
}
