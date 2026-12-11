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
import { EventHasBookingsError } from '../../src/domain/errors/event-has-bookings.error.js';

/**
 * RED integration spec authored by the orchestrator (Claude). DO NOT MODIFY.
 *
 * The admin write-paths (addSeats, updateEvent, deleteEvent) must respect the
 * same concurrency discipline as the booking path. The booking/cancel paths use
 * a single atomic conditional UPDATE; the admin paths historically did a
 * read-modify-write of the WHOLE row, which loses the seat counter under
 * contention, and deleted rows without translating the FK violation.
 *
 * These three cases pin down:
 *   1. addSeats is an atomic delta  — concurrent adds never lose each other.
 *   2. updateEvent never writes the seat counters — a stale admin edit cannot
 *      clobber seats a concurrent booking just decremented.
 *   3. deleting an event that still has booking rows surfaces a domain error
 *      (EventHasBookingsError → 409), never a raw FK violation (→ 500).
 */
const FUTURE = new Date('2030-01-01T00:00:00.000Z');
const BORN = new Date('2026-06-01T00:00:00.000Z');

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
      createdAt: BORN,
      updatedAt: BORN,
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
    createdAt: BORN,
  });
}

describe('Admin addSeats concurrency (integration) — no lost updates', () => {
  it('three concurrent addSeats racing 15 bookings: totals are never lost', async () => {
    await seedEvent('evt', 20);

    const ops: Array<() => Promise<unknown>> = [
      () => events.addSeats('evt', 10),
      () => events.addSeats('evt', 10),
      () => events.addSeats('evt', 10),
      ...Array.from({ length: 15 }, (_, i) => () =>
        bookings.createWithSeatDecrement(oneTicketBooking(`b-${i}`, 'evt')),
      ),
    ];
    await Promise.allSettled(ops.map((f) => f()));

    const event = await events.findById('evt');
    const confirmed = await prisma.booking.count({
      where: { eventId: 'evt', status: 'confirmed' },
    });

    // 20 original + 3×10 added — a read-modify-write loses some of these.
    expect(event!.seatsTotal).toBe(50);
    // The core invariant: available = total − seats actually sold.
    expect(event!.seatsAvailable).toBe(50 - confirmed);
  });
});

describe('Admin updateEvent concurrency (integration) — no seat clobber', () => {
  it('a stale metadata edit does not overwrite the live seat counters', async () => {
    await seedEvent('evt', 10);
    await bookings.createWithSeatDecrement(oneTicketBooking('b1', 'evt')); // seats_available: 10 → 9

    // An admin edit built from an EARLIER read still believes availability is 10.
    const staleEdit = Event.rehydrate({
      id: 'evt',
      eventCode: EventCode.of('EVT-evt'),
      name: 'Renamed Show',
      venue: 'Arena',
      category: 'concert',
      startsAt: FUTURE,
      price: Money.fromCents(1000),
      seatsTotal: 10,
      seatsAvailable: 10, // STALE — the DB is already at 9
      createdAt: BORN,
      updatedAt: new Date('2026-06-02T00:00:00.000Z'),
    });
    await events.update(staleEdit);

    const event = await events.findById('evt');
    expect(event!.name).toBe('Renamed Show'); // metadata is applied
    expect(event!.seatsAvailable).toBe(9); // NOT clobbered back to 10
    expect(event!.seatsTotal).toBe(10);
  });
});

describe('Admin deleteEvent (integration) — clean error, never a 500', () => {
  it('rejects deletion of an event that still has booking rows (even cancelled)', async () => {
    await seedEvent('evt', 10);
    await bookings.createWithSeatDecrement(oneTicketBooking('b1', 'evt'));
    const confirmed = (await bookings.findById('b1'))!;
    await bookings.cancelConfirmed(confirmed); // cancelled, but the row still references the event

    await expect(events.delete('evt')).rejects.toBeInstanceOf(EventHasBookingsError);
    expect(await events.findById('evt')).not.toBeNull(); // the event survives
  });
});
