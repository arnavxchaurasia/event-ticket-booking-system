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
import { PrismaBookingRepository } from '../../src/infrastructure/persistence/prisma-booking.repository.js';
import { Booking } from '../../src/domain/entities/booking.js';
import { Money } from '../../src/domain/value-objects/money.js';
import { TicketQuantity } from '../../src/domain/value-objects/ticket-quantity.js';
import { FixedClock } from '../../src/domain/ports/fixed-clock.js';

/**
 * RED integration spec authored by the orchestrator (Claude). DO NOT MODIFY.
 * Runs against a real Postgres (Testcontainers). Verifies the Booking <-> row
 * mapper round-trips correctly and that loaded entities are real domain
 * objects that still enforce their invariants.
 *
 * Requires: migrations applied to the container (see postgres.global.ts update
 * in the Phase 2 WO) so the `users`, `events`, `bookings` tables exist.
 */
const FUTURE = new Date('2030-01-01T12:00:00.000Z');
const clock = new FixedClock(new Date('2026-06-01T00:00:00.000Z'));

let prisma: PrismaClient;
let repo: PrismaBookingRepository;

beforeAll(() => {
  prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: inject('databaseUrl') }),
  });
  repo = new PrismaBookingRepository(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  // Clean slate between tests. bookings first (FK), then events/users.
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "bookings", "events", "users" CASCADE',
  );
});

async function seedUser(id: string = 'user-1') {
  await prisma.$executeRawUnsafe(
    `INSERT INTO "users" (id, email, password_hash, role, created_at)
     VALUES ('${id}', 'user${id}@example.com', 'hash', 'user', now())`,
  );
}

async function seedEvent(id: string = 'evt-1') {
  await prisma.$executeRawUnsafe(
    `INSERT INTO "events" (id, event_code, name, venue, category, starts_at,
       ticket_price_cents, seats_available, seats_total, created_at, updated_at)
     VALUES ('${id}', 'ROCK-2026', 'Rock Night', 'Arena Hall', 'concert',
       now(), 4999, 100, 100, now(), now())`,
  );
}

function sampleBooking(overrides: { id?: string; userId?: string; eventId?: string; tickets?: number } = {}) {
  return Booking.create({
    id: overrides.id ?? 'bkg-1',
    userId: overrides.userId ?? 'user-1',
    eventId: overrides.eventId ?? 'evt-1',
    tickets: TicketQuantity.of(overrides.tickets ?? 2),
    unitPrice: Money.fromCents(4999),
    createdAt: new Date('2026-06-01T00:00:00.000Z'),
  });
}

describe('PrismaBookingRepository (integration)', () => {
  it('persists a booking and loads it back with all fields intact', async () => {
    await seedUser();
    await seedEvent();
    await repo.create(sampleBooking());

    const loaded = await repo.findById('bkg-1');
    expect(loaded).not.toBeNull();
    expect(loaded!.id).toBe('bkg-1');
    expect(loaded!.userId).toBe('user-1');
    expect(loaded!.eventId).toBe('evt-1');
    expect(loaded!.tickets.value).toBe(2);
    expect(loaded!.totalPrice.toCents()).toBe(9998);
    expect(loaded!.status).toBe('confirmed');
    expect(loaded!.cancelledAt).toBeNull();
  });

  it('finds only the caller user bookings', async () => {
    await seedUser('user-1');
    await seedUser('user-2');
    await seedEvent();
    await repo.create(sampleBooking({ userId: 'user-1' }));
    await repo.create(sampleBooking({ id: 'bkg-2', userId: 'user-2' }));

    const mine = await repo.findByUser('user-1');
    expect(mine.length).toBe(1);
    expect(mine[0]!.id).toBe('bkg-1');
  });

  it('returns a real Booking that still enforces its invariants', async () => {
    await seedUser();
    await seedEvent();
    await repo.create(sampleBooking());
    const loaded = await repo.findById('bkg-1');

    loaded!.cancel(clock, FUTURE);
    expect(loaded!.status).toBe('cancelled');
    expect(loaded!.cancelledAt).not.toBeNull();
  });

  it('returns null when nothing matches', async () => {
    expect(await repo.findById('missing')).toBeNull();
    expect(await repo.findByUser('nobody')).toEqual([]);
  });
});
