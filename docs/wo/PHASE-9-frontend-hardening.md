# PHASE 9 — Frontend hardening & test coverage — WO-090 → WO-094

> 🎨 **READ FIRST, EVERY SESSION: `docs/frontend-design-SKILL.md`** (design system — tokens, fonts, ticket-stub motif, banned patterns). Pull every color/space/type value from its tokens. **No generic AI UI.**
>
> **Read `docs/HANDOFF.md`** (🚫 history append-only; 🔴 RED→GREEN per piece; 🧪 "GREEN" means the tests actually run green) and **`docs/API-CONTRACT.md`** (endpoints/shapes/error codes — backend is live and frozen, served under `/api`, camelCase JSON, cents, ISO-8601 UTC, `{ error: { code, message } }`).
>
> **Why this phase:** a code review (desktop + mobile, run live) found the SPA works and looks right, but is missing production hardening a reviewer will poke: no error boundary, no code-splitting, no real linter (the `lint` script is just `tsc`), a header that crowds narrow screens, and only **1 of 9** components has tests. This phase closes those. Do WO-090–093 before WO-094 so the new tests cover the hardened components, and **before Phase 8 screenshots** (so the shots show the improved UI).

## 📋 PROGRESS TRACKER
```
[ ] WO-090 App ErrorBoundary (branded fallback, no white screen)
[ ] WO-091 Route code-splitting (React.lazy + Suspense)
[ ] WO-092 Real ESLint (replace tsc-only lint; react-hooks rules)
[ ] WO-093 Mobile nav (accessible hamburger; no overflow in any auth state)
[ ] WO-094 Frontend test coverage — RTL specs for the untested components  🔴
[ ] PHASE GATE: build + eslint + typecheck clean; all tests green; no mobile overflow; lazy chunks present
```

## 🔒 Stack (locked — same as Phase 7)
Vite + React 18 + TS (strict), Tailwind (SKILL tokens as theme — **no hardcoded hex**), React Router, TanStack Query, React Hook Form + Zod, lucide-react, **Vitest + React Testing Library**. Money from integer cents; dates from ISO strings.

---

## WO-090 🟢 App-level ErrorBoundary
**Depends on:** Phase 7.
**Goal:** a render-time exception shows a branded fallback, never a blank white screen.
**Steps:**
- Add an `ErrorBoundary` class component wrapping the router shell (inside the providers, around the `Layout`/`Outlet`). On caught error, render an on-brand fallback (ticket motif, e.g. "This show hit a snag" + a **Reload** / **Try again** button that resets the boundary). Pull colors/type from the SKILL tokens.
- Log the error to the console (and leave a hook comment for a real error reporter). Keep the header/app chrome rendered where practical.
**Tests (RED first — Vitest + RTL):** a child that throws renders the fallback (app does not crash); the fallback's reset control re-renders children; a normally-rendering tree is untouched.
**Done when:** a thrown render error shows the branded fallback and recovers on reset; tests green.

## WO-091 🟢 Route code-splitting (lazy + Suspense)
**Depends on:** WO-090.
**Goal:** anonymous visitors don't download admin/bookings code; smaller initial bundle.
**Steps:**
- Convert the page imports in the router to `React.lazy(() => import('./pages/...'))` and wrap the `<Routes>`/outlet in a `<Suspense>` with a **branded skeleton** fallback (reuse the ticket skeleton, not a bare spinner). Split at least `AdminPage` and `MyBookingsPage` (auth/admin-only); keep `Layout` + `EventsPage` eager for a fast first paint.
- Ensure the Suspense fallback matches the SKILL and respects `prefers-reduced-motion`.
**Done when:** `npm run build` emits separate chunks per lazy route (**report the before/after initial-load gzip size**); navigating a lazy route shows the fallback then the page; no console errors. (Build + smoke-navigation is the proof; a lazy-route render test is optional-good.)

