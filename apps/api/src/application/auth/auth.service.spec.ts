import { describe, it, expect, beforeEach } from 'vitest';
import { AuthService } from './auth.service.js';
import { User } from '../../domain/entities/user.js';
import { Email } from '../../domain/value-objects/email.js';
import { FixedClock } from '../../domain/ports/fixed-clock.js';
import type { UserRepository } from '../../domain/ports/user-repository.js';
import type { PasswordHasher } from '../../domain/ports/password-hasher.js';
import type { TokenSigner, TokenPayload } from '../../domain/ports/token-signer.js';
import type { IdGenerator } from '../../domain/ports/id-generator.js';
import { EmailTakenError } from '../../domain/errors/email-taken.error.js';
import { InvalidPasswordError } from '../../domain/errors/invalid-password.error.js';
import { InvalidCredentialsError } from '../../domain/errors/invalid-credentials.error.js';

/**
 * RED spec authored by the orchestrator (Claude). DO NOT MODIFY.
 * The security-critical heart of auth. Uses in-memory fakes so the rules are
 * tested in isolation (no DB, no real argon2, no real JWT).
 *
 * Rules enforced here:
 *  - passwords are hashed, never stored or returned in plaintext
 *  - email is normalized; duplicate (case-insensitive) registration is rejected
 *  - new users are always role 'user' (no self-granted admin)
 *  - login reveals nothing: unknown email and wrong password give the SAME error
 *  - the issued token carries only { sub, role } — never the password
 */
class FakeUserRepository implements UserRepository {
  readonly users: User[] = [];
  async create(user: User): Promise<void> {
    this.users.push(user);
  }
  async findByEmail(email: Email): Promise<User | null> {
    return this.users.find((u) => u.email.equals(email)) ?? null;
  }
  async findById(id: string): Promise<User | null> {
    return this.users.find((u) => u.id === id) ?? null;
  }
}

class FakeHasher implements PasswordHasher {
  async hash(plain: string): Promise<string> {
    return `hashed:${plain}`;
  }
  async verify(plain: string, hash: string): Promise<boolean> {
    return hash === `hashed:${plain}`;
  }
}

class FakeTokenSigner implements TokenSigner {
  sign(payload: TokenPayload): string {
    return `token:${payload.sub}:${payload.role}`;
  }
}

class FixedIdGenerator implements IdGenerator {
  constructor(private id = 'user-id-1') {}
  generate(): string {
    return this.id;
  }
}

const clock = new FixedClock(new Date('2026-06-01T00:00:00.000Z'));

let repo: FakeUserRepository;
let service: AuthService;

beforeEach(() => {
  repo = new FakeUserRepository();
  service = new AuthService(
    repo,
    new FakeHasher(),
    new FakeTokenSigner(),
    clock,
    new FixedIdGenerator(),
  );
});

describe('AuthService.register', () => {
  it('creates a user with a normalized email, hashed password, and role "user"', async () => {
    const user = await service.register('  User@Example.COM ', 'secret12');
    expect(user.email.value).toBe('user@example.com');
    expect(user.role).toBe('user');
    expect(user.passwordHash).toBe('hashed:secret12');
  });

  it('never stores the password in plaintext', async () => {
    const user = await service.register('a@b.com', 'secret12');
    expect(user.passwordHash).not.toBe('secret12');
    expect(repo.users[0]!.passwordHash).not.toBe('secret12');
  });

  it('rejects a duplicate email (case-insensitive) and does not create a second user', async () => {
    await service.register('dup@example.com', 'secret12');
    await expect(service.register('DUP@example.com', 'secret12')).rejects.toBeInstanceOf(
      EmailTakenError,
    );
    expect(repo.users.length).toBe(1);
  });

  it('rejects a too-short password (< 8 chars) and creates no user', async () => {
    await expect(service.register('a@b.com', 'short')).rejects.toBeInstanceOf(
      InvalidPasswordError,
    );
    expect(repo.users.length).toBe(0);
  });
});

describe('AuthService.login', () => {
  beforeEach(async () => {
    await service.register('user@example.com', 'secret12');
  });

  it('returns an access token carrying sub + role (and the user) on correct credentials', async () => {
    const result = await service.login('user@example.com', 'secret12');
    expect(result.accessToken).toBe('token:user-id-1:user');
    expect(result.user.email.value).toBe('user@example.com');
  });

  it('never puts the password in the token', async () => {
    const result = await service.login('user@example.com', 'secret12');
    expect(result.accessToken).not.toContain('secret12');
  });

  it('rejects a wrong password with InvalidCredentialsError', async () => {
    await expect(service.login('user@example.com', 'wrongpass')).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );
  });

  it('rejects an unknown email with the SAME error (no user enumeration)', async () => {
    await expect(service.login('nobody@example.com', 'secret12')).rejects.toBeInstanceOf(
      InvalidCredentialsError,
    );
  });
});
