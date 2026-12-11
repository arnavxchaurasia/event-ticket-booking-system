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
import { PrismaEventRepository } from '../../src/infrastructure/persistence/prisma-event.repository.js';
import { Event } from '../../src/domain/entities/event.js';
import { Booking } from '../../src/domain/entities/booking.js';
import { Money } from '../../src/domain/value-objects/money.js';
import { EventCode } from '../../src/domain/value-objects/event-code.js';
import { TicketQuantity } from '../../src/domain/value-objects/ticket-quantity.js';
import { InsufficientSeatsError } from '../../src/domain/errors/insufficient-seats.error.js';
import { BookingAlreadyCancelledError } from '../../src/domain/errors/booking-already-cancelled.error.js';

/**
 * RED integration spec authored by the orchestrator (Claude). DO NOT MODIFY.
 * THE MONEY SHOT — proves no oversell under contention, against a real Postgres.
 *
 * The guard under test is a single atomic conditional UPDATE:
 *   UPDATE events SET seats_available = seats_available - :n
 *    WHERE id = :id AND seats_available >= :n          -- 0 rows ⇒ reject
 * ...and the booking INSERT, both inside ONE transaction. No holds, no queue,
 * no app-level lock. Postgres row locks serialize the concurrent UPDATEs, so
 * exactly `seats` of N racers win and the rest see 0 affected rows and reject.
 *
 * NOTE: fileParallelism is off for the integration project (one container),
 * but these promises race WITHIN the process against the real DB — that is the
 * contention we care about.
 */
const FUTURE = new Date('2030-01-01T00:00:00.000Z');

let prisma: PrismaClient;
let bookings: PrismaBookingRepository;
let events: PrismaEventRepository;

beforeAll(() => {
  prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: inject('databaseUrl') }),
  });
  bookings = new PrismaBookingRepository(prisma);
  events = new PrismaEventRepository(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "bookings", "events", "users" CASCADE');
  await prisma.user.create({
    data: { id: 'buyer', email: 'buyer@test.com', passwordHash: 'x', role: 'user', createdAt: FUTURE },
  });
});

async function seedEvent(id: string, seatsTotal: number): Promise<void> {
  await events.create(
    Event.create({
      id,
      eventCode: EventCode.of(`EVT-${id}`),
      name: 'Hot Show',
      venue: 'Arena',
      category: 'concert',
      startsAt: FUTURE,
      price: Money.fromCents(1000),
      seatsTotal,
      createdAt: new Date('2026-06-01T00:00:00.000Z'),
      updatedAt: new Date('2026-06-01T00:00:00.000Z'),
    }),
  );
}

function oneTicketBooking(id: string, eventId: string): Booking {
  return Booking.create({
    id,
    userId: 'buyer',
    eventId,
    tickets: TicketQuantity.of(1),
    unitPrice: Money.fromCents(1000),
    createdAt: new Date('2026-06-01T00:00:00.000Z'),
  });
}

describe('Booking concurrency (integration) — no oversell', () => {
  it('20 concurrent single-seat bookings on a 10-seat event: exactly 10 succeed', async () => {
    await seedEvent('evt', 10);

    const attempts = Array.from({ length: 20 }, (_, i) =>
      bookings.createWithSeatDecrement(oneTicketBooking(`bkg-${i}`, 'evt')),
    );
    const results = await Promise.allSettled(attempts);

    const succeeded = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r) => r.status === 'rejected');
    expect(succeeded).toHaveLength(10);
    expect(failed).toHaveLength(10);
    // every failure is the domain error, not some incidental crash
    for (const f of failed as PromiseRejectedResult[]) {
      expect(f.reason).toBeInstanceOf(InsufficientSeatsError);
    }

    const event = await events.findById('evt');
    expect(event!.seatsAvailable).toBe(0);
    const confirmed = await prisma.booking.count({ where: { eventId: 'evt', status: 'confirmed' } });
    expect(confirmed).toBe(10);
  });

  it('a rejected booking leaves seats and bookings untouched (no partial write)', async () => {
    await seedEvent('evt', 1);
    await bookings.createWithSeatDecrement(oneTicketBooking('b1', 'evt')); // takes the last seat

    await expect(
      bookings.createWithSeatDecrement(oneTicketBooking('b2', 'evt')),
    ).rejects.toBeInstanceOf(InsufficientSeatsError);

    const event = await events.findById('evt');
    expect(event!.seatsAvailable).toBe(0);
    expect(await prisma.booking.count({ where: { eventId: 'evt' } })).toBe(1); // b2 not inserted
  });

  it('a multi-seat booking that exceeds availability is rejected atomically', async () => {
    await seedEvent('evt', 5);
    const tooMany = Booking.create({
      id: 'big', userId: 'buyer', eventId: 'evt',
      tickets: TicketQuantity.of(6), unitPrice: Money.fromCents(1000),
      createdAt: new Date('2026-06-01T00:00:00.000Z'),
    });
    await expect(bookings.createWithSeatDecrement(tooMany)).rejects.toBeInstanceOf(
      InsufficientSeatsError,
    );
    const event = await events.findById('evt');
    expect(event!.seatsAvailable).toBe(5); // unchanged
  });
});

describe('Cancel concurrency (integration) — seats returned exactly once', () => {
  it('two concurrent cancels of the same booking: one wins, seats returned once', async () => {
    await seedEvent('evt', 10);
    const booking = oneTicketBooking('bkg', 'evt');
    await bookings.createWithSeatDecrement(booking); // seats now 9
    const confirmed = (await bookings.findById('bkg'))!;

    const [r1, r2] = await Promise.allSettled([
      bookings.cancelConfirmed(confirmed),
      bookings.cancelConfirmed(confirmed),
    ]);

    const outcomes = [r1, r2];
    expect(outcomes.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const losers = outcomes.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    expect(losers).toHaveLength(1);
    expect(losers[0]!.reason).toBeInstanceOf(BookingAlreadyCancelledError);

    const event = await events.findById('evt');
    expect(event!.seatsAvailable).toBe(10); // returned exactly once, not 11
    const stored = await bookings.findById('bkg');
    expect(stored!.status).toBe('cancelled');
  });
});
