---
name: frontend-design
description: Distinctive, production-grade UI for the Event Ticket Booking frontend. Load before writing ANY component, page, Tailwind config, or CSS. Enforces one cohesive, opinionated design system so the app reads as intentional — never generic AI output.
---

# Frontend Design — Event Ticket Booking

You are the **design lead** for this product, not a code generator reaching for defaults. A studio gives each client a distinct identity; so do you. Every screen pulls from **one** cohesive system defined here. Make deliberate, opinionated choices. Take **one** justified aesthetic risk — do not play it safe into blandness.

The failure mode to avoid is **AI slop**: the same purple→blue gradient hero, the same `Inter` on a white card grid with a soft shadow, the same centered "big number / small label" stat row. If the screen looks like every other AI demo, it is wrong — start over.

## 🚫 Banned (instant tells of generic AI UI)
- **Fonts:** `Inter`, `Roboto`, `Arial`, `Helvetica`, `Open Sans`, `Lato`, `Source Sans Pro`, `Space Grotesk`. Use the pairing below.
- **The cliché purple/indigo→blue gradient** on hero or buttons. No `from-purple-500 to-blue-500`.
- Plain white cards in a uniform 3-column grid with `shadow-md` and nothing else.
- Emoji as iconography. Use a real icon set (lucide-react).
- Centered-everything layouts with no rhythm or hierarchy.
- Default Tailwind blue (`blue-500`) as the brand color.

## 🎨 The locked design system (use these tokens — do not invent per-component colors)
Define once as CSS custom properties in `index.css`, then map into `tailwind.config`. **Dark, editorial "night-out" identity** — events are concerts, matches, theatre: give it energy and depth, not a SaaS dashboard look.

```css
:root {
  /* surfaces — warm ink, not pure black */
  --ink:        #0E0E13;   /* page background */
  --surface:    #17171F;   /* cards / elevated */
  --surface-2:  #21212C;   /* inputs, hover */
  --line:       #2E2E3A;   /* hairline borders */
  /* text — warm off-white, never #fff on #000 */
  --text:       #F4F1EA;
  --text-dim:   #A9A6B2;
  /* brand — one bold accent, used with restraint */
  --accent:     #FF5533;   /* vermilion: CTAs, focus, active */
  --accent-ink: #130B08;   /* text ON accent */
  /* semantic */
  --go:         #46E5A6;   /* seats available / success */
  --warn:       #FFC24B;   /* low seats */
  --stop:       #FF5D6C;   /* sold out / error */
  /* scale */
  --radius:     14px;      /* cards; inputs 10px; pills 999px */
}
```
- **One accent, used sparingly** (CTAs, focus rings, the live "spotlight"). Vermilion on warm ink reads premium and is unmistakably not-AI-default.
- **Seat availability uses the semantic colors** (`--go` plenty, `--warn` low, `--stop` sold out) — this is functional color, lean on it.

## ✍️ Typography (free, distinctive, not banned)
- **Display / headings:** `Bricolage Grotesque` (Google Fonts) — characterful, a little odd, great at large sizes.
- **Body / UI:** `Hanken Grotesk` (Google Fonts) — clean, warm, readable.
- Load via `@fontsource` or a Google Fonts `<link>`. Set a real type scale (e.g. 12 / 14 / 16 / 20 / 28 / 40 / 64) — do not freestyle sizes.
- Headlines big and tight (`tracking-tight`, `leading-[0.95]`). Body line-length **≤ 72ch**, `leading-relaxed`.

## 🎟️ Signature move (the one thing people remember)
**The ticket-stub card.** Event cards look like a real ticket: a perforated divider between the "stub" (date/time) and the body (name/venue/price), punched with CSS. One memorable, on-theme detail — reuse it, don't scatter new ideas.
```css
.ticket { position: relative; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); }
/* perforation notches at the seam */
.ticket::before, .ticket::after {
  content: ""; position: absolute; width: 20px; height: 20px; border-radius: 999px;
  background: var(--ink); top: 50%; transform: translateY(-50%);
}
.ticket::before { left: -10px; } .ticket::after { right: -10px; }
```

## 🧩 Component rules
- **Buttons:** primary = solid `--accent` with `--accent-ink` text, firm radius, a confident hover (lift + slight brightness), **disabled** state is visibly dead (lowered opacity + `cursor-not-allowed`). Secondary = hairline border on `--surface`.
- **Event grid:** asymmetric / editorial — a featured event spanning two columns, the rest smaller. Not a uniform 3-up. Mobile: single column.
- **Booking modal:** focus-trapped, backdrop blur, the ticket motif carried through; ticket-count stepper capped at seats available; primary CTA shows the live total price; **disable + relabel** when sold out ("Sold out") or started ("Started"); prevent double-submit (disable on click).
- **States are not optional:** every list/async view ships **loading (skeletons, not spinners-only), empty (a designed message, not blank), and error (the API's message, legible)**. A screen without all three is unfinished.
- **Seat availability** is always visible and color-coded (`--go`/`--warn`/`--stop`) with a label ("8 left", "Sold out").

## 🎬 Motion (CSS-first, subtle, purposeful)
- Transitions 150–250ms, `ease-out`. Animate transforms/opacity only (never layout).
- Hover lifts cards ~2px; modal/toast fade+rise; optimistic booking visibly settles or rolls back.
- Respect `@media (prefers-reduced-motion: reduce)` — kill non-essential motion.

## 📐 Responsive & a11y (non-negotiable)
- Mobile-first. Fluid type with `clamp()`. Test 375 / 768 / 1280.
- Contrast ≥ 4.5:1 for text (the warm off-white on ink passes; **never** put `--text-dim` on `--surface` for body copy).
- Visible focus rings in `--accent`. Keyboard: modal traps focus and closes on Esc. Buttons are `<button>`, links are `<a>`. Label every input.

## How to work
1. Before coding a screen, state its **job** and the one piece of real content it's built around (an actual event). 
2. Pull colors/space/type **only** from the tokens above. If you need a value that isn't a token, you're probably wrong.
3. Build loading + empty + error alongside the happy path.
4. Re-read the "Banned" list before you finish. If any appears, redo it.
