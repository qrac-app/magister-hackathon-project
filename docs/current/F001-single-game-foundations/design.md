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
    - Future tasks (T03 and T07) use these values as inputs; changing Game #1 later requires updating this section.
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

### T04 — Reducto-backed rulebook storage, parsing, and webhooks

- Status: [x] Done
- Acceptance Criteria
  - [ ] S4 — Reducto manages rulebook storage and parsing, with Admin webhook integration
    - Given a `documentId` whose Convex record includes the canonical publisher rulebook URL from T01/T03:
      - Backend code can start a Reducto parse job (preferably via `parse_async`) using either the official Reducto Node.js SDK or a thin HTTP client against `https://platform.reducto.ai`, with:
        - `input` set to the public rulebook URL (no manual download step).
        - `retrieval.chunking.chunk_mode` configured for page/section-aware chunks (for example, `page_sections` or `variable`) and `embedding_optimized = true`.
        - `settings.persist_results = true` so Reducto keeps the processed artifact, and optionally `settings.force_url_result = true` so large parse results are returned via a presigned URL.
        - `async.webhook` configured with `mode = "direct"`, `url = "<Admin base>/api/webhooks/reducto"`, and `metadata` containing at least `documentId` and the associated `editionId`.
      - The system does not store the raw PDF bytes in Convex File Storage; instead, the relevant Convex record(s) store only Reducto identifiers and URLs, such as:
        - `reductoJobId` (from the initial parse call),
        - `reductoPdfUrl` (from `ParseResponse.pdf_url` when available),
        - and, when applicable, a pointer to the full parse result (for example, a `UrlResult.url`).
      - The Admin app exposes a webhook endpoint at `POST /api/webhooks/reducto` that:
        - Validates incoming requests according to Reducto’s recommended auth mechanism (for example, secret header or Svix) and rejects obviously invalid payloads.
        - Reads `job_id`, `status`, `metadata`, and the parse `result` (handling both inline `FullResult` and `UrlResult` by fetching the presigned URL when needed).
        - For successful parse jobs, forwards the structured result and identifiers into Convex (for example, via an action) so that a later task can turn Reducto chunks into Convex `chunks` rows and embeddings.
    - After a successful end-to-end run of this task for Game #1, we can:
      - Inspect Convex to see Reducto identifiers and URLs attached to the Game #1 rulebook document, and
      - Confirm that the Admin webhook receives and logs at least one real parse callback for that document (even if embeddings and `isRulesReady` are handled in a later task).
- Desired Output (optional)
  - A small internal “Reducto service” abstraction that:
    - Centralizes configuration for Reducto API calls and auth (including the choice of Node.js SDK vs direct HTTP),
    - Encodes the contract for `parse_async` inputs (URL-based `input`, chunking/retrieval settings, webhook `metadata` fields),
    - And documents which parts of Reducto responses we rely on for downstream tasks (for example, `pdf_url`, `result.chunks[*].embed`, `result.chunks[*].blocks[*].bbox.page`).

### T05 — Implement `ingestRulebook(documentId)` pipeline using Reducto output

- Status: [x] Done
- Acceptance Criteria
  - [x] S5 — `ingestRulebook(documentId)` populates Convex chunks with embeddings and marks the edition ready
    - Calling an ingest function like `ingestRulebook({ documentId })`:
      - Uses the Reducto integration from T04 (job identifiers, `pdf_url`, and parse result pointers) instead of downloading or storing the PDF directly in Convex.
      - Retrieves or receives the parsed rulebook from Reducto (handling both inline `FullResult` and presigned-URL `UrlResult`), and converts Reducto `ParseChunk` records into Convex `chunks` rows that include:
        - Chunk text suitable for retrieval (typically `embed`), and
        - Page metadata derived from `ParseBlock.bbox.page` / `original_page`, and an optional section label based on relevant block types (for example, “Section Header”).
      - Calls Workers AI to generate embeddings for each chunk and writes them to the `chunks` collection with references to the `document` and `gameEdition`.
      - Sets a simple “ready” flag on the associated `gameEdition` (for example, `isRulesReady: true`), without introducing a complex multi-state pipeline yet.
    - After a successful run for Game #1, a sample query over `chunks` for that edition returns non-empty results with reasonable page metadata and embeddings present.
- Desired Output (optional)
  - An `ingestRulebook` function (Convex action or script) that can be triggered for the Game #1 document and leaves Convex in a state where chunks + embeddings are present and the edition is marked ready, relying on Reducto for storage/parsing and Workers AI for embeddings.

### T06 — Add OpenAI client abstraction for backend/web use

- Status: [x] Done
- Acceptance Criteria
  - [x] S6 — A shared OpenAI helper exists for server-side requests
    - Provides a single function that wraps the Vercel AI SDK (or similar) for calling OpenAI with configurable models/temperature.
    - Reads API keys from environment variables and supports both streaming and non-streaming modes.
    - Includes basic error handling and retries so upstream code doesn’t need to reimplement request plumbing.
- Desired Output (optional)
  - Package or module with TypeScript types/tests documenting how Convex/web code should import the helper.

### T07 — Implement `askGameQuestion({ editionId, question })` with minimal logging

- Status: [x] Done
- Acceptance Criteria
  - [x] S7 — `askGameQuestion({ editionId, question })` returns an answer with citations and logs basic telemetry
    - Given an `editionId` that has `isRulesReady = true` and an English `question`:
      - The backend function performs vector search over `chunks` scoped to that edition to pick relevant rulebook chunks.
      - It calls OpenAI via the Cloudflare AI Gateway with a prompt that:
        - Treats the rulebook text as authoritative.
        - Asks for a concise ruling followed by citations.
      - The function returns a structured payload such as:
        - `{ ruling, answer, citations: [{ documentTitle, pageStart, pageEnd?, sectionPath? }] }`.
    - For a small set of basic rules questions (chosen manually), the responses are internally verified to have:
      - No glaring rule mistakes based on the actual rulebook.
      - At least one citation pointing to the correct rulebook and plausible page(s).
- Desired Output (optional)
  - An `askGameQuestion` function that can be called from scripts or future Web/Admin features, plus a simple way to inspect stored logs/messages during development.

### T07 — Dev harness to run F001 end-to-end

- Status: [x] Done
- Acceptance Criteria
  - [x] S7 — Dev harness validates the single-game flow
    - A simple dev-only script or Convex action exists that:
      - Runs the seed action once for Game #1 (if not already seeded).
      - Runs `ingestRulebook` for the rulebook document.
      - Calls `askGameQuestion` for at least 2–3 representative rules questions and prints their answers + citations for manual inspection.
    - Running this harness from the dev environment is documented (at least in a short note or README entry) so future coders can reproduce the F001 flow end-to-end on their machine.
- Desired Output (optional)
  - Added `scripts/run-f001-harness.ts`. Run with `CONVEX_URL=<https://deployment.convex.cloud> bun run scripts/run-f001-harness.ts [--questions="q1;q2;..."]` to seed, ingest, and ask the canonical sample questions end-to-end. Use `--skip-seed`, `--skip-ingest`, or `--skip-ask` when you only need a subset of the pipeline.

## Optional Notes

- None yet.
