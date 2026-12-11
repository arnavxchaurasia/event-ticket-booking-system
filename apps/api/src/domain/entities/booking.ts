import type { Clock } from '../ports/clock.js';
import type { Money } from '../value-objects/money.js';
import type { TicketQuantity } from '../value-objects/ticket-quantity.js';
import { BookingAlreadyCancelledError } from '../errors/booking-already-cancelled.error.js';
import { CannotCancelAfterStartError } from '../errors/cannot-cancel-after-start.error.js';

export type BookingStatus = 'confirmed' | 'cancelled';

interface BookingState {
  id: string;
  userId: string;
  eventId: string;
  tickets: TicketQuantity;
  totalPrice: Money;
  status: BookingStatus;
  createdAt: Date;
  cancelledAt: Date | null;
}

export class Booking {
  private _status: BookingStatus;
  private _cancelledAt: Date | null;

  private constructor(private readonly state: BookingState) {
    this._status = state.status;
    this._cancelledAt = state.cancelledAt;
  }

  /** New booking: total price FROZEN at creation = unitPrice * tickets. */
  static create(props: {
    id: string;
    userId: string;
    eventId: string;
    tickets: TicketQuantity;
    unitPrice: Money;
    createdAt: Date;
  }): Booking {
    return new Booking({
      id: props.id,
      userId: props.userId,
      eventId: props.eventId,
      tickets: props.tickets,
      totalPrice: props.unitPrice.multiply(props.tickets.value),
      status: 'confirmed',
      createdAt: props.createdAt,
      cancelledAt: null,
    });
  }

  /** Build from stored state (as loaded from the DB). */
  static rehydrate(props: BookingState): Booking {
    return new Booking({ ...props });
  }

  cancel(clock: Clock, eventStartsAt: Date): void {
    if (this._status === 'cancelled') {
      throw new BookingAlreadyCancelledError('Booking is already cancelled');
    }
    if (clock.now().getTime() >= eventStartsAt.getTime()) {
      throw new CannotCancelAfterStartError(
        'Cannot cancel after the event has started',
      );
    }
    this._status = 'cancelled';
    this._cancelledAt = clock.now();
  }

  // --- read-only getters (NO setters) ---
  get id(): string { return this.state.id; }
  get userId(): string { return this.state.userId; }
  get eventId(): string { return this.state.eventId; }
  get tickets(): TicketQuantity { return this.state.tickets; }
  get totalPrice(): Money { return this.state.totalPrice; }
  get status(): BookingStatus { return this._status; }
  get createdAt(): Date { return this.state.createdAt; }
  get cancelledAt(): Date | null { return this._cancelledAt; }
}
