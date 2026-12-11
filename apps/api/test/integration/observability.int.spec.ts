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
import { Writable } from 'node:stream';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PARAMS_PROVIDER_TOKEN } from 'nestjs-pino';
import request from 'supertest';
import { AppModule } from '../../src/app.module.js';
import { DomainExceptionFilter } from '../../src/interface/http/filters/domain-exception-filter.js';
import { createPinoHttpOptions } from '../../src/infrastructure/observability/pino.config.js';

describe('Observability (WO-063 integration)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  const logLines: string[] = [];

  beforeAll(async () => {
    process.env.DATABASE_URL = inject('databaseUrl');
    process.env.JWT_SECRET = 'test-secret';

    const sink = new Writable({
      write(chunk, _encoding, callback) {
        logLines.push(chunk.toString());
        callback();
      },
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PARAMS_PROVIDER_TOKEN)
      .useValue({ pinoHttp: createPinoHttpOptions(sink) })
      .compile();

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
    logLines.length = 0;
    await prisma.$executeRawUnsafe('TRUNCATE TABLE "bookings", "events", "users" CASCADE');
  });

  it('GET /api/health returns 200 { status: "ok" } without auth', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('logs structured JSON with request id and redacts passwords and authorization tokens', async () => {
    const password = 'super-secret-password-99';
    const passwordHash = await argon2.hash(password);
    await prisma.user.create({
      data: { id: 'u-obs', email: 'obs@example.com', passwordHash, role: 'user' },
    });

    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('x-request-id', 'req-trace-123')
      .send({ email: 'obs@example.com', password })
      .expect(200);

    const token = loginRes.body.accessToken as string;

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .set('x-request-id', 'req-trace-456')
      .expect(200);

    const joined = logLines.join('\n');
    expect(joined).not.toContain(password);
    expect(joined).not.toContain(token);
    expect(joined).not.toContain(passwordHash);

    const parsed = logLines
      .flatMap((chunk) => chunk.trim().split('\n'))
      .filter((line) => line.startsWith('{'))
      .map((line) => JSON.parse(line) as Record<string, unknown>);

    expect(parsed.some((entry) => (entry.req as { id?: string } | undefined)?.id === 'req-trace-123')).toBe(true);
    expect(parsed.some((entry) => (entry.req as { id?: string } | undefined)?.id === 'req-trace-456')).toBe(true);
  });
});
