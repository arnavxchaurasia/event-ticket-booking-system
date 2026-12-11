import { User } from '../../domain/entities/user.js';
import { Email } from '../../domain/value-objects/email.js';

export function toDomainUser(row: {
  id: string; email: string; passwordHash: string; role: string; createdAt: Date;
}): User {
  return User.rehydrate({
    id: row.id,
    email: Email.of(row.email),
    passwordHash: row.passwordHash,
    role: row.role as 'user' | 'admin',
    createdAt: row.createdAt,
  });
}
