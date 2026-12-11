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
import { Controller, Get, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { Public } from '../../src/interface/http/decorators/public.js';
import { DomainExceptionFilter } from '../../src/interface/http/filters/domain-exception-filter.js';

@Controller('test-errors')
class TestErrorController {
  @Public()
  @Get('boom')
  boom(): void {
    throw new Error('secret-db-password-leak');
  }
}

describe('Error contract (WO-060 integration)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    process.env.DATABASE_URL = inject('databaseUrl');
    process.env.JWT_SECRET = 'test-secret';
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [TestErrorController],
    }).compile();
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

  async function seedUser(id: string, email: string, password: string, role: 'user' | 'admin' = 'user') {
    const passwordHash = await argon2.hash(password);
    return prisma.user.create({
      data: { id, email: email.toLowerCase(), passwordHash, role },
    });
  }

  async function login(email: string, password: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password })
      .expect(200);
    return res.body.accessToken as string;
  }

  function assertEnvelope(body: unknown, expectedCode: string) {
    expect(body).toEqual({
      error: {
        code: expectedCode,
        message: expect.any(String),
      },
    });
  }

  it('returns 400 VALIDATION_ERROR with field message on ValidationPipe failure', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'not-an-email', password: '123' })
      .expect(400);
    assertEnvelope(res.body, 'VALIDATION_ERROR');
    expect(res.body.error.message.length).toBeGreaterThan(0);
    expect(res.body.error.message).not.toBe('Bad Request Exception');
  });

  it('returns 401 UNAUTHORIZED from guard when token is missing', async () => {
    const res = await request(app.getHttpServer()).get('/api/bookings/me').expect(401);
    assertEnvelope(res.body, 'UNAUTHORIZED');
  });

  it('returns 403 FORBIDDEN from guard when non-admin hits admin route', async () => {
    await seedUser('u1', 'u1@example.com', 'secret12', 'user');
    const token = await login('u1@example.com', 'secret12');

    const res = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${token}`)
      .send({
        eventCode: 'X-1',
        name: 'Show',
        venue: 'Hall',
        category: 'concert',
        startsAt: '2030-01-01T00:00:00.000Z',
        priceCents: 1000,
        seatsTotal: 10,
      })
      .expect(403);
    assertEnvelope(res.body, 'FORBIDDEN');
  });

  it('returns 404 EVENT_NOT_FOUND for missing event', async () => {
    const res = await request(app.getHttpServer()).get('/api/events/missing-id').expect(404);
    assertEnvelope(res.body, 'EVENT_NOT_FOUND');
  });

  it('returns 409 EVENT_CODE_TAKEN on duplicate eventCode', async () => {
    await seedUser('a1', 'admin@example.com', 'secret12', 'admin');
    const token = await login('admin@example.com', 'secret12');
    const body = {
      eventCode: 'DUP-1',
      name: 'Show',
      venue: 'Hall',
      category: 'concert',
      startsAt: '2030-01-01T00:00:00.000Z',
      priceCents: 1000,
      seatsTotal: 10,
    };
    await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${token}`)
      .send(body)
      .expect(201);

    const res = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${token}`)
      .send(body)
      .expect(409);
    assertEnvelope(res.body, 'EVENT_CODE_TAKEN');
  });

  it('returns 422 EVENT_ALREADY_STARTED when booking a past event', async () => {
    await seedUser('u1', 'u1@example.com', 'secret12', 'user');
    const token = await login('u1@example.com', 'secret12');
    await prisma.event.create({
      data: {
        id: 'past-1',
        eventCode: 'PAST-1',
        name: 'Past',
        venue: 'Hall',
        category: 'concert',
        startsAt: new Date('2020-01-01T00:00:00.000Z'),
        ticketPriceCents: 1000,
        seatsAvailable: 10,
        seatsTotal: 10,
      },
    });

    const res = await request(app.getHttpServer())
      .post('/api/events/past-1/book')
      .set('Authorization', `Bearer ${token}`)
      .send({ tickets: 1 })
      .expect(422);
    assertEnvelope(res.body, 'EVENT_ALREADY_STARTED');
  });

  it('returns 500 INTERNAL with generic message for unexpected errors without leaking internals', async () => {
    const res = await request(app.getHttpServer()).get('/api/test-errors/boom').expect(500);
    assertEnvelope(res.body, 'INTERNAL');
    expect(res.body.error.message).toBe('Internal server error');
    expect(JSON.stringify(res.body)).not.toContain('secret-db-password-leak');
  });
});
