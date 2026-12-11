import { describe, it, expect } from 'vitest';
import { Money } from './money.js';
import { InvalidMoneyError } from '../errors/invalid-money.error.js';

/**
 * RED spec authored by the orchestrator (Claude). DO NOT MODIFY these tests.
 * The builder's task is to implement Money + InvalidMoneyError so every case
 * here passes. If a test seems wrong, raise it for review — do not edit it.
 *
 * Money is an immutable value object holding an integer number of cents.
 * Invariants it must guarantee:
 *   - cents is a safe, non-negative integer (0 allowed; free events exist)
 *   - never a float, NaN, Infinity, or beyond Number.MAX_SAFE_INTEGER
 *   - immutable: operations return NEW instances, never mutate the receiver
 *   - no public setter, no way to construct an invalid Money
 */
describe('Money', () => {
  describe('fromCents (construction + validation)', () => {
    it('creates money from a positive integer number of cents', () => {
      expect(Money.fromCents(1500).toCents()).toBe(1500);
    });

    it('allows zero (free events)', () => {
      expect(Money.fromCents(0).toCents()).toBe(0);
    });

    it('rejects negative amounts', () => {
      expect(() => Money.fromCents(-1)).toThrow(InvalidMoneyError);
    });

    it('rejects non-integer amounts (fractional cents are impossible)', () => {
      expect(() => Money.fromCents(10.5)).toThrow(InvalidMoneyError);
      expect(() => Money.fromCents(0.1)).toThrow(InvalidMoneyError);
    });

    it('rejects NaN and Infinity', () => {
      expect(() => Money.fromCents(Number.NaN)).toThrow(InvalidMoneyError);
      expect(() => Money.fromCents(Number.POSITIVE_INFINITY)).toThrow(
        InvalidMoneyError,
      );
    });

    it('rejects values beyond the safe integer range (precision loss)', () => {
      expect(() => Money.fromCents(Number.MAX_SAFE_INTEGER + 1)).toThrow(
        InvalidMoneyError,
      );
    });
  });

  describe('multiply', () => {
    it('multiplies by a whole factor and returns the product in cents', () => {
      expect(Money.fromCents(1000).multiply(3).toCents()).toBe(3000);
    });

    it('multiplying by zero yields zero', () => {
      expect(Money.fromCents(4999).multiply(0).toCents()).toBe(0);
    });

    it('rejects negative factors', () => {
      expect(() => Money.fromCents(1000).multiply(-1)).toThrow(
        InvalidMoneyError,
      );
    });

    it('rejects non-integer factors (would create fractional cents)', () => {
      expect(() => Money.fromCents(1000).multiply(1.5)).toThrow(
        InvalidMoneyError,
      );
    });

    it('is immutable: returns a new instance and leaves the original unchanged', () => {
      const original = Money.fromCents(1000);
      const result = original.multiply(3);
      expect(result).not.toBe(original);
      expect(original.toCents()).toBe(1000);
      expect(result.toCents()).toBe(3000);
    });
  });

  describe('equals', () => {
    it('two Money of equal cents are equal', () => {
      expect(Money.fromCents(2500).equals(Money.fromCents(2500))).toBe(true);
    });

    it('two Money of different cents are not equal', () => {
      expect(Money.fromCents(2500).equals(Money.fromCents(2501))).toBe(false);
    });
  });

  describe('format (display string, currency-agnostic)', () => {
    it('formats whole and fractional parts with two decimals', () => {
      expect(Money.fromCents(1500).format()).toBe('15.00');
    });

    it('pads sub-unit amounts', () => {
      expect(Money.fromCents(5).format()).toBe('0.05');
      expect(Money.fromCents(50).format()).toBe('0.50');
    });

    it('formats zero', () => {
      expect(Money.fromCents(0).format()).toBe('0.00');
    });
  });
});
