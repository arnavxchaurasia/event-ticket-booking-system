# WO-010 (DETAILED) — `Money` value object (🔴 tests pre-written by orchestrator)

> **For the builder.** Read `docs/HANDOFF.md` first. This is a Phase 1 **domain** WO: pure TypeScript, **NO framework imports** (`@nestjs/*`, `prisma`, anything) in any file you create here. ESM project — relative imports end in `.js`.
>
> **The test file already exists and was written by the orchestrator (Claude):**
> `apps/api/src/domain/value-objects/money.spec.ts`
> **DO NOT MODIFY IT.** Your job is to make every test in it pass. If you think a test is wrong, stop and report it — do not edit it.

## Goal
Implement an immutable `Money` value object (integer cents) and the two error classes its tests import, so `npm run test` is green.

## Step 1 — confirm RED
Run `npm run test`. The Money suite must **fail** (module not found / not implemented). This is the expected starting state.

**Commit the pre-written test as the RED step** (the test was authored by Claude — credit it):
```
test(domain): Money value object spec (RED)

Spec authored by the orchestrator; drives the Money implementation.

Co-authored-by: Claude <AI@users.noreply.github.com>
```
> Note: only commit `money.spec.ts` in this RED commit if it isn't already committed. If it's already in a prior commit, skip straight to Step 2.

## Step 2 — implement to GREEN

Create these three files (pure TypeScript, no framework imports):

### `apps/api/src/domain/errors/domain-error.ts`
Base class all domain errors extend. (Later WOs add more; the WO-060 exception filter will map `DomainError` subclasses to HTTP codes.)
```ts
export abstract class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}
```

### `apps/api/src/domain/errors/invalid-money.error.ts`
```ts
import { DomainError } from './domain-error.js';

export class InvalidMoneyError extends DomainError {}
```

### `apps/api/src/domain/value-objects/money.ts`
Implement exactly this public API (the spec depends on these names):

| Member | Signature | Behavior |
|---|---|---|
| `Money.fromCents` | `static fromCents(cents: number): Money` | Validates `Number.isSafeInteger(cents) && cents >= 0`; else throws `InvalidMoneyError`. Returns a Money. |
| `toCents` | `toCents(): number` | Returns the stored cents. |
| `multiply` | `multiply(factor: number): Money` | Validates `Number.isSafeInteger(factor) && factor >= 0`; else throws `InvalidMoneyError`. Returns a **new** Money of `cents * factor`. Must not mutate the receiver. |
| `equals` | `equals(other: Money): boolean` | True iff same cents. |
| `format` | `format(): string` | Currency-agnostic `"major.minor"` with 2 decimals, e.g. `1500 → "15.00"`, `5 → "0.05"`, `0 → "0.00"`. |

Requirements:
- **Private constructor** + `private readonly` cents field. No public setter. The ONLY way to make a Money is `fromCents`.
- Immutable: `multiply` returns a new instance; never reassign the field.
- No currency field (single-currency domain — documented assumption).

Run `npm run test` → the Money suite is now **green**. Commit:
```
feat(domain): implement Money value object (GREEN)

Immutable integer-cents money with safe-integer validation, multiply,
equals, and a currency-agnostic format(). Private constructor enforces
the "no invalid Money" invariant.

Co-authored-by: <your tool> <AI@users.noreply.github.com>
```

## Step 3 — refactor (optional)
If anything needs tidying with tests still green, commit `refactor(domain): ...`.

## Verify (acceptance)
- [ ] `npm run test` green; the Money suite passes in full.
- [ ] `npm run typecheck` clean.
- [ ] `npm run lint` clean.
- [ ] `money.spec.ts` is unchanged (diff it — zero changes).
- [ ] No `@nestjs/*` / `prisma` / framework import in `money.ts`, `domain-error.ts`, or `invalid-money.error.ts`.
- [ ] `Money`'s cents field is private; there is no setter.

## Report back
1. Commit hashes (RED + GREEN).
2. `npm run test` output (Money suite pass lines).
3. Confirm the spec file is byte-for-byte unchanged.
4. Any case you couldn't pass and why.

## Do NOT (scope guard)
- Do NOT modify `money.spec.ts`.
- Do NOT add `add`, `subtract`, currency, or any method the spec doesn't exercise (YAGNI).
- Do NOT import any framework into the domain layer.
- Do NOT touch other WOs' files.
