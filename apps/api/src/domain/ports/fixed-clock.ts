import type { Clock } from './clock.js';

/**
 * Deterministic Clock for tests: always returns the instant it was given.
 * Authored by the orchestrator as a shared test double.
 */
export class FixedClock implements Clock {
  constructor(private readonly instant: Date) {}

  now(): Date {
    return this.instant;
  }
}
