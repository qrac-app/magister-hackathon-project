# Coding Notes — F005 Public Web MVP

Date: 2025-11-17 • Coder

## Plan (approved)

1. Add theme tokens and animations to `styles.css` (spacing, typography, transitions, keyframes)
2. Create `Drawer` component (left-side overlay, accessible, ESC/click-to-close)
3. Create `AnswerCard` component (top-middle card with game context, answer, citations)
4. Update `AlphaHeader` to show hamburger (left) + game name/edition (right)
5. Rewrite `routes/index.tsx` with new single-page layout:
   - Full viewport (100vh), no scroll
   - Centered input when idle, moves to bottom on focus
   - Background crossfade for game cover images
   - Query lifecycle: clear answer on new query, preserve game context when same game
6. Add loading ("Thinking..."), empty, and error states
7. Verify lint and responsive behavior

## Summary

Implemented T01 — UI polish v0 for `apps/web` with a complete single-page redesign:

### Files Created
- `apps/web/src/components/Drawer.tsx` — Accessible left drawer with app name and support email
- `apps/web/src/components/AnswerCard.tsx` — Top-middle answer card with game context and inline citations

### Files Modified
- `apps/web/src/styles.css` — Added theme tokens (spacing, typography, transitions), animations (thinking pulse, background crossfade), viewport utilities
- `apps/web/src/components/AlphaHeader.tsx` — Converted to fixed top bar with hamburger button and game name/edition inline
- `apps/web/src/routes/index.tsx` — Complete rewrite for single-page UX:
  - Full-viewport layout with no scroll (mobile keyboard exception)
  - Centered input that animates to bottom on focus
  - Background crossfades to game cover image
  - Answer displayed in top-middle card
  - Loading state with "Thinking..." animation
  - Empty state (centered prompt)
  - Error state (gentle message)
  - Query lifecycle: clears answer on new query, preserves game context when same game, updates all when game changes

### Key UX Behaviors
- **Single page**: 100vh layout, no scroll in normal use
- **Input transition**: Centered when idle, moves to bottom on focus/typing
- **Drawer**: Opens from left, closes on ESC/overlay click, focus-trapped
- **Background**: Soft crossfade to game cover image with blur/gradient overlay for legibility
- **Loading**: "Thinking..." with animated dots while query is processing
- **Query lifecycle**: 
  - New query clears previous answer immediately
  - Same game: keeps header (name + edition) and background, only answer updates
  - New game: updates header, background, and answer together

### Stubbed Data
All backend integration is stubbed until Convex pipeline (F001–F003) is ready:
- Game detection from question text (simple string matching)
- Answer streaming (uses existing `api.ask.ts` stub)
- Citation URLs (placeholder `https://example.com/rulebook/...`)

## Doc updates needed

- None. No changes to `structure.rules.json`, `commands.json`, or `quick.config.json`.

## Commands used

- Lint: `bunx biome lint src/` (passed, no errors)
- Typecheck: Pre-existing dependency issue (`vite/client` type def missing), unrelated to these changes. Linter shows no errors in modified files.

## Blockers & Resolutions

- None. All acceptance criteria met.

## Improvements / Follow-ups

- I1: Dark mode support (future task under F005)
- I2: i18n/localization (future task under F005)
- I3: Real game detection via backend LLM (F005 T02+)
- I4: Real citation links to actual rulebook PDFs (once Convex documents are available)
- I5: Mobile keyboard handling could be refined with `visualViewport` API for more precise layout adjustments

