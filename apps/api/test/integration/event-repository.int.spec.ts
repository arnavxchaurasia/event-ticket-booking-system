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
import { PrismaEventRepository } from '../../src/infrastructure/persistence/prisma-event.repository.js';
import { Event } from '../../src/domain/entities/event.js';
import { Money } from '../../src/domain/value-objects/money.js';
import { EventCode } from '../../src/domain/value-objects/event-code.js';
import { TicketQuantity } from '../../src/domain/value-objects/ticket-quantity.js';
import { FixedClock } from '../../src/domain/ports/fixed-clock.js';

/**
 * RED integration spec authored by the orchestrator (Claude). DO NOT MODIFY.
 * Runs against a real Postgres (Testcontainers). Verifies the Event <-> row
 * mapper round-trips correctly and that loaded entities are real domain
 * objects that still enforce their invariants.
 *
 * Requires: migrations applied to the container (see postgres.global.ts update
 * in the Phase 2 WO) so the `events` table exists.
 */
const FUTURE = new Date('2030-01-01T12:00:00.000Z');
const clock = new FixedClock(new Date('2026-06-01T00:00:00.000Z'));

let prisma: PrismaClient;
let repo: PrismaEventRepository;

beforeAll(() => {
  prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: inject('databaseUrl') }),
  });
  repo = new PrismaEventRepository(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  // Clean slate between tests. bookings first (FK), then events.
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "bookings", "events" CASCADE');
});

function sampleEvent(overrides: { id?: string; code?: string; seatsTotal?: number } = {}) {
  return Event.create({
    id: overrides.id ?? 'evt-1',
    eventCode: EventCode.of(overrides.code ?? 'ROCK-2026'),
    name: 'Rock Night',
    venue: 'Arena Hall',
    category: 'concert',
    startsAt: FUTURE,
    price: Money.fromCents(4999),
    seatsTotal: overrides.seatsTotal ?? 200,
    createdAt: new Date('2026-06-01T00:00:00.000Z'),
    updatedAt: new Date('2026-06-01T00:00:00.000Z'),
  });
}

describe('PrismaEventRepository (integration)', () => {
  it('persists an event and loads it back with all fields intact', async () => {
    await repo.create(sampleEvent());

    const loaded = await repo.findById('evt-1');
    expect(loaded).not.toBeNull();
    expect(loaded!.id).toBe('evt-1');
    expect(loaded!.eventCode.value).toBe('ROCK-2026');
    expect(loaded!.name).toBe('Rock Night');
    expect(loaded!.venue).toBe('Arena Hall');
    expect(loaded!.category).toBe('concert');
    expect(loaded!.startsAt.toISOString()).toBe(FUTURE.toISOString());
    expect(loaded!.price.toCents()).toBe(4999);
    expect(loaded!.seatsTotal).toBe(200);
    expect(loaded!.seatsAvailable).toBe(200);
  });

  it('returns a real Event that still enforces its invariants', async () => {
    await repo.create(sampleEvent({ seatsTotal: 5 }));
    const loaded = await repo.findById('evt-1');

    loaded!.bookSeats(TicketQuantity.of(5), clock);
    expect(loaded!.seatsAvailable).toBe(0);
    expect(loaded!.isSoldOut).toBe(true);
  });

  it('finds an event by its (normalized) event code', async () => {
    await repo.create(sampleEvent({ code: 'ROCK-2026' }));

    const found = await repo.findByEventCode(EventCode.of('rock-2026'));
    expect(found).not.toBeNull();
    expect(found!.eventCode.value).toBe('ROCK-2026');
  });

  it('returns null when nothing matches', async () => {
    expect(await repo.findById('missing')).toBeNull();
    expect(await repo.findByEventCode(EventCode.of('NOPE-1'))).toBeNull();
  });
});
