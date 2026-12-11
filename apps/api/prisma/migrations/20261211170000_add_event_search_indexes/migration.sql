CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS events_name_trgm ON "events" USING gin ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS events_venue_trgm ON "events" USING gin ("venue" gin_trgm_ops);
