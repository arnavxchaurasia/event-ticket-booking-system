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
 * Verifies login returns an access token + user, and that wrong credentials
 * and unknown emails both return 401 UNAUTHORIZED (no user enumeration).
 *
 * Requires: migrations applied to the container (see postgres.global.ts update
 * in the Phase 2 WO) so the `users` table exists.
 */
describe('Auth login (integration)', () => {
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

  async function seedUser(email: string = 'user@example.com', password: string = 'secret12') {
    const passwordHash = await argon2.hash(password);
    await prisma.user.create({
      data: { email: email.toLowerCase(), passwordHash, role: 'user' },
    });
  }

  describe('POST /api/auth/login', () => {
    it('logs in with correct credentials and returns accessToken + user', async () => {
      await seedUser();
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'user@example.com', password: 'secret12' })
        .expect(200);
      expect(res.body.accessToken).toBeDefined();
      expect(res.body.user).toMatchObject({ email: 'user@example.com', role: 'user' });
      expect(res.body.user).not.toHaveProperty('passwordHash');
    });

    it('rejects wrong password with 401 UNAUTHORIZED', async () => {
      await seedUser();
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'user@example.com', password: 'wrongpass' })
        .expect(401);
    });

    it('rejects unknown email with 401 UNAUTHORIZED (same body)', async () => {
      await seedUser();
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'nobody@example.com', password: 'secret12' })
        .expect(401);
    });
  });
});
