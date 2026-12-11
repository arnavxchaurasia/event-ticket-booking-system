import { Inject } from '@nestjs/common';
import { User } from '../../domain/entities/user.js';
import { Email } from '../../domain/value-objects/email.js';
import type { Clock } from '../../domain/ports/clock.js';
import type { UserRepository } from '../../domain/ports/user-repository.js';
import type { PasswordHasher } from '../../domain/ports/password-hasher.js';
import type { TokenSigner } from '../../domain/ports/token-signer.js';
import type { IdGenerator } from '../../domain/ports/id-generator.js';
import { EmailTakenError } from '../../domain/errors/email-taken.error.js';
import { InvalidPasswordError } from '../../domain/errors/invalid-password.error.js';
import { InvalidCredentialsError } from '../../domain/errors/invalid-credentials.error.js';

const MIN_PASSWORD_LENGTH = 8;

export class AuthService {
  constructor(
    @Inject('UserRepository') private readonly users: UserRepository,
    @Inject('PasswordHasher') private readonly hasher: PasswordHasher,
    @Inject('TokenSigner') private readonly tokens: TokenSigner,
    @Inject('Clock') private readonly clock: Clock,
    @Inject('IdGenerator') private readonly ids: IdGenerator,
  ) {}

  async register(email: string, password: string): Promise<User> {
    if (password.length < MIN_PASSWORD_LENGTH) {
      throw new InvalidPasswordError('Password must be at least 8 characters');
    }
    const emailVo = Email.of(email); // throws InvalidEmailError (→400) on bad format
    if (await this.users.findByEmail(emailVo)) {
      throw new EmailTakenError('Email already registered');
    }
    const passwordHash = await this.hasher.hash(password);
    const user = User.register({
      id: this.ids.generate(),
      email: emailVo,
      passwordHash,
      createdAt: this.clock.now(),
    });
    await this.users.create(user);
    return user;
  }

  async login(email: string, password: string): Promise<{ accessToken: string; user: User }> {
    const emailVo = Email.of(email);
    const user = await this.users.findByEmail(emailVo);
    // Same error for "no such user" and "wrong password" — no enumeration.
    if (!user || !(await this.hasher.verify(password, user.passwordHash))) {
      throw new InvalidCredentialsError('Invalid email or password');
    }
    const accessToken = this.tokens.sign({ sub: user.id, role: user.role });
    return { accessToken, user };
  }
}
