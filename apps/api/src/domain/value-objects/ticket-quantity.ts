import { InvalidTicketQuantityError } from '../errors/invalid-ticket-quantity.error.js';

/** Whole number of tickets, at least 1. Invalid quantities cannot be constructed. */
export class TicketQuantity {
  private constructor(public readonly value: number) {}

  static of(n: number): TicketQuantity {
    if (!Number.isSafeInteger(n) || n < 1) {
      throw new InvalidTicketQuantityError(`Invalid ticket quantity: ${n}`);
    }
    return new TicketQuantity(n);
  }
}
