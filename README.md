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

## Test Report

## Screenshots
