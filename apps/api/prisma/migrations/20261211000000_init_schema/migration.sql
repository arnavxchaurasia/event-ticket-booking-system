-- Init schema (hand-authored; Docker unavailable so `prisma migrate dev` could not run)
-- Creates users, events, bookings with enums, snake_case columns, UUID PKs,
-- integer-cents money, timestamptz times, indexes, and CHECK constraints.

-- Enums
CREATE TYPE "UserRole" AS ENUM ('user', 'admin');
CREATE TYPE "EventCategory" AS ENUM ('concert', 'conference', 'sports', 'theatre', 'other');
CREATE TYPE "BookingStatus" AS ENUM ('confirmed', 'cancelled');

CREATE TABLE "users" (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email        text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role         "UserRole" NOT NULL DEFAULT 'user',
  created_at   timestamptz(3) NOT NULL DEFAULT now()
);

CREATE TABLE "events" (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_code       text NOT NULL UNIQUE,
  name             text NOT NULL,
  venue            text NOT NULL,
  category         "EventCategory" NOT NULL,
  starts_at        timestamptz(3) NOT NULL,
  ticket_price_cents integer NOT NULL,
  seats_available  integer NOT NULL,
  seats_total      integer NOT NULL,
  created_at       timestamptz(3) NOT NULL DEFAULT now(),
  updated_at       timestamptz(3) NOT NULL DEFAULT now()
);

CREATE TABLE "bookings" (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL,
  event_id        uuid NOT NULL,
  tickets         integer NOT NULL,
  total_price_cents integer NOT NULL,
  status          "BookingStatus" NOT NULL DEFAULT 'confirmed',
  created_at      timestamptz(3) NOT NULL DEFAULT now(),
  cancelled_at    timestamptz(3),

  CONSTRAINT "bookings_user_id_fkey" FOREIGN KEY (user_id) REFERENCES "users"(id) ON DELETE RESTRICT,
  CONSTRAINT "bookings_event_id_fkey" FOREIGN KEY (event_id) REFERENCES "events"(id) ON DELETE RESTRICT
);

-- Indexes
CREATE INDEX "idx_events_category" ON "events"("category");
CREATE INDEX "idx_events_starts_at" ON "events"("starts_at");
CREATE INDEX "idx_events_ticket_price_cents" ON "events"("ticket_price_cents");
CREATE INDEX "idx_events_category_starts_at" ON "events"("category", "starts_at");
CREATE INDEX "idx_bookings_user_id" ON "bookings"("user_id");
CREATE INDEX "idx_bookings_event_id" ON "bookings"("event_id");

-- CHECK constraints (defense-in-depth; WO-020)
ALTER TABLE "events" ADD CONSTRAINT "events_seats_available_non_negative" CHECK ("seats_available" >= 0);
ALTER TABLE "events" ADD CONSTRAINT "events_seats_within_total" CHECK ("seats_available" <= "seats_total");
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tickets_positive" CHECK ("tickets" >= 1);
