import { describe, it, expect } from 'vitest';
import { TicketQuantity } from './ticket-quantity.js';
import { InvalidTicketQuantityError } from '../errors/invalid-ticket-quantity.error.js';

/**
 * RED spec authored by the orchestrator (Claude). DO NOT MODIFY.
 * Encodes the kata rule "tickets must be a whole number of at least 1"
 * as a type: an invalid quantity cannot be constructed.
 */
describe('TicketQuantity', () => {
  it('accepts a positive whole number', () => {
    expect(TicketQuantity.of(2).value).toBe(2);
    expect(TicketQuantity.of(1).value).toBe(1);
  });

  it('rejects zero', () => {
    expect(() => TicketQuantity.of(0)).toThrow(InvalidTicketQuantityError);
  });

  it('rejects negative numbers', () => {
    expect(() => TicketQuantity.of(-3)).toThrow(InvalidTicketQuantityError);
  });

  it('rejects non-integers', () => {
    expect(() => TicketQuantity.of(1.5)).toThrow(InvalidTicketQuantityError);
  });

  it('rejects NaN and Infinity', () => {
    expect(() => TicketQuantity.of(Number.NaN)).toThrow(
      InvalidTicketQuantityError,
    );
    expect(() => TicketQuantity.of(Number.POSITIVE_INFINITY)).toThrow(
      InvalidTicketQuantityError,
    );
  });

  it('rejects unsafe integers', () => {
    expect(() => TicketQuantity.of(Number.MAX_SAFE_INTEGER + 1)).toThrow(
      InvalidTicketQuantityError,
    );
  });

  it('exposes value read-only (no setter)', () => {
    const q = TicketQuantity.of(4);
    expect(q.value).toBe(4);
  });
});
