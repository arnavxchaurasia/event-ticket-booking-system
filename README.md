# Event Ticket Booking System

## Overview
Event Ticket Booking System — NestJS + TypeScript + PostgreSQL + Prisma backend with a React + Vite + Tailwind frontend. Built for an Incubyte TDD assessment with strict Red-Green-Refactor discipline and a pure domain layer.

## Setup
### Prerequisites
- Node.js 20 LTS
- Docker + Docker Compose

### Backend
```bash
cd apps/api
cp ../.env.example .env
npm install
docker compose up -d   # from repo root
npm run prisma:migrate
npm run start:dev
```

### Frontend
```bash
cd apps/web
npm install
npm run dev
```

### Seed admin
```bash
cd apps/api
npm run prisma:seed
```

## My AI Usage

## Design Decisions & Assumptions
- **Event search (`pg_trgm`):** `name` and `venue` use PostgreSQL `pg_trgm` GIN indexes (`events_name_trgm`, `events_venue_trgm` in migration `20261211170000_add_event_search_indexes`). Verified with `EXPLAIN` (`SET enable_seqscan = off; EXPLAIN SELECT id, name FROM events WHERE name ILIKE '%rock%'` → `Bitmap Index Scan on events_name_trgm`).

## Test Report

## Screenshots
