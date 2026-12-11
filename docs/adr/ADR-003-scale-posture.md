# ADR-003: Scale posture (documented-and-rejected for v1)

**Status:** Accepted · 2026-12-11

## Context

For a single-region assessment kata, over-engineering distributed caches, message
queues, or sharding adds operational complexity and subtle consistency bugs (especially
around seat counts — see [ADR-001](./ADR-001-seat-concurrency.md)). At the same time,
we should document concrete thresholds for when and how the system would evolve at
10× / 100× load.

## Decision

Keep v1 simple and strongly consistent on a single PostgreSQL 16 primary + stateless
NestJS API, with:

- **Today:** `@nestjs/throttler` rate limiting (`100 req / 60s` global; `10 req / 60s`
  on auth endpoints), `pg_trgm` GIN indexes on `events.name` and `events.venue`, and
  keyset cursor pagination (`ORDER BY starts_at ASC, id ASC`).
- **At 10× read traffic (> ~1,000 req/s on catalog):** Add a read replica for
  `GET /api/events` and `GET /api/events/search`, plus short-TTL Redis caching (5–15s)
  for event metadata **but never for `seatsAvailable` during booking** — seat
  decrements always hit the primary via the atomic conditional `UPDATE`. Serve the
  static Vite frontend (`apps/web/dist`) from a CDN/edge.
- **At 100× write/storage growth (> ~50M bookings or > ~5,000 bookings/s):**
  1. Partition `events` and `bookings` by `starts_at` / `created_at` month ranges so
     upcoming queries stay in hot partitions.
  2. Shard by `event_id` (consistent hashing) so all bookings and seat updates for a
     single hot event stay co-located on one shard, preserving single-row atomic `UPDATE`.

## Consequences

- **Positive:** Zero cache-invalidation bugs on seat counts; zero eventual-consistency
  oversell windows; minimal infrastructure footprint.
- **Negative:** A single Postgres primary is the write bottleneck until partitioning
  or `event_id` sharding is introduced.

## Alternatives

- **Redis seat-counter / hold queue:** Higher peak burst throughput, but introduces
  hold-expiration reconciliation, split-brain risk between Redis and Postgres, and
  unnecessary complexity for v1.
