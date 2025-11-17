# Planner — F005 Public Web MVP

Date: 2025-11-17 • Planner

## Description

- First pass of UI polish for the public web app to improve readability, affordances, and responsiveness without adding dependencies or altering backend/admin code.

## Goal

- Deliver a cohesive, clean UI feel for the existing alpha chat experience using consistent tokens, improved header/navigation, clearer citations, and better loading/empty/error states — all scoped to `apps/web`.

## Task Status Legend

- [ ] Not started
- [~] In progress
- [x] Done

## Tasks & Acceptance Criteria (T## with Scenario IDs)

### T01 — UI polish v0 (apps/web)

- Status: [ ] Not started
- Acceptance Criteria
  - [ ] S1 — Theme tokens defined and applied
    - Introduce or refine CSS custom properties (colors, spacing scale, font sizes/weights) in `apps/web/src/styles.css`.
    - Apply tokens to header, chat, and citations components replacing ad-hoc values where feasible.
  - [ ] S2 — Header/nav layout and states polished
    - Update `apps/web/src/components/AlphaHeader.tsx` and `apps/web/src/components/Header.tsx` with tighter spacing, clear hover/focus/active states, and improved contrast.
    - Ensure keyboard focus visibility on interactive elements.
    - Game name and edition appear inline at the top bar next to the hamburger menu.
  - [ ] S3 — Chat layout and input affordances improved
    - Harmonize message spacing, max widths, and gutters.
    - Large single-line input is centered when idle and animates to bottom on focus/typing.
    - Input bar shows clear idle/hover/focus/disabled states; submit affordance is obvious.
  - [ ] S4 — Citations readability and affordance
    - In `apps/web/src/components/chat/CitationPanel.tsx`, ensure link styling is readable, obviously clickable, and aligned; truncate long titles/URLs gracefully.
    - Answer is displayed in a top‑middle card with inline citation link.
  - [ ] S5 — Loading/empty/error states
    - Show a subtle “Thinking…” animation/text while sending a query (submit disabled).
    - Provide lightweight skeletons or placeholders while responses load.
    - Add gentle empty and error states with copy that fits the product tone.
  - [ ] S6 — Responsiveness and a11y
    - Verify mobile-first breakpoints; no horizontal scroll or clipped content on common widths.
    - No page scroll in normal use (content fits 100vh); on mobile, allow small scroll when the keyboard is open.
    - Visible focus outlines; correct roles/aria where trivial to add.
  - [ ] S7 — Background behavior
    - Background softly crossfades/blur-overlays to the current game’s cover image for legibility.
    - If no cover image is available, use the default background (no image required).
  - [ ] S7 — Quality bar
    - No new dependencies; only `apps/web` changes.
    - Lint, typecheck, and build succeed.
  - [ ] S8 — Drawer content
    - Hamburger opens an accessible left-side drawer that closes on ESC or overlay click.
    - Drawer includes app name (“Magister”) and a support email entry (mailto link).
  - [ ] S9 — Query lifecycle
    - New query immediately clears the prior answer.
    - If the game remains the same, keep header (name + edition) and background unchanged; only the answer updates.
    - If the question targets a new game, update game name, edition, background, and answer together.
- Desired Output (optional)
  - A focused UI-polish PR touching `apps/web/src/styles.css`, header components, chat view, and citation panel. No backend/admin changes or new packages.

## Optional Notes

- Keep polish incremental and scoped; avoid design-system overhauls. Consider dark mode and i18n styling in later tasks under F005.
- Drawer content for now is minimal (app name + support email); can expand later.
- When no game cover is known, do not attempt to fetch or synthesize an image.


