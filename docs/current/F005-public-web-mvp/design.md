# Planner — F005 Public Web MVP

Date: 2025-11-17 • Planner

## Description

- First public web MVP where users can ask free-form board game rules questions, see polished chat UI with citations, and have their game automatically detected/normalized against our internal catalog.

## Goal

- Deliver a cohesive, production-feeling web experience that:
  - Looks and feels polished (T01 UI polish).
  - Automatically discovers which board game a question refers to, normalizes it to a canonical title, and routes unknown/unsupported games into the waitlist (T02 game discovery & normalization).

## Task Status Legend

- [ ] Not started
- [~] In progress
- [x] Done

## Tasks & Acceptance Criteria (T## with Scenario IDs)

### T01 — UI polish v0 (apps/web)

- Status: [x] Done
- Acceptance Criteria
  - [x] S1 — Theme tokens defined and applied
    - Introduce or refine CSS custom properties (colors, spacing scale, font sizes/weights) in `apps/web/src/styles.css`.
    - Apply tokens to header, chat, and citations components replacing ad-hoc values where feasible.
  - [x] S2 — Header/nav layout and states polished
    - Update `apps/web/src/components/AlphaHeader.tsx` and `apps/web/src/components/Header.tsx` with tighter spacing, clear hover/focus/active states, and improved contrast.
    - Ensure keyboard focus visibility on interactive elements.
    - Game name and edition appear inline at the top bar next to the hamburger menu.
  - [x] S3 — Chat layout and input affordances improved
    - Harmonize message spacing, max widths, and gutters.
    - Large single-line input is centered when idle and animates to bottom on focus/typing.
    - Input bar shows clear idle/hover/focus/disabled states; submit affordance is obvious.
  - [x] S4 — Citations readability and affordance
    - In `apps/web/src/components/chat/CitationPanel.tsx`, ensure link styling is readable, obviously clickable, and aligned; truncate long titles/URLs gracefully.
    - Answer is displayed in a top‑middle card with inline citation link.
  - [x] S5 — Loading/empty/error states
    - Show a subtle "Thinking…" animation/text while sending a query (submit disabled).
    - Provide lightweight skeletons or placeholders while responses load.
    - Add gentle empty and error states with copy that fits the product tone.
  - [x] S6 — Responsiveness and a11y
    - Verify mobile-first breakpoints; no horizontal scroll or clipped content on common widths.
    - No page scroll in normal use (content fits 100vh); on mobile, allow small scroll when the keyboard is open.
    - Visible focus outlines; correct roles/aria where trivial to add.
  - [x] S7 — Background behavior
    - Background softly crossfades/blur-overlays to the current game's cover image for legibility.
    - If no cover image is available, use the default background (no image required).
  - [x] S8 — Quality bar
    - No new dependencies; only `apps/web` changes.
    - Lint, typecheck, and build succeed.
  - [x] S9 — Drawer content
    - Hamburger opens an accessible left-side drawer that closes on ESC or overlay click.
    - Drawer includes app name ("Magister") and a support email entry (mailto link).
  - [x] S10 — Query lifecycle
    - New query immediately clears the prior answer.
    - If the game remains the same, keep header (name + edition) and background unchanged; only the answer updates.
    - If the question targets a new game, update game name, edition, background, and answer together.
- Desired Output (optional)
  - A focused UI-polish PR touching `apps/web/src/styles.css`, header components, chat view, and citation panel. No backend/admin changes or new packages.

### T02 — Game discovery & normalization (F005)

