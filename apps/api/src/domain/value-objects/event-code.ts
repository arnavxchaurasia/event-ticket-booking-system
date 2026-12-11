import { InvalidEventCodeError } from '../errors/invalid-event-code.error.js';

/** Unique event code, normalized to UPPERCASE + trimmed. */
export class EventCode {
  private constructor(private readonly code: string) {}

  static of(raw: string): EventCode {
    const normalized = raw.trim().toUpperCase();
    if (normalized.length === 0) {
      throw new InvalidEventCodeError('Event code must not be empty');
    }
    return new EventCode(normalized);
  }

  get value(): string {
    return this.code;
  }

  equals(other: EventCode): boolean {
    return this.code === other.code;
  }
}
