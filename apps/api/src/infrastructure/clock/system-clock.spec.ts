import { describe, it, expect } from 'vitest';
import { SystemClock } from './system-clock.js';
import { FixedClock } from '../../domain/ports/fixed-clock.js';

/**
 * RED spec authored by the orchestrator (Claude). DO NOT MODIFY.
 * SystemClock is the production Clock (wraps the real time).
 * FixedClock (already authored) is the deterministic test double.
 */
describe('Clock implementations', () => {
  it('SystemClock.now() returns the current time', () => {
    const before = Date.now();
    const now = new SystemClock().now().getTime();
    const after = Date.now();
    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(after);
  });

  it('FixedClock.now() always returns the given instant', () => {
    const instant = new Date('2026-01-01T00:00:00.000Z');
    const clock = new FixedClock(instant);
    expect(clock.now().toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(clock.now().toISOString()).toBe('2026-01-01T00:00:00.000Z'); // stable
  });
});
