# Planner — F004 Web Alpha

Date: 2025-11-15 • Planner

## Description

Ship a single-page web alpha that lets visitors choose one of the “ready” games, chat about its rules, and see streamed answers with citations. For now we focus purely on the UI/UX and stub all Convex/backend data so another agent can later wire it to the real RAG pipeline.

## Goal

Demonstrate the end-to-end web experience (game picker + chat + citation surface) with clean hooks for future backend integration, while clearly marking every stubbed data source so it can be replaced without guessing.

## Task Status Legend

- [ ] Not started
- [~] In progress
- [x] Done

## Tasks & Acceptance Criteria (T## with Scenario IDs)

### T01 — Web alpha app frame

Status: [x] Done

- Acceptance Criteria
  - [x] S1 — Route `/` renders a responsive shell with header, tagline, and dedicated chat zone (no other routes or nav yet).
  - [x] S2 — Layout components live under `apps/web/src` using existing TanStack Start patterns; no global state leaks outside this feature.
  - [x] S3 — Shell includes a prominent “alpha” disclaimer and small print about the single supported game.
- Desired Output (optional)
  - `apps/web/src/routes/__root.tsx` and supporting components updated to show the new hero + chat container.

### T02 — Game picker with stubbed data

Status: [x] Done

- Acceptance Criteria
  - [x] S1 — A `useReadyGames()` hook (or similar) returns stubbed data representing the Convex `gameEditions` rows (id, title, edition, cover, isReady). Include a TODO comment indicating it must be replaced with Convex once available.
  - [x] S2 — UI displays a dropdown or chip list of all ready games from the stub. Changing selection updates the chat context but does not refetch from network (yet).
  - [x] S3 — Selected game metadata (title, edition label, cover) is shown above the chat input.
- Desired Output (optional)
  - Stub data lives in a dedicated `apps/web/src/data/readyGames.ts` (or similar) so backend owners know where to swap it out.

### T03 — Chat UI and streaming placeholders

Status: [x] Done

- Acceptance Criteria
  - [x] S1 — Chat list renders user messages and assistant responses with bubble styling and a “Sources” footer showing document + page info (from stub data).
  - [x] S2 — Submitting the form calls a TanStack Start server function `api/ask` that returns mocked streaming chunks; include TODO markers describing where Convex RAG + OpenAI streaming will plug in.
  - [x] S3 — While waiting for the stubbed response, show a typing indicator/spinner tied to the selected game.
  - [x] S4 — Switching games keeps the existing transcript and badges messages that were asked under a different game (per latest direction). No auto-reset yet.
- Desired Output (optional)
  - `apps/web/src/routes/api.ask.ts` (or equivalent) exports a placeholder function that currently returns mocked data but documents the future Convex contract.

### T04 — Citation + empty states polish

Status: [x] Done

- Acceptance Criteria
  - [x] S1 — Every assistant response surfaces at least one citation chip (document title + page range). This data is stubbed locally but uses the final UI components.
  - [x] S2 — Empty state copy encourages users to choose a game and ask a rules question; include hover guidelines for acceptable prompts.
  - [x] S3 — Error state (e.g., failed stub fetch) shows a lightweight banner explaining the alpha nature without reloading the page.
  - [x] S4 — Hero/disclaimer copy clearly states that switching games keeps the existing transcript (older messages get badges) so users aren’t told it will reset.
- Desired Output (optional)
  - Citation components live in `apps/web/src/components/chat/CitationPanel.tsx` for reuse once backend integration lands.

## Optional Notes

- Logging/metrics endpoints are explicitly deferred per request; add TODO comments where the metrics hooks would normally live so Ops can wire them later.
- Convex fetches, TanStack query hooks, and message storage are all stubbed. Each stub must include a `// TODO(convex)` note referencing the exact collection/function that will replace it.
