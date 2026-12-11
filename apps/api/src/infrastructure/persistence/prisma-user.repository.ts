import type { PrismaClient } from "@prisma/client";
import type { UserRepository } from "../../domain/ports/user-repository.js";
import type { User } from "../../domain/entities/user.js";
import type { Email } from "../../domain/value-objects/email.js";
import { toDomainUser } from "./user.mapper.js";

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(user: User): Promise<void> {
    await this.prisma.user.create({
      data: {
        id: user.id,
        email: user.email.value,
        passwordHash: user.passwordHash,
        role: user.role,
        createdAt: user.createdAt,
      },
    });
  }

  async findByEmail(email: Email): Promise<User | null> {
    const row = await this.prisma.user.findUnique({ where: { email: email.value } });
    return row ? toDomainUser(row) : null;
  }

  async findById(id: string): Promise<User | null> {
    const row = await this.prisma.user.findUnique({ where: { id } });
    return row ? toDomainUser(row) : null;
  }
}
