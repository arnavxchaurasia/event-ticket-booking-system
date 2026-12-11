# ADR-002: Rich domain model, value objects, and the Dependency Rule

**Status:** Accepted · 2026-12-11

## Context

Event ticket booking has strict invariants: money must never use floating-point
arithmetic, ticket quantities must be positive safe integers, `seats_available`
must never go negative or exceed `seats_total`, and cancellation after an event
starts or double-cancellation must be rejected. Putting these rules in NestJS
controllers or Prisma services couples business logic to HTTP/ORM details and
slows down unit testing.

## Decision

We follow **Hexagonal Architecture (Ports & Adapters)** with a strict **Dependency Rule**
(`interface → application → domain`):

- **`src/domain/` is pure TypeScript:** zero `@nestjs/*`, `@prisma/*`, or `argon2`
  imports.
- **Value objects (`Money`, `TicketQuantity`, `EventCode`, `Email`)** validate on
  construction via static factories (`of`, `fromCents`) and are immutable. Money is
  represented exclusively as integer cents (`Number.isSafeInteger`).
- **Entities (`Event`, `Booking`, `User`)** have private constructors, read-only
  getters, and state-mutating methods (`Event.bookSeats`, `Event.releaseSeats`,
  `Event.addSeats`, `Booking.cancel`) that enforce invariants directly.
- **Ports (`EventRepository`, `BookingRepository`, `UserRepository`, `Clock`,
  `PasswordHasher`, `TokenSigner`, `IdGenerator`)** are TypeScript interfaces in
  `src/domain/ports/`. Application services never call `new Date()` — they depend on
  the injected `Clock` port.

## Consequences

- **Positive:** 84 unit tests run in ~1s with zero database or NestJS container
  bootstrapping. Invariants cannot be bypassed by controllers.
- **Negative:** Infrastructure repositories must map between Prisma rows and domain
  entities (`toDomainEvent`, `toDomainBooking`, `toDomainUser`) and be wired via
  explicit Nest factory providers (see [ADR-001](./ADR-001-seat-concurrency.md) for
  how atomic DB writes complement entity invariants).

## Alternatives

- **Anemic domain + Prisma-in-services:** Faster initial wiring, but scatters
  validation across DTOs and services and requires a database for every business-rule test.
- **Active Record entities:** Couples domain objects directly to the ORM lifecycle.
