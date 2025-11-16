# Planner — F001 Single-game foundations (backend & RAG)

Date: 2025-11-15 • Planner

## Description

- Implement the very first backend + RAG foundation for magister so that, for exactly one chosen board game and edition, we can ingest its official rulebook into Convex and answer rules questions with page-level citations.
- This feature is backend-only: no Web/Admin UI changes yet; we focus on schema, ingest pipeline, and a callable answer function that later features can reuse.

## Goal

- The smallest outcome: from a single Convex action or script, we can ingest one game’s rulebook, then call a backend function with `{ editionId, question }` and get back a concise answer plus at least one correct rulebook citation.

## Task Status Legend

- [ ] Not started
- [~] In progress
- [x] Done

## Tasks & Acceptance Criteria (T## with Scenario IDs)

### T01 — Choose Game #1 configuration

- Status: [x] Done
- Acceptance Criteria
  - [x] S1 — Game #1 configuration and validation questions are specified
    - This design document records the chosen Game #1:
      - Game title: Catan
      - Edition label: Base game (2025 rulebook)
      - Publisher rules page (all PDFs): https://www.catan.com/understand-catan/game-rules
      - Canonical base game rulebook PDF: https://www.catan.com/sites/default/files/2025-03/CN3081%20CATAN%E2%80%93The%20Game%20Rulebook%20secure%20%281%29.pdf
      - BGG home page: https://boardgamegeek.com/boardgame/13/catan
      - BGG forums root: https://boardgamegeek.com/boardgame/13/catan/forums/0
    - This design document records the canonical sample questions used to sanity‑check answers in F001:
      - “When are players allowed to trade?”
      - “What does the robber do?”
      - “Is there a maximum hand size?”
    - Future tasks (T03 and T06) use these values as inputs; changing Game #1 later requires updating this section.
- Desired Output (optional)
  - This design file captures the agreed Game #1 details and validation questions in a single place for downstream tasks to reference.

### T02 — Define core Convex schema

- Status: [x] Done
- Acceptance Criteria
  - [ ] S2 — Core Convex collections exist for one-game RAG
    - Convex has collections for `gameTitles`, `gameEditions`, `documents`, `chunks`, and a minimal `messages`/logs collection. (We intentionally store publisher metadata inline on `gameTitles`; no `publishers` table exists for this MVP.)
    - Each collection has just enough fields to support one game now (title metadata—including optional publisher info—edition, rulebook document, chunk metadata, basic message/log fields) while being safe to extend for multiple games later.
- Desired Output (optional)
  - Convex schema definition file(s) with the new collections and fields, ready for use by seed/ingest/ask functions.

### T03 — Seed Game #1 and its rulebook document

- Status: [x] Done
- Acceptance Criteria
  - [ ] S3 — Manual seed action creates Game #1 and its rulebook document
    - Given inputs `{ title, publisherNames?, rulebookUrl, imageUrl? }` (from T01), a Convex action or script creates:
      - A `gameTitle` record (with slug + optional `publisherNames` metadata + optional `imageUrl`).
      - A `gameEdition` for that title marked as `kind = 'base'` and `isCurrent = true`.
      - A `document` row representing the rulebook with the provided URL and linkage to the edition/title.
    - After running this seed action once for Game #1, querying Convex shows exactly one title and one edition for that game.
- Desired Output (optional)
  - A callable Convex action or script that can be rerun idempotently to ensure Game #1 and its rulebook document exist with the expected fields.

### T04 — Implement `ingestRulebook(documentId)` pipeline

- Status: [ ] Not started
- Acceptance Criteria
  - [ ] S4 — `ingestRulebook(documentId)` populates chunks with embeddings and marks edition ready
    - Calling an ingest function like `ingestRulebook({ documentId })`:
      - Downloads the rulebook PDF, storing the raw file in Convex File Storage.
      - Uses Reducto (or equivalent) to parse the rulebook into text chunks that include page numbers and, where available, section path metadata.
      - Calls Workers AI to generate embeddings for each chunk and writes them to the `chunks` collection with references to the `document` and `gameEdition`.
      - Sets a simple “ready” flag on the associated `gameEdition` (for example, `isRulesReady: true`), without introducing a complex multi-state pipeline yet.
    - After a successful run, a sample query over `chunks` for that edition returns non-empty results with reasonable page metadata.
- Desired Output (optional)
  - An `ingestRulebook` function that can be triggered for the Game #1 document and leaves Convex in a state where chunks + embeddings are present and the edition is marked ready.

### T05 — Implement `askGameQuestion({ editionId, question })` with minimal logging

- Status: [ ] Not started
- Acceptance Criteria
  - [ ] S5 — `askGameQuestion({ editionId, question })` returns an answer with citations and logs basic telemetry
    - Given an `editionId` that has `isRulesReady = true` and an English `question`:
      - The backend function performs vector search over `chunks` scoped to that edition to pick relevant rulebook chunks.
      - It calls OpenAI via the Cloudflare AI Gateway with a prompt that:
        - Treats the rulebook text as authoritative.
        - Asks for a concise ruling followed by citations.
      - The function returns a structured payload such as:
        - `{ ruling, answer, citations: [{ documentTitle, pageStart, pageEnd?, sectionPath? }] }`.
    - Each call to `askGameQuestion` inserts a log/message entry that captures at least:
      - `editionId`, `question`, `createdAt`.
      - Basic telemetry such as `latencyMs`, `tokensIn`, `tokensOut` (values can be approximated; they do not need to be exact).
    - For a small set of basic rules questions (chosen manually), the responses are internally verified to have:
      - No glaring rule mistakes based on the actual rulebook.
      - At least one citation pointing to the correct rulebook and plausible page(s).
- Desired Output (optional)
  - An `askGameQuestion` function that can be called from scripts or future Web/Admin features, plus a simple way to inspect stored logs/messages during development.

### T06 — Dev harness to run F001 end-to-end

- Status: [ ] Not started
- Acceptance Criteria
  - [ ] S6 — Dev harness validates the single-game flow
    - A simple dev-only script or Convex action exists that:
      - Runs the seed action once for Game #1 (if not already seeded).
      - Runs `ingestRulebook` for the rulebook document.
      - Calls `askGameQuestion` for at least 2–3 representative rules questions and prints their answers + citations for manual inspection.
    - Running this harness from the dev environment is documented (at least in a short note or README entry) so future coders can reproduce the F001 flow end-to-end on their machine.
- Desired Output (optional)
  - A documented dev command or Convex action name that team members can run to validate the F001 flow end-to-end for Game #1.

## Optional Notes

- None yet.
