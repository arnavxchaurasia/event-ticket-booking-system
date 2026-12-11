# WO-003 (DETAILED) — Test harness: Vitest unit + Testcontainers integration

> **For the builder.** Do ONLY this WO. Read `docs/HANDOFF.md` first. Test runner is **Vitest** (locked in `docs/API-CONTRACT.md`), the project is **ESM**. **Prerequisite:** WO-002 + WO-002-FIX done, Docker Desktop running.

## Goal
Two test lanes that both work:
1. **Unit** — fast, no database, for domain/application logic.
2. **Integration** — runs against a **real PostgreSQL** spun up by Testcontainers, with **no file parallelism** (all integration files share ONE container safely).

No business logic in this WO — just the harness + a smoke test in each lane proving it works. (Prisma models don't exist yet — that's WO-020 — so the integration smoke test uses a raw `pg` client, not Prisma.)

## Install dependencies
```
cd apps/api
npm install -D @testcontainers/postgresql
npm install pg
npm install -D @types/pg
```
(Vitest is already installed from WO-002.)

## Files to create (copy exactly)

### 1. `apps/api/vitest.config.ts` — UNIT lane (replace existing if present)
```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    exclude: ['**/node_modules/**', '**/*.int.spec.ts'],
  },
});
```

### 2. `apps/api/vitest.config.integration.ts` — INTEGRATION lane
```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['test/**/*.int.spec.ts'],
    fileParallelism: false,            // one shared Postgres container — never run files in parallel
    globalSetup: ['./test/setup/postgres.global.ts'],
    testTimeout: 60000,                // container + queries can be slow
    hookTimeout: 120000,               // container startup
  },
});
```
(If the WO-002 scaffold left a `vitest.config.e2e.ts`, delete it — we standardize on these two configs.)

### 3. `apps/api/test/setup/postgres.global.ts` — starts ONE container for all integration tests
```ts
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import type { GlobalSetupContext } from 'vitest/node';

let container: StartedPostgreSqlContainer;

export async function setup({ provide }: GlobalSetupContext) {
  container = await new PostgreSqlContainer('postgres:16').start();
  const uri = container.getConnectionUri();
  // Pass to tests via inject('databaseUrl'); also set env for Prisma-based tests later.
  provide('databaseUrl', uri);
  process.env.DATABASE_URL = uri;
}

export async function teardown() {
  await container?.stop();
}
```

### 4. `apps/api/test/setup/vitest.d.ts` — types for inject('databaseUrl')
```ts
import 'vitest';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}
```

### 5. `apps/api/src/sanity.spec.ts` — UNIT smoke test
```ts
import { describe, it, expect } from 'vitest';

describe('unit harness', () => {
  it('runs unit tests without a database', () => {
    expect(1 + 1).toBe(2);
  });
});
```

### 6. `apps/api/test/db.int.spec.ts` — INTEGRATION smoke test (real Postgres)
```ts
import { inject, describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Client } from 'pg';

describe('database (integration)', () => {
  let client: Client;

  beforeAll(async () => {
    client = new Client({ connectionString: inject('databaseUrl') });
    await client.connect();
  });

  afterAll(async () => {
    await client.end();
  });

  it('connects to a real Postgres container and runs a query', async () => {
    const result = await client.query('SELECT 1 as value');
    expect(result.rows[0].value).toBe(1);
  });
});
```

## Update `apps/api/package.json` scripts
Set these (keep the others):
```
"test": "vitest run --config ./vitest.config.ts",
"test:watch": "vitest --config ./vitest.config.ts",
"test:int": "vitest run --config ./vitest.config.integration.ts",
"test:all": "npm run test && npm run test:int"
```
Remove any leftover `test:e2e` that points at a deleted e2e config.

## Verify (acceptance)
- [ ] Docker is running.
- [ ] `npm run test` → unit smoke passes, **fast**, no container is started.
- [ ] `npm run test:int` → logs show a Postgres container starting, the `SELECT 1` test passes, container is stopped at the end.
- [ ] `npm run typecheck` clean (the `inject('databaseUrl')` type resolves via vitest.d.ts).
- [ ] Integration lane uses `fileParallelism: false` (confirm in config).

## Commit (co-author trailer required)
Harness setup — normal commit (the smoke tests are the proof it works):
```
test(harness): add Vitest unit + Testcontainers integration lanes

Two lanes: fast unit tests (no DB) and integration tests against a real
Postgres via Testcontainers, sharing one container with file parallelism
off. Smoke test in each lane proves the wiring.

Co-authored-by: <tool you used> <AI@users.noreply.github.com>
```

## Report back
1. Commit hash + message.
2. Output of `npm run test` and `npm run test:int` (show the pass lines + container start/stop).
3. Any deviation.

## Do NOT (scope guard)
- Do NOT add Prisma models or migrations (WO-020).
- Do NOT write any domain/auth/event/booking code.
- Do NOT touch CI (that's WO-004).
- Keep using `pg` raw client for the integration smoke — Prisma-based integration helpers come when models exist (WO-021).

---
### Why these choices (for your understanding, not action)
- **One shared container + no file parallelism:** starting a Postgres container per test file is slow and flaky. One container for the whole integration run is faster and is what the concurrency test (WO-051) needs — real row-locking only exists on real Postgres, never SQLite.
- **inject/provide:** Vitest runs `globalSetup` in a separate context; `provide`/`inject` is the supported way to pass the container's connection string into tests.
