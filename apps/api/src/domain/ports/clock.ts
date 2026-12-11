/**
 * Clock port — the ONLY source of "now" for the domain + application layers.
 * Never call `new Date()` directly in those layers; depend on this instead,
 * so time-dependent rules (past events, cancellation windows) are testable.
 */
export interface Clock {
  now(): Date;
}
