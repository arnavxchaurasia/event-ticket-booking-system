import {
  inject,
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
} from 'vitest';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import argon2 from 'argon2';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import { ValidationPipe } from '@nestjs/common';
import { DomainExceptionFilter } from '../../src/interface/http/filters/domain-exception-filter.js';
import * as request from 'supertest';

/**
 * RED integration spec authored by the orchestrator (Claude). DO NOT MODIFY.
 * Runs against a real Postgres (Testcontainers) through the NestJS app.
 * Verifies the auth guards: no token → 401, valid token → 200, user token on
 * admin route → 403, admin token on admin route → 200, tampered token → 401.
 *
 * Requires: migrations applied to the container (see postgres.global.ts update
 * in the Phase 2 WO) so the `users` table exists.
 */
describe('Auth guards (integration)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    process.env.DATABASE_URL = inject('databaseUrl');
    process.env.JWT_SECRET = 'test-secret';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    app.useGlobalFilters(new DomainExceptionFilter());
    await app.init();

    prisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE TABLE "bookings", "events", "users" CASCADE');
  });

  async function seedUser(email: string, password: string, role: 'user' | 'admin' = 'user') {
    const passwordHash = await argon2.hash(password);
    return prisma.user.create({
      data: { email: email.toLowerCase(), passwordHash, role },
    });
  }

  async function login(email: string, password: string) {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password })
      .expect(200);
    return res.body.accessToken;
  }

  describe('Auth guards', () => {
    it('rejects requests without a token', async () => {
      await seedUser('user@example.com', 'secret12');
      await request(app.getHttpServer()).get('/api/auth/me').expect(401);
    });

    it('allows a valid token on a protected route', async () => {
      await seedUser('user@example.com', 'secret12');
      const token = await login('user@example.com', 'secret12');
      const res = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(res.body.role).toBe('user');
    });

    it('rejects a user token on an admin-only route', async () => {
      await seedUser('user@example.com', 'secret12');
      await seedUser('admin@example.com', 'secret12', 'admin');
      const token = await login('user@example.com', 'secret12');
      await request(app.getHttpServer())
        .get('/api/auth/admin')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });

    it('allows an admin token on an admin route', async () => {
      await seedUser('admin@example.com', 'secret12', 'admin');
      const token = await login('admin@example.com', 'secret12');
      const res = await request(app.getHttpServer())
        .get('/api/auth/admin')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(res.body.role).toBe('admin');
    });

    it('rejects a tampered token', async () => {
      await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', 'Bearer garbage.token.value')
        .expect(401);
    });
  });
});
