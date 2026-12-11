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
import type { EventCategory } from '../../src/domain/value-objects/event-category.js';

/**
 * RED integration spec authored by the orchestrator (Claude). DO NOT MODIFY.
 * WO-041 (listUpcoming) + WO-042 (search) against a real Postgres.
 *
 * Verifies: category / price-range / date-range filters, case-insensitive
 * substring (trigram-backed) name & venue search, keyset cursor pagination
 * (stable order by startsAt then id), and that listUpcoming hides past events.
 *
 * Requires the pg_trgm GIN indexes migration (see PHASE-4 WO). Pagination uses
 * an OPAQUE cursor: tests only feed back the nextCursor they receive, so the
 * repo is free to choose the encoding.
 */
const NOW = new Date('2026-06-01T00:00:00.000Z');
const d = (iso: string) => new Date(iso);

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
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "bookings", "events" CASCADE');
});

interface Seed {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  priceCents: number;
}

async function seed(s: Seed): Promise<void> {
  await repo.create(
    Event.create({
      id: s.id,
      eventCode: EventCode.of(s.code),
      name: s.name,
      venue: s.venue,
      category: s.category,
      startsAt: s.startsAt,
      price: Money.fromCents(s.priceCents),
      seatsTotal: 100,
      createdAt: NOW,
      updatedAt: NOW,
    }),
  );
}

// Six future events, deliberately in startsAt order A..F.
const CATALOG: Seed[] = [
  { id: 'A', code: 'A-1', name: 'Rock Night', venue: 'Arena', category: 'concert', startsAt: d('2027-01-01T00:00:00Z'), priceCents: 5000 },
  { id: 'B', code: 'B-1', name: 'Jazz Evening', venue: 'Blue Note', category: 'concert', startsAt: d('2027-02-01T00:00:00Z'), priceCents: 8000 },
  { id: 'C', code: 'C-1', name: 'Tech Conference', venue: 'Expo Center', category: 'conference', startsAt: d('2027-03-01T00:00:00Z'), priceCents: 15000 },
  { id: 'D', code: 'D-1', name: 'Soccer Final', venue: 'Stadium', category: 'sports', startsAt: d('2027-04-01T00:00:00Z'), priceCents: 3000 },
  { id: 'E', code: 'E-1', name: 'Rock Legends', venue: 'Arena', category: 'concert', startsAt: d('2027-05-01T00:00:00Z'), priceCents: 12000 },
  { id: 'F', code: 'F-1', name: 'Shakespeare Play', venue: 'Globe Theatre', category: 'theatre', startsAt: d('2027-06-01T00:00:00Z'), priceCents: 6000 },
];

async function seedCatalog(): Promise<void> {
  for (const s of CATALOG) await seed(s);
}

const ids = (page: { data: Event[] }) => page.data.map((e) => e.id);

describe('PrismaEventRepository.search (integration)', () => {
  beforeEach(seedCatalog);

  it('filters by category', async () => {
    const page = await repo.search({ category: 'concert' }, { limit: 20 });
    expect(ids(page).sort()).toEqual(['A', 'B', 'E']);
  });

  it('filters by price range (inclusive)', async () => {
    const page = await repo.search({ minPriceCents: 6000, maxPriceCents: 12000 }, { limit: 20 });
    expect(ids(page).sort()).toEqual(['B', 'E', 'F']);
  });

  it('filters by start-date range', async () => {
    const page = await repo.search(
      { startsAfter: d('2027-03-15T00:00:00Z'), startsBefore: d('2027-05-15T00:00:00Z') },
      { limit: 20 },
    );
    expect(ids(page)).toEqual(['D', 'E']); // already in startsAt order
  });

  it('matches a name substring case-insensitively', async () => {
    const lower = await repo.search({ name: 'rock' }, { limit: 20 });
    expect(ids(lower).sort()).toEqual(['A', 'E']);
    const upper = await repo.search({ name: 'ROCK' }, { limit: 20 });
    expect(ids(upper).sort()).toEqual(['A', 'E']);
  });

  it('matches a venue substring', async () => {
    const page = await repo.search({ venue: 'arena' }, { limit: 20 });
    expect(ids(page).sort()).toEqual(['A', 'E']);
  });

  it('combines filters (category AND name)', async () => {
    const page = await repo.search({ category: 'concert', name: 'rock' }, { limit: 20 });
    expect(ids(page).sort()).toEqual(['A', 'E']);
  });

  it('returns an empty page (and null cursor) when nothing matches', async () => {
    const page = await repo.search({ category: 'other' }, { limit: 20 });
    expect(page.data).toEqual([]);
    expect(page.nextCursor).toBeNull();
  });

  it('paginates with a stable keyset cursor, no overlap, no gaps', async () => {
    const page1 = await repo.search({}, { limit: 2 });
    expect(ids(page1)).toEqual(['A', 'B']);
    expect(page1.nextCursor).not.toBeNull();

    const page2 = await repo.search({}, { limit: 2, cursor: page1.nextCursor! });
    expect(ids(page2)).toEqual(['C', 'D']);

    const page3 = await repo.search({}, { limit: 2, cursor: page2.nextCursor! });
    expect(ids(page3)).toEqual(['E', 'F']);
    expect(page3.nextCursor).toBeNull(); // last page
  });
});

describe('PrismaEventRepository.listUpcoming (integration)', () => {
  it('returns only events starting at/after now, in chronological order', async () => {
    await seedCatalog();
    await seed({ id: 'G', code: 'G-1', name: 'Past Gig', venue: 'Old Hall', category: 'concert', startsAt: d('2026-01-01T00:00:00Z'), priceCents: 1000 });

    const page = await repo.listUpcoming({ now: NOW, limit: 20 });
    expect(ids(page)).toEqual(['A', 'B', 'C', 'D', 'E', 'F']); // G excluded, sorted
  });

  it('paginates upcoming events', async () => {
    await seedCatalog();
    const page1 = await repo.listUpcoming({ now: NOW, limit: 4 });
    expect(ids(page1)).toEqual(['A', 'B', 'C', 'D']);
    expect(page1.nextCursor).not.toBeNull();
    const page2 = await repo.listUpcoming({ now: NOW, limit: 4, cursor: page1.nextCursor! });
    expect(ids(page2)).toEqual(['E', 'F']);
    expect(page2.nextCursor).toBeNull();
  });
});
