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
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import helmet from 'helmet';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { DomainExceptionFilter } from '../../src/interface/http/filters/domain-exception-filter.js';
import { createCorsOptions } from '../../src/interface/http/cors.js';

describe('Security & Validation (WO-061 & WO-062 integration)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    process.env.DATABASE_URL = inject('databaseUrl');
    process.env.JWT_SECRET = 'test-secret';
    process.env.CORS_ORIGINS = 'http://localhost:5173,https://app.example.com';

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(helmet());
    app.enableCors(createCorsOptions());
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

  it('rejects unknown fields (role injection) on register with 400 VALIDATION_ERROR', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'attacker@example.com', password: 'password123', role: 'admin' })
      .expect(400);

    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects malformed numeric query param on search with 400 VALIDATION_ERROR', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/events/search?minPriceCents=not-a-number')
      .expect(400);

    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('sets helmet security headers and enforces CORS_ORIGINS allowlist', async () => {
    const allowed = await request(app.getHttpServer())
      .get('/api/events')
      .set('Origin', 'https://app.example.com')
      .expect(200);

    expect(allowed.headers['x-content-type-options']).toBe('nosniff');
    expect(allowed.headers['access-control-allow-origin']).toBe('https://app.example.com');

    const disallowed = await request(app.getHttpServer())
      .get('/api/events')
      .set('Origin', 'https://evil.example.com')
      .expect(200);

    expect(disallowed.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns 429 TOO_MANY_REQUESTS when login rate limit is exceeded', async () => {
    let lastStatus = 0;
    let lastBody: unknown;
    for (let i = 0; i < 12; i++) {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'nobody@example.com', password: 'wrongpassword' });
      lastStatus = res.status;
      lastBody = res.body;
      if (res.status === 429) break;
    }
    expect(lastStatus).toBe(429);
    expect(lastBody).toEqual({
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: expect.any(String),
      },
    });
  });
});
