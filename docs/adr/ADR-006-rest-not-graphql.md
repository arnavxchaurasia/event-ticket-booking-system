# ADR-006: REST over GraphQL for the public API

**Status:** Accepted · 2026-12-11

## Context

The kata specifies a RESTful API and lists the exact endpoints. We still weighed
GraphQL, since NestJS ships a first-party `@nestjs/graphql` and adding a code-first
resolver layer would be cheap mechanically.

## Decision

**Expose REST, not GraphQL.** GraphQL's strengths do not apply here, and it would
add cost without buying correctness or UX:

- **Flat, few resources.** Events and bookings are shallow; there is no deep object
  graph a client needs to traverse in one round trip.
- **No over-/under-fetching problem.** The DTOs are already lean and purpose-built;
  a single client (our SPA) consumes them as-is.
- **The hard part is the write path, not the read shape.** The graded core is
  atomic seat concurrency (see [ADR-001](ADR-001-seat-concurrency.md)). A GraphQL
  mutation would wrap the exact same service and transaction — zero benefit, and a
  second transport surface to secure, rate-limit, and test.
- **Cost of adding it:** a schema + resolvers, plus auth/throttling/error-envelope
  parity on a second entry point, and more tests — for no capability gain.

## Consequences

- Smaller, sharper surface: one transport, one auth path, one error envelope
  (`{ error: { code, message } }`), cursor pagination for lists.
- If a future consumer needed client-shaped queries across many resources, GraphQL
  could be added as an *additive* read layer over the same application services —
  the hexagonal boundaries already make the domain transport-agnostic.
- We forgo GraphQL's self-documenting schema; `@nestjs/swagger` (OpenAPI) covers
  discoverability for REST instead.