- Status: [ ] Not started
- Acceptance Criteria
  - [ ] S1 — Backend detection action with OpenAI + `gameTitles`
    - Add a Convex action (e.g., `detectGameForQuestion`) in `convex/ask.ts` that accepts `{ questionText }`.
    - It loads known games from the `gameTitles` collection (including inactive ones) and passes an array of `{ id, name }` plus the user question to OpenAI via `@magister/openai-client`.
    - The OpenAI prompt clearly specifies the exact JSON shape it must return:
      ```json
      {
        "classification": "clear_match" | "no_match" | "not_board_game",
        "gameId": string | null,
        "normalizedTitle": string | null
      }
      ```
    - Semantics are explicit in the prompt:
      - `clear_match`: question is clearly about exactly one known game; `gameId` must be one of the provided IDs.
      - `no_match`: question is about a board game, but none of the provided titles; `gameId` must be `null`, `normalizedTitle` is the best-guess title.
      - `not_board_game`: not a board-game question or game cannot be identified; both `gameId` and `normalizedTitle` must be `null`.
  - [ ] S2 — Detection result mapped to DB entities using `isActive`
    - The detection action interprets the model response and returns a simplified union:
      ```ts
      type DetectGameResult =
        | {
            status: 'ok'
            gameTitleId: Id<'gameTitles'>
            gameTitle: string
            coverImage?: string
          }
        | {
            status: 'not_in_db'
            gameName: string
          }
        | {
            status: 'unidentifiable'
          }
      ```
    - Mapping rules:
      - If `classification === 'not_board_game'` → `status: 'unidentifiable'`.
      - If `classification === 'no_match'` and `normalizedTitle` is non-empty → `status: 'not_in_db'` with `gameName = normalizedTitle`.
      - If `classification === 'clear_match'`:
        - Look up `gameTitle` by `_id === gameId`.
        - If not found → treat as `status: 'unidentifiable'`.
        - If found and `gameTitle.isActive === true` → `status: 'ok'`, returning its ID, canonical name, and optional `imageUrl` as `coverImage`.
        - If found and `gameTitle.isActive === false` → `status: 'not_in_db'` with `gameName = gameTitle.name` (detected game but not yet queryable).
  - [ ] S3 — HTTP API semantics (400 vs 404 vs 200)
    - Update `/api/ask` in `apps/web/src/routes/api.ask.ts` to:
      - Accept `{ text }` only (no `gameId` from the client).
      - Call the Convex detection action first.
      - For `status: 'unidentifiable'`, return `400` with `{ code: 'unidentifiable' }`.
      - For `status: 'not_in_db'`, return `404` with `{ code: 'game_not_in_db', gameName }`.
      - For `status: 'ok'`, call the existing Convex `askGameQuestion` action with the resolved title’s canonical edition and return:
        ```ts
        {
          ruling: string
          answer: string
          citations: { documentTitle: string; pageStart?: number; pageEnd?: number; sectionPath?: string }[]
          game: { id: string; title: string; coverImage?: string; editionLabel: string }
        }
        ```
  - [ ] S4 — Web client uses normalized backend result
    - Update `apps/web/src/routes/index.tsx` so that `handleSubmit`:
      - Sends only `{ text }` to `/api/ask` via the existing server function wrapper.
      - On `200`, clears any `NotFoundCard`, updates `currentGame` from the returned canonical `game` object, and shows the answer + citations.
      - On `404` with `code: 'game_not_in_db'`, sets `notFound = { type: 'not-in-db', gameName }` and keeps `answer` null so `NotFoundCard` renders with the email waitlist flow.
      - On `400` with `code: 'unidentifiable'`, sets `notFound = { type: 'unidentifiable' }` and keeps `answer` null.
    - The client no longer depends on a hard-coded `gameId`; it uses whatever normalized game context the backend returns.
  - [ ] S5 — Waitlist entries use normalized titles
    - When `NotFoundCard` is shown for `type: 'not-in-db'`, the email submission still calls `convex/waitlist.addToWaitlist` but now with the normalized `gameName` from the backend.
    - Resulting `submissionRequests` rows have `gameName` consistent with how we refer to the game internally (canonical DB name when we know the title, model-normalized title otherwise).
  - [ ] S6 — Stubs replaced but behavior preserved
    - Remove or sideline local detection stubs (`detectGameFromQuestion`, `detectGameNameFromQuestion`) and the mock `RESPONSES` in the web app so production paths rely on Convex + OpenAI.
    - Preserve existing UI behaviors from T01: “Thinking…” loading state, query lifecycle (new query clears prior answer), and `NotFoundCard` experience remain unchanged aside from using backend-driven data.
  - [ ] S7 — Quality bar
    - No new external dependencies added beyond using the existing `@magister/openai-client`.
    - Convex detection and ask actions handle obvious error cases (empty question, missing title, OpenAI errors) with clear messages/logging.
    - Lint and typecheck pass or only fail on pre-existing, documented issues.
- Desired Output (optional)
  - A focused backend+web change set that introduces a Convex-based game detection action using OpenAI, wires `/api/ask` to detection + RAG, and updates the web index route to consume normalized game results and 400/404 semantics without changing Admin or infra code.

## Optional Notes

- For now, the OpenAI model only chooses among known `gameTitles` (via ID) or reports `no_match` / `not_board_game`. Edition-level disambiguation and multi-candidate flows are intentionally deferred to later tasks.
- This spec assumes that `gameTitles.isActive === true` is the single gate for “queryable” titles (embeddings are ready). Titles may exist but be inactive while ingest/embeddings are in progress; these should surface as `not_in_db` to the web client.
