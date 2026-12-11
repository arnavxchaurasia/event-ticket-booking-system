# PHASE 7 — Frontend (React + Vite + Tailwind) — WO-070 → WO-075

> 🎨 **READ FIRST, EVERY SESSION: `docs/frontend-design-SKILL.md`.** It is the design system — colors, fonts, the ticket-stub motif, the banned-patterns list. Pull every color/space/type value from its tokens. **Do not produce generic AI UI** (purple gradient hero, Inter on white card grid). If a screen could be any AI demo, redo it.
>
> **Read `docs/HANDOFF.md`** (history append-only; RED→GREEN per piece) and **`docs/API-CONTRACT.md`** (endpoints, response shapes, error codes — the backend is live and frozen). The API is served under `/api`, returns camelCase JSON, prices as integer cents, dates ISO-8601 UTC, errors as `{ error: { code, message } }`.

## 📋 PROGRESS TRACKER
```
[ ] WO-070 FE scaffold (Vite+React+TS, Tailwind, Router, TanStack Query, API client)
[ ] WO-071 Auth pages (register/login, context, protected routes)
[ ] WO-072 Events dashboard + search/filter
[ ] WO-073 Booking modal + optimistic update  🔴
[ ] WO-074 My Bookings + cancel
[ ] WO-075 Admin UI
[ ] PHASE GATE: builds, lint/typecheck clean, component tests green, design matches the SKILL
```

## 🔒 Stack (locked)
- **Vite + React 18 + TypeScript (strict)** in `apps/web`. **Tailwind** (map the SKILL tokens into `tailwind.config` theme — do NOT hardcode hex in components). **React Router**. **TanStack Query** for all server state. **React Hook Form + Zod** for forms. **lucide-react** icons. **Vitest + React Testing Library** for tests. Fonts: Bricolage Grotesque + Hanken Grotesk (per the SKILL).
- Money: display from integer cents (`(cents/100).toFixed(2)`), never store floats. Dates: format ISO strings for display, keep ISO for logic.

---

## WO-070 🟢 Scaffold
**Depends on:** backend live.
**Steps:** Vite React-TS app in `apps/web`. Tailwind configured with the SKILL tokens as theme colors/radius/fonts + the `:root` CSS vars in `index.css`. React Router shell. TanStack Query `QueryClientProvider`. A typed **API client** (`fetch`/axios wrapper): base URL from `VITE_API_URL`, **attaches the JWT** `Authorization: Bearer <token>` when present, and on **401 clears the token + redirects to /login**. Surfaces `error.code`/`error.message` from the envelope. `.env.example` with `VITE_API_URL`.
**Done when:** app boots, Tailwind + fonts load, a call to `GET /api/events` renders, 401 redirects to login.

## WO-071 🟢 Auth pages
**Depends on:** WO-070, backend auth.
**Steps:** Register + Login pages (React Hook Form + Zod; mirror the backend rules — email format, password ≥ 8). On login, store the JWT (**in memory + a guarded localStorage mirror; document the XSS tradeoff in a comment**). **Auth context** exposing `user` (decoded from the token: `sub`, `role`), `login`, `logout`. **Protected routes** (redirect to /login when no token; admin routes gated on `role === 'admin'` from the token). Logout clears token + query cache. Show the API's error message (e.g. 409 EMAIL_TAKEN, 401 UNAUTHORIZED) inline — no raw alerts.
**Done when:** register → login → protected area; refresh keeps you in; logout works; wrong creds show the 401 message.

## WO-072 🟢 Events dashboard + search/filter
**Depends on:** WO-070, `GET /api/events`, `GET /api/events/search`.
**Steps:** Responsive **ticket-stub** event grid (upcoming only), **editorial/asymmetric** per the SKILL (a featured event, then smaller). Search bar **debounced ~300ms** + filters (category, date range, price range) → `GET /api/events/search` with cursor pagination (load-more or infinite via `nextCursor`). TanStack Query caching + `keepPreviousData`. **Skeleton** loaders (not just a spinner), a designed **empty state**, and an **error state**. Each card shows name, venue, date/time, price (from cents), and **color-coded seat availability** (`--go`/`--warn`/`--stop` + label).
**Done when:** list + search + filters work against the API, cached on revisit, all three states present, looks like the SKILL (not generic).

## WO-073 🔴 Booking modal + optimistic update (CLAUDE-REVIEW)
**Depends on:** WO-072, `POST /api/events/:id/book`.
**Goal:** correct, delightful booking UX that never lies to the user.
**Steps:**
- "Book" opens a focus-trapped modal (ticket motif, backdrop blur). Ticket-count **stepper capped at seats available**; CTA shows the **live total** (price × count).
- Button **disabled + relabeled** when sold out ("Sold out") or the event has started ("Started"). **Prevent double-submit** (disable on click / while the mutation is pending).
- On confirm: **optimistic** seat decrement in the cached event (TanStack Query `onMutate` → snapshot → optimistic update), **roll back on server error** and show the API's `409 INSUFFICIENT_SEATS` / `422 EVENT_ALREADY_STARTED` message. Invalidate on settle.
- Esc / backdrop closes; focus returns to the trigger.
**Tests (RED first — Vitest + RTL):** stepper cannot exceed availability; CTA disabled while pending (no double POST); on a mocked 409 the optimistic decrement **rolls back** and the message shows; sold-out/started events render the disabled label.
**Done when:** green; 🔴 reviewer checks the optimistic **rollback** and the disabled/relabel states.

## WO-074 🟢 My Bookings + cancel
**Depends on:** WO-073, `GET /api/bookings/me`, `POST /api/bookings/:id/cancel`.
**Steps:** List the user's bookings (status, tickets, total, dates, event info). "Cancel" button **only** on `confirmed`, not-yet-started bookings. Optimistic cancel with rollback on error (show `409 BOOKING_ALREADY_CANCELLED` / `422`). Clear status chips (confirmed/cancelled) using semantic colors.
**Done when:** cancel works end-to-end, optimistic + rollback, only valid bookings show Cancel.

## WO-075 🟢 Admin UI
**Depends on:** WO-073, admin event endpoints.
**Steps:** Admin-only (gate on `role` from token, and the API enforces it too) views to create / update / delete events and add seats. Forms with RHF + Zod matching the backend DTOs. Hide all admin UI from non-admins. Show success/error from the envelope.
**Done when:** admin flows work, fully hidden from normal users (and the API 403s them anyway).

---

## ✅ PHASE GATE
- [ ] `npm run build` succeeds; `lint` + `typecheck` clean.
- [ ] Booking-modal component tests green (stepper cap, no double-submit, optimistic rollback, disabled states).
- [ ] Every async view has loading (skeleton) + empty + error states.
- [ ] JWT attached to requests; 401 redirects to login; admin UI hidden from users.
- [ ] **Design matches the SKILL** — ticket-stub cards, the locked palette/fonts, asymmetric grid; none of the banned patterns; contrast ≥ 4.5:1; visible focus; `prefers-reduced-motion` respected.
- [ ] History append-only; RED→GREEN for the 🔴 modal.

## Do NOT
- Produce generic AI UI (purple gradient, Inter/Roboto, uniform white card grid) — follow the SKILL.
- Hardcode hex colors in components — use the Tailwind theme tokens / CSS vars.
- Trust `role` from anything but the verified token; the API is still the source of truth (it 403s).
- Store money as floats; keep cents.
- Skip loading/empty/error states or the optimistic rollback.
- Rewrite git history. RED commit before GREEN on the 🔴 modal.
