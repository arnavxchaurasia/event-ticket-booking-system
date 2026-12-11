import { describe, it, expect } from 'vitest';
import { Email } from './email.js';
import { InvalidEmailError } from '../errors/invalid-email.error.js';

/**
 * RED spec authored by the orchestrator (Claude). DO NOT MODIFY.
 * Emails are normalized to lowercase + trimmed, and validated for a basic
 * `local@domain.tld` shape. Equality is case-insensitive.
 */
describe('Email', () => {
  it('stores a valid email', () => {
    expect(Email.of('user@example.com').value).toBe('user@example.com');
  });

  it('lowercases and trims', () => {
    expect(Email.of('  User@Example.COM  ').value).toBe('user@example.com');
  });

  it('rejects malformed addresses', () => {
    for (const bad of ['', 'plainaddress', 'no-at.com', 'a@b', 'a@@b.com', 'a b@c.com']) {
      expect(() => Email.of(bad)).toThrow(InvalidEmailError);
    }
  });

  it('is equal case-insensitively', () => {
    expect(Email.of('A@B.com').equals(Email.of('a@b.com'))).toBe(true);
  });

  it('is not equal for different addresses', () => {
    expect(Email.of('a@b.com').equals(Email.of('c@d.com'))).toBe(false);
  });
});