## WO-092 🟢 Real ESLint (replace the tsc-only `lint`)
**Depends on:** Phase 7.
**Goal:** a linter that catches hook-dependency and a11y bugs `tsc` can't.
**Steps:**
- Add ESLint to `apps/web`: `eslint`, `@typescript-eslint/*`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, and `eslint-plugin-jsx-a11y` (optional-good). Flat config (`eslint.config.js`). Point the `lint` script at ESLint; keep `typecheck` (`tsc --noEmit`) as its own script, and have `lint` run both or document running both.
- **Fix every violation it surfaces** — especially `react-hooks/exhaustive-deps` and `rules-of-hooks`. Report any real bug it caught (e.g. a missing effect dependency).
**Done when:** `npm run lint` runs ESLint and exits clean with the react-hooks rules active; `typecheck` still clean.

## WO-093 🟢 Mobile nav — accessible hamburger
**Depends on:** WO-090.
**Goal:** no header overflow/clipping at 360–375px in **any** auth state (anon, user, admin).
**Context:** the header currently only hides the wordmark `< sm`; the signed-in state (Events + My Bookings + Admin + Sign out) can still crowd narrow screens.
**Steps:**
- `< md`: collapse the nav + auth actions into a **hamburger** toggle that opens an accessible menu — `aria-expanded`/`aria-controls` on the button, menu reachable by keyboard, **Esc and outside-click close it**, focus moves into the menu on open and back to the button on close. `≥ md`: the current horizontal nav. Respect `prefers-reduced-motion`.
**Tests (RED first — RTL):** at a narrow render the hamburger is present and nav links live behind the toggle (`aria-expanded` flips false→true on click); Esc closes it; links are keyboard-reachable.
**Done when:** no overflow at 360–375px in anon/user/admin states; menu is accessible; on-brand.

## WO-094 🔴 Frontend test coverage — the gap (CLAUDE-REVIEW)
**Depends on:** WO-090–093.
**Goal:** test the components that drive the graded flows — **behavior, not implementation** (query by role/label/text, assert what the user sees). Mock the network (MSW, or `vi.mock` the `api` module). RED first, per component.
**Cover:**
- **EventsPage:** debounced search fires **one** query after ~300ms (not per keystroke); loading skeleton → data; empty state (no matches) + clear-filters; error state + retry; "load more" appends the next page.
- **LoginPage / RegisterPage:** Zod errors shown (bad email, password < 8); submit calls the API; an API error (401 `UNAUTHORIZED` / 409 `EMAIL_TAKEN`) renders inline; success navigates.
- **EventTicketCard:** seat-badge logic — sold out → `stop`/"Sold out", `≤ 10` → `warn`/"N left", else `go`; Book button disabled + relabeled when sold out or started; `onBook` receives the trigger element.
- **MyBookingsPage:** Cancel shows only on `confirmed` + not-started; optimistic cancel + **rollback on error** (mocked 409).
- **AdminPage:** admin-only forms call the right endpoints (create/update/delete/add-seats); non-admin sees no admin UI.
**Done when:** each listed component has focused, green behavior tests; coverage is meaningfully up from 1/9; 🔴 reviewer checks the EventsPage states + the MyBookings optimistic rollback.

---

## ✅ PHASE GATE
- [ ] `npm run build` succeeds; **ESLint** + `typecheck` clean.
- [ ] All new component tests green; RED→GREEN visible for 🔴 WO-094 (and WO-090/093 test-first).
- [ ] No header overflow at 360–375px in anon / user / admin states.
- [ ] Lazy chunks present in the build; initial-load bundle reported (before/after).
- [ ] A thrown render error shows the branded ErrorBoundary fallback, not a white screen.
- [ ] Design still matches the SKILL; no banned patterns; focus visible; `prefers-reduced-motion` respected.

## Do NOT
- Produce generic AI UI or hardcode hex — use the Tailwind tokens.
- Test implementation details (internal state, class names) — assert roles/labels/visible text.
- Rewrite git history; RED commit before GREEN on WO-090/093/094.
- Weaken the backend trust model — `role` still comes only from the verified token.
