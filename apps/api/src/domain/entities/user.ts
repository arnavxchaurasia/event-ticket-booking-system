import type { Email } from '../value-objects/email.js';

export type UserRole = 'user' | 'admin';

interface UserState {
  id: string;
  email: Email;
  passwordHash: string;
  role: UserRole;
  createdAt: Date;
}

export class User {
  private constructor(private readonly state: UserState) {}

  /** New registration — always role 'user' (no self-granted admin). */
  static register(props: {
    id: string;
    email: Email;
    passwordHash: string;
    createdAt: Date;
  }): User {
    return new User({ ...props, role: 'user' });
  }

  static rehydrate(props: UserState): User {
    return new User({ ...props });
  }

  get id(): string { return this.state.id; }
  get email(): Email { return this.state.email; }
  get passwordHash(): string { return this.state.passwordHash; }
  get role(): UserRole { return this.state.role; }
  get createdAt(): Date { return this.state.createdAt; }
}
