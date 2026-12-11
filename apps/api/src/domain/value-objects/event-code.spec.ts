import { describe, it, expect } from 'vitest';
import { EventCode } from './event-code.js';
import { InvalidEventCodeError } from '../errors/invalid-event-code.error.js';

/**
 * RED spec authored by the orchestrator (Claude). DO NOT MODIFY.
 * Event codes must be unique case-insensitively, so they are normalized to
 * UPPERCASE and trimmed. Two codes that differ only in case/whitespace are equal.
 */
describe('EventCode', () => {
  it('stores a non-empty code', () => {
    expect(EventCode.of('ROCK-2026').value).toBe('ROCK-2026');
  });

  it('trims surrounding whitespace', () => {
    expect(EventCode.of('  ROCK-2026  ').value).toBe('ROCK-2026');
  });

  it('normalizes to uppercase (case-insensitive uniqueness)', () => {
    expect(EventCode.of('rock-2026').value).toBe('ROCK-2026');
  });

  it('rejects empty or whitespace-only codes', () => {
    expect(() => EventCode.of('')).toThrow(InvalidEventCodeError);
    expect(() => EventCode.of('   ')).toThrow(InvalidEventCodeError);
  });

  it('treats codes differing only in case/whitespace as equal', () => {
    expect(EventCode.of('rock-2026').equals(EventCode.of(' ROCK-2026 '))).toBe(
      true,
    );
  });

  it('treats genuinely different codes as not equal', () => {
    expect(EventCode.of('ROCK-2026').equals(EventCode.of('JAZZ-2026'))).toBe(
      false,
    );
  });
});
