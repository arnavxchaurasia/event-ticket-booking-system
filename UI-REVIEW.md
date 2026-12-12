# UI Review — WO-UI (Premium Theme, Scroll Navbar & Polish)

**Branch:** `feat/ui-premium` (not merged to `main`)  
**Verified in:** `bxw` Chrome against `apps/web` production build (`http://127.0.0.1:4173`) backed by the live Render API (`https://booking-api-uy38.onrender.com/api`).

---

## 1. Summary of Changes

- **Light/Dark Theme (`index.html`, `src/index.css`, `src/lib/theme.ts`, `src/components/Layout.tsx`):**
  - Default `:root` dark palette preserved (`--ink: #0e0e13`, `--accent: #ff5533`); added `:root[data-theme="light"]` warm editorial palette (`--ink: #f7f5f0`, `--surface: #ffffff`, `--text: #16151a`, `--text-dim: #575361`, `--accent: #d93818` with `--accent-ink: #ffffff` for WCAG AA contrast).
  - Inline `<head>` script in `index.html` sets `document.documentElement.dataset.theme` from `localStorage.getItem('theme')` or `prefers-color-scheme` before first paint (zero FOUC).
  - Accessible Sun/Moon toggle button in the navbar (`aria-label`, `aria-pressed`) persists across reloads.
- **Scroll-Responsive Navbar (`src/components/Layout.tsx`, `src/index.css`):**
  - Top (`scrollY <= 24`): taller (`h-20`), transparent (`bg-transparent border-transparent`).
  - Scrolled (`scrollY > 24`): condensed (`h-14`), `bg-ink/85 backdrop-blur-md border-b border-line shadow-sm` via a passive `requestAnimationFrame`-throttled scroll listener cleaned up on unmount.
  - Animated accent underline (`.nav-link-underline`) on hover and `aria-current="page"`, gated under `prefers-reduced-motion: reduce`.
- **UI Polish (`src/index.css`, `src/components/EventTicketCard.tsx`, `src/pages/EventsPage.tsx`):**
  - Ticket cards gain subtle hover lift, accent border highlight, and shadow scale; buttons gain `active:scale-[0.98]` (disabled under `prefers-reduced-motion`); Events hero displays the live upcoming show count.

---

## 2. Bundle & Quality Checks

| Check | Result |
|---|---|
| `npm run test` (`apps/web`) | **9 files, 32 tests passed** (27 prior + 5 new `WO-UI` tests) |
| `npm run lint` (`apps/web`) | **0 errors** |
| `npm run typecheck` (`apps/web`) | **0 errors** |
| `npm run build` (`apps/web`) | `index.js`: `337.76 kB` (`111.96 kB` gzip, includes tree-shaken `gsap`) |

---

## 3. Browser Verification (`bxw`)

- **Theme persistence:** Switched to light on `/admin`, reloaded `/admin` → remained `data-theme="light"` with `aria-pressed="true"`.
- **Key journeys:** Logged in as admin (`test@admin.com`), opened booking modal, booked 1 ticket on `Cloud Scale Summit`, navigated to `/bookings`, cancelled booking, signed out via mobile drawer.

### Desktop (1280px)

| View | Dark | Light |
|---|---|---|
| **Events (top)** | ![Desktop Dark Events Top](docs/screenshots/ui-review/desktop-dark-events-top.png) | ![Desktop Light Events Top](docs/screenshots/ui-review/desktop-light-events-top.png) |
| **Events (scrolled)** | ![Desktop Dark Events Scrolled](docs/screenshots/ui-review/desktop-dark-events-scrolled.png) | ![Desktop Light Events Scrolled](docs/screenshots/ui-review/desktop-light-events-scrolled.png) |
| **Booking Modal** | ![Desktop Dark Booking Modal](docs/screenshots/ui-review/desktop-dark-booking-modal.png) | ![Desktop Light Booking Modal](docs/screenshots/ui-review/desktop-light-booking-modal.png) |
| **Auth** | ![Desktop Dark Auth](docs/screenshots/ui-review/desktop-dark-auth.png) | ![Desktop Light Auth](docs/screenshots/ui-review/desktop-light-auth.png) |
| **Admin Console** | ![Desktop Dark Admin](docs/screenshots/ui-review/desktop-dark-admin.png) | ![Desktop Light Admin](docs/screenshots/ui-review/desktop-light-admin.png) |
| **Custom DateTimePicker** | ![Desktop Dark Admin Calendar](docs/screenshots/ui-review/desktop-dark-admin-calendar.png) | — |

### Mobile (375px)

| View | Dark | Light |
|---|---|---|
| **Events (top)** | ![Mobile Dark Events Top](docs/screenshots/ui-review/mobile-dark-events-top.png) | ![Mobile Light Events Top](docs/screenshots/ui-review/mobile-light-events-top.png) |
| **Events (scrolled)** | — | ![Mobile Light Events Scrolled](docs/screenshots/ui-review/mobile-light-events-scrolled.png) |
| **Booking Modal** | ![Mobile Dark Booking Modal](docs/screenshots/ui-review/mobile-dark-booking-modal.png) | ![Mobile Light Booking Modal](docs/screenshots/ui-review/mobile-light-booking-modal.png) |
| **Auth** | ![Mobile Dark Auth](docs/screenshots/ui-review/mobile-dark-auth.png) | ![Mobile Light Auth](docs/screenshots/ui-review/mobile-light-auth.png) |
| **Admin Console** | ![Mobile Dark Admin](docs/screenshots/ui-review/mobile-dark-admin.png) | ![Mobile Light Admin](docs/screenshots/ui-review/mobile-light-admin.png) |
