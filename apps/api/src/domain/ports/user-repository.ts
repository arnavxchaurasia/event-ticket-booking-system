import type { User } from '../entities/user.js';
import type { Email } from '../value-objects/email.js';

export interface UserRepository {
  create(user: User): Promise<void>;
  findByEmail(email: Email): Promise<User | null>;
  findById(id: string): Promise<User | null>;
}
