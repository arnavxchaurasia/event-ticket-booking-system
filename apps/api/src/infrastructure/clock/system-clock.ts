import type { Clock } from '../../domain/ports/clock.js';

/** Production clock: the real system time. (Nest DI wiring comes in a later WO.) */
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
