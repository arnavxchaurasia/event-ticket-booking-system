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
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { DomainExceptionFilter } from '../../src/interface/http/filters/domain-exception-filter.js';

describe('Bookings API (integration)', () => {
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

  async function seedEvent(id: string, startsAt: Date, seatsAvailable: number) {
    return prisma.event.create({
      data: {
        id,
        eventCode: `EVT-${id}`,
        name: 'Test Show',
        venue: 'Main Hall',
        category: 'concert',
        startsAt,
        ticketPriceCents: 2500,
        seatsAvailable,
        seatsTotal: seatsAvailable,
      },
    });
  }

  const FUTURE = new Date('2030-01-01T00:00:00.000Z');
  const PAST = new Date('2020-01-01T00:00:00.000Z');

  it('allows a logged-in user to book tickets (201) and decrements seats', async () => {
    await seedUser('u1', 'u1@example.com', 'secret12');
    await seedEvent('e1', FUTURE, 10);
    const token = await login('u1@example.com', 'secret12');

    const res = await request(app.getHttpServer())
      .post('/api/events/e1/book')
      .set('Authorization', `Bearer ${token}`)
      .send({ tickets: 3 })
      .expect(201);

    expect(res.body).toMatchObject({
      eventId: 'e1',
      tickets: 3,
      totalPriceCents: 7500,
      status: 'confirmed',
      cancelledAt: null,
    });
    expect(typeof res.body.id).toBe('string');
    expect(typeof res.body.createdAt).toBe('string');

    const evt = await prisma.event.findUnique({ where: { id: 'e1' } });
    expect(evt!.seatsAvailable).toBe(7);
  });

  it('rejects booking without a token (401)', async () => {
    await seedEvent('e1', FUTURE, 10);
    const res = await request(app.getHttpServer())
      .post('/api/events/e1/book')
      .send({ tickets: 1 })
      .expect(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects booking more tickets than available (409 INSUFFICIENT_SEATS)', async () => {
    await seedUser('u1', 'u1@example.com', 'secret12');
    await seedEvent('e1', FUTURE, 2);
    const token = await login('u1@example.com', 'secret12');

    const res = await request(app.getHttpServer())
      .post('/api/events/e1/book')
      .set('Authorization', `Bearer ${token}`)
      .send({ tickets: 5 })
      .expect(409);

    expect(res.body.error.code).toBe('INSUFFICIENT_SEATS');
  });

  it('rejects booking an event that has already started (422 EVENT_ALREADY_STARTED)', async () => {
    await seedUser('u1', 'u1@example.com', 'secret12');
    await seedEvent('e1', PAST, 10);
    const token = await login('u1@example.com', 'secret12');

    const res = await request(app.getHttpServer())
      .post('/api/events/e1/book')
      .set('Authorization', `Bearer ${token}`)
      .send({ tickets: 1 })
      .expect(422);

    expect(res.body.error.code).toBe('EVENT_ALREADY_STARTED');
  });

  it('GET /api/bookings/me returns only the caller bookings', async () => {
    await seedUser('u1', 'u1@example.com', 'secret12');
    await seedUser('u2', 'u2@example.com', 'secret12');
    await seedEvent('e1', FUTURE, 10);
    const t1 = await login('u1@example.com', 'secret12');
    const t2 = await login('u2@example.com', 'secret12');

    await request(app.getHttpServer())
      .post('/api/events/e1/book')
      .set('Authorization', `Bearer ${t1}`)
      .send({ tickets: 2 })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/events/e1/book')
      .set('Authorization', `Bearer ${t2}`)
      .send({ tickets: 1 })
      .expect(201);

    const res = await request(app.getHttpServer())
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${t1}`)
      .expect(200);

    expect(res.body).toHaveLength(1);
    expect(res.body[0].tickets).toBe(2);
    expect(res.body[0].eventId).toBe('e1');
  });

  it('forbids cancelling another user booking (403 FORBIDDEN)', async () => {
    await seedUser('u1', 'u1@example.com', 'secret12');
    await seedUser('u2', 'u2@example.com', 'secret12');
    await seedEvent('e1', FUTURE, 10);
    const t1 = await login('u1@example.com', 'secret12');
    const t2 = await login('u2@example.com', 'secret12');

    const created = await request(app.getHttpServer())
      .post('/api/events/e1/book')
      .set('Authorization', `Bearer ${t1}`)
      .send({ tickets: 2 })
      .expect(201);

    const res = await request(app.getHttpServer())
      .post(`/api/bookings/${created.body.id}/cancel`)
      .set('Authorization', `Bearer ${t2}`)
      .expect(403);

    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('allows owner to cancel booking (200) and returns seats, rejects double cancel (409)', async () => {
    await seedUser('u1', 'u1@example.com', 'secret12');
    await seedEvent('e1', FUTURE, 10);
    const t1 = await login('u1@example.com', 'secret12');

    const created = await request(app.getHttpServer())
      .post('/api/events/e1/book')
      .set('Authorization', `Bearer ${t1}`)
      .send({ tickets: 3 })
      .expect(201);

    const cancelled = await request(app.getHttpServer())
      .post(`/api/bookings/${created.body.id}/cancel`)
      .set('Authorization', `Bearer ${t1}`)
      .expect(200);

    expect(cancelled.body.status).toBe('cancelled');
    expect(cancelled.body.cancelledAt).not.toBeNull();

    const evt = await prisma.event.findUnique({ where: { id: 'e1' } });
    expect(evt!.seatsAvailable).toBe(10);

    const dbl = await request(app.getHttpServer())
      .post(`/api/bookings/${created.body.id}/cancel`)
      .set('Authorization', `Bearer ${t1}`)
      .expect(409);

    expect(dbl.body.error.code).toBe('BOOKING_ALREADY_CANCELLED');
  });
});
