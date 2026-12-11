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

describe('Events API (integration)', () => {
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

  async function login(email: string, password: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password });
    expect([200, 201]).toContain(res.status);
    return res.body.accessToken as string;
  }

  const validBody = () => ({
    eventCode: 'ROCK-2027',
    name: 'Rock Night',
    venue: 'Arena Hall',
    category: 'concert',
    startsAt: '2027-12-25T19:30:00.000Z',
    priceCents: 4999,
    seatsTotal: 200,
  });

  it('allows admin to create an event (201) with serialized contract shape', async () => {
    await seedUser('admin@example.com', 'secret12', 'admin');
    const token = await login('admin@example.com', 'secret12');

    const res = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validBody())
      .expect(201);

    expect(res.body).toMatchObject({
      eventCode: 'ROCK-2027',
      name: 'Rock Night',
      venue: 'Arena Hall',
      category: 'concert',
      startsAt: '2027-12-25T19:30:00.000Z',
      priceCents: 4999,
      seatsTotal: 200,
      seatsAvailable: 200,
    });
    expect(typeof res.body.id).toBe('string');
    expect(typeof res.body.createdAt).toBe('string');
    expect(res.body).not.toHaveProperty('ticketPriceCents');
  });

  it('rejects event creation by a normal user (403)', async () => {
    await seedUser('user@example.com', 'secret12', 'user');
    const token = await login('user@example.com', 'secret12');

    const res = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validBody())
      .expect(403);

    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('rejects anonymous event creation (401)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/events')
      .send(validBody())
      .expect(401);

    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects past startsAt on create (400 VALIDATION_ERROR)', async () => {
    await seedUser('admin@example.com', 'secret12', 'admin');
    const token = await login('admin@example.com', 'secret12');

    const res = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...validBody(), startsAt: '2020-01-01T00:00:00.000Z' })
      .expect(400);

    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects duplicate eventCode on create (409 EVENT_CODE_TAKEN)', async () => {
    await seedUser('admin@example.com', 'secret12', 'admin');
    const token = await login('admin@example.com', 'secret12');

    await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validBody())
      .expect(201);

    const res = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validBody())
      .expect(409);

    expect(res.body.error.code).toBe('EVENT_CODE_TAKEN');
  });

  it('allows public GET /api/events, GET /api/events/search, and GET /api/events/:id', async () => {
    await seedUser('admin@example.com', 'secret12', 'admin');
    const token = await login('admin@example.com', 'secret12');

    const created = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validBody())
      .expect(201);

    const listRes = await request(app.getHttpServer()).get('/api/events').expect(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.nextCursor).toBeNull();

    const searchRes = await request(app.getHttpServer())
      .get('/api/events/search?name=rock')
      .expect(200);
    expect(searchRes.body.data).toHaveLength(1);
    expect(searchRes.body.data[0].id).toBe(created.body.id);

    const byIdRes = await request(app.getHttpServer())
      .get(`/api/events/${created.body.id}`)
      .expect(200);
    expect(byIdRes.body.eventCode).toBe('ROCK-2027');

    const missingRes = await request(app.getHttpServer())
      .get('/api/events/nonexistent-id')
      .expect(404);
    expect(missingRes.body.error.code).toBe('EVENT_NOT_FOUND');
  });

  it('allows admin to update an event and add seats', async () => {
    await seedUser('admin@example.com', 'secret12', 'admin');
    const token = await login('admin@example.com', 'secret12');

    const created = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validBody())
      .expect(201);

    const updated = await request(app.getHttpServer())
      .put(`/api/events/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Rock Night II', priceCents: 6500 })
      .expect(200);
    expect(updated.body.name).toBe('Rock Night II');
    expect(updated.body.priceCents).toBe(6500);

    const withSeats = await request(app.getHttpServer())
      .post(`/api/events/${created.body.id}/add-seats`)
      .set('Authorization', `Bearer ${token}`)
      .send({ seats: 25 })
      .expect(200);
    expect(withSeats.body.seatsTotal).toBe(225);
    expect(withSeats.body.seatsAvailable).toBe(225);
  });

  it('refuses to delete an event that has a confirmed booking (409 EVENT_HAS_BOOKINGS)', async () => {
    const user = await seedUser('user@example.com', 'secret12', 'user');
    await seedUser('admin@example.com', 'secret12', 'admin');
    const token = await login('admin@example.com', 'secret12');

    const created = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validBody())
      .expect(201);

    await prisma.booking.create({
      data: {
        userId: user.id,
        eventId: created.body.id,
        tickets: 2,
        totalPriceCents: 9998,
        status: 'confirmed',
      },
    });

    const delRes = await request(app.getHttpServer())
      .delete(`/api/events/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(409);

    expect(delRes.body.error.code).toBe('EVENT_HAS_BOOKINGS');
  });

  it('allows admin to delete an event with no bookings (204)', async () => {
    await seedUser('admin@example.com', 'secret12', 'admin');
    const token = await login('admin@example.com', 'secret12');

    const created = await request(app.getHttpServer())
      .post('/api/events')
      .set('Authorization', `Bearer ${token}`)
      .send(validBody())
      .expect(201);

    await request(app.getHttpServer())
      .delete(`/api/events/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(204);
  });
});
