# Roadmap — magister

## Conventions

- Feature IDs: `F###` (e.g., F001).
- Slugs: kebab‑case. Feature slug: `F###-<feature>`.
- Branches: default `feat/F###-<feature>`; task branches live under the feature branch as defined in `docs/agents/state.json`.
- Feature docs: ephemeral under `docs/current/` while active (see AGENTS.md). Do not create per‑feature folders; overwrite `docs/current/design.md` per task.
- Status values: planned | in_progress | blocked | handoff | done.

--
Legend: [x] done • [>] in progress • [ ] pending

## v0 Cutline (public MVP, free, Top‑10 only)

1. [ ] F001 - Single‑game foundations (backend & RAG)
2. [ ] F002 - Firecrawl integration (URL discovery)
3. [ ] F003 - Top‑10 auto seeding (backend pipeline)
4. [ ] F004 - Web Alpha (chat)
5. [ ] F005 - Public Web MVP (web)
6. [ ] F006 - Admin v0 (monitor & approve)

## F001 - Single‑game foundations (backend & RAG)

- Status: planned
- Goal: Ingest and answer rules for exactly one chosen game, end‑to‑end, with citations, before scaling to more titles.
- Scope:
  - Convex base schema for the first game:
    - `publishers` collection with fields such as `name`, `homepageUrl?`, `rulesBaseUrl?`, timestamps.
    - `gameTitles` including `publisherId?` and basic metadata (name, slug, imageUrl?).
    - `gameEditions` for the chosen game (base edition, `isCurrent = true`).
    - `documents` for the rulebook PDF.
    - `chunks` to hold parsed text + embeddings + page/section metadata.
    - A minimal `messages`/logs collection for question/answer storage.
  - Manual ingest for Game #1:
    - Script or Convex action that accepts `{ title, publisherId, rulebookUrl, imageUrl? }`.
    - Creates `gameTitle`, `gameEdition` (kind=base, `isCurrent=true`), and a `document` row for the rulebook.
    - `ingestRulebook(documentId)`:
      - Download PDF and store in Convex File Storage.
      - Parse with Reducto into chunks with page/section data.
      - Call Workers AI to generate embeddings and write to `chunks`.
      - Mark the edition with a simple “ready” flag (no complex state machine yet).
  - Question → answer function:
    - A single backend entry point such as `askGameQuestion({ editionId, question })`.
    - Performs vector search over `chunks` for that edition.
    - Calls OpenAI via Cloudflare AI Gateway (fixed model) to generate an answer.
    - Returns `{ answer, citations[] }` where each citation references the rulebook document and page/section.
- Out of scope:
  - Top‑10 ingestion, Trigger.dev, BGG forums, Admin UI, Web UI, localization, rate limiting, waitlist, and billing.

## F002 - Firecrawl integration (URL discovery)

- Status: planned
- Goal: Given a game name (and optional hints), use Firecrawl to automatically discover the key URLs for that game (publisher site, rules/resources pages, rulebook, BGG game page, and candidate forums) and persist them for later ingestion.
- Scope:
  - Firecrawl client integration:
    - Configure and authenticate a Firecrawl client suitable for backend/Trigger.dev usage.
    - Provide a small wrapper function (e.g., `discoverSourcesForGame(editionId, gameName, hints?)`) that encapsulates search + crawl parameters.
  - URL discovery:
    - For each game/edition, use Firecrawl’s search + crawl abilities to:
      - Find the likely publisher site and rules/resources page(s) from the game name.
      - Find official‑looking rulebook URLs (PDF or HTML).
      - Find the BGG game page URL for that title.
      - Optionally find candidate BGG forum URLs related to rules discussions.
    - Receive a set of discovered URLs with metadata (content type, language hints, title/snippet).
    - Classify candidates into broad types such as `publisher_home`, `rules_page`, `rulebook`, `bgg_game`, `bgg_forum`, or `other` based on URL patterns and Firecrawl metadata.
  - Persistence:
    - Store candidates in a dedicated collection (e.g., `sourceCandidates`) keyed by game/edition with fields like:
      - `url`, `type` (`publisher_home` | `rules_page` | `rulebook` | `bgg_game` | `bgg_forum` | `other`), `confidence`, `title?`, `language?`, `discoveredAt`.
    - Ensure candidates can be consumed later by:
      - F003 (Top‑10 auto seeding) for automatic rulebook selection.
      - F006+ (Admin / Forum features) for manual approval and forum scraping.
- Out of scope:
  - Actually ingesting rulebooks or forums into `documents`/`chunks`.
  - Trigger.dev job orchestration, Admin UI for candidate review, and any Web UI changes.

## F003 - Top‑10 auto seeding (backend pipeline)

- Status: planned
- Goal: Automatically ingest the remaining Top‑10 games by name, using F001’s ingest pipeline and F002’s Firecrawl discovery, and track failures.
- Scope:
  - Trigger.dev job `seedInitialGameFromName(name, publisherId?)`:
    - Resolve the given name to a BGG “thing” (id, images, metadata) when possible.
    - Create `gameTitle` + `gameEdition` (base, `isCurrent=true`) for each new game.
    - Call the F002 discovery wrapper with the game name (and any hints such as BGG id or known publisher info) so Firecrawl can find publisher, rulebook, and BGG URLs.
    - For these initial seed games, automatically choose the highest‑confidence `rulebook` candidate from `sourceCandidates` (no admin approval yet).
    - Reuse `ingestRulebook(documentId)` from F001 to parse + chunk + embed and mark each edition as ready.
  - Failure handling:
    - If Firecrawl cannot find any suitable source, mark a simple `no_sources_found` state on the edition and log details.
    - Introduce lightweight error tracking:
      - Wrap jobs with Sentry (or similar) and basic notifications.
      - Store failures in an `ingestErrors` or audit collection so Admin UI can surface them later.
- Out of scope:
  - Web UI, Admin UI, manual approval flows, BGG forum ingestion, retries, and waitlist.

## F004 - Web Alpha (single‑page chat)

- Status: planned
- Goal: Public but minimal alpha where you can pick one of the “ready” games (starting with 1, growing toward Top‑10), ask questions, and get streamed answers with citations.
- Scope:
  - Web UI skeleton in `packages/web`:
    - Single route `/` with simple header (logo + tagline).
    - Chat zone with text input and output panel.
    - Game selection via dropdown or chips for all games marked “ready” (no auto‑detect yet).
  - Web ↔ backend integration:
    - TanStack Start server function (e.g., `api/ask`) accepting `{ text, gameId }`.
    - Pipeline: call Convex RAG retrieve action, call OpenAI via Cloudflare AI Gateway, stream tokens back to browser.
    - Store messages with batched writes using Convex’s streaming pattern.
  - Minimal citations UI:
    - Show document name and page/section.
    - “Sources” footer under each answer.
  - Simple logging/metrics:
    - Log each question/answer with `latencyMs`, `tokensIn`, `tokensOut`, `gameId`.
    - Basic aggregated metrics endpoint for internal use (questions per game, average latency, error counts).
- Out of scope:
  - Auto game detection, unknown‑game waitlist, localization, rate limiting, BGG forums, Admin UI, auth, and billing.

## F005 - Public Web MVP (web)

- Status: planned
- Goal: First real public MVP with auto game detection, unknown‑game waitlist, localization, rate limiting, and a polished user‑facing experience, still anonymous and free.
- Scope:
  - Game auto‑detection and context UI:
    - Backend/LLM prompt to extract game name(s) from the user question and match against `games.name` / alt names.
    - On multiple matches, ask a simple disambiguation question or show inline choice chips.
    - Display current game name at top of chat; default to latest edition and show edition info near title.
    - Fetch and show a cover image per game (e.g., BGG image URL) as lightweight blurred background or header.
  - Unknown game → waitlist modal:
    - When no known game matches, show a modal explaining the game is unsupported.
    - Collect email + (optional) game title override; create `submissionRequests` with `status = 'queued'`.
    - For now, devs review these in Convex dashboard to decide what to ingest next.
  - Localization & multi‑language I/O:
    - Simple i18n layer for EN/ES/DE/FR/IT covering core UI strings, labels, buttons, helpers, and errors.
    - Detect question language; translate non‑EN questions to English before RAG.
    - Generate English answers; translate back to the user’s language when needed, keeping citations and quoted rules in English.
  - Rate limiting & hardening:
    - Basic per‑IP or per‑session rate limiting at the edge (e.g., Cloudflare): X requests/minute and Y per day.
    - Friendly UX when capped; graceful fallback messaging for upstream failures (OpenAI, Workers AI, Convex).
    - “Couldn’t resolve that; try rephrasing” flows for detection failures.
  - Feedback / contact:
    - Simple feedback entry point (link or `/feedback` route) explaining early launch.
    - Static contact email (e.g., `hello@magister.app`) and optional “Was this answer wrong?” link routing users there.
- Out of scope:
  - Auth, Admin UI, paywall/billing, retry/bump‑priority controls, automated ingestion scheduling, and forum ingestion (owned by F006).

## F006 - Admin v0 (monitor & approve)

- Status: planned
- Goal: Barebones Admin app so devs/ops can see ingestion status and queues without living in the Convex dashboard.
- Scope:
  - Admin auth (no signups):
    - Minimal allow‑list auth backed by `adminUsers` collection.
    - Login form (email + password or magic link).
    - No signup route; direct hits show 404 or “signups disabled.”
  - Queue view:
    - Route like `/admin/queue` listing games with: name, year, `popularityScore`, submission count, recent query count (e.g., last 7 days), pipeline state, progress %, last updated.
    - Default sort by score descending.
  - Progress view:
    - Route like `/admin/games/:id` showing current pipeline state and progress, timeline of ingest jobs with durations, discovered documents (source URLs, languages, sizes), and last error (if any).
    - Read‑only for MVP; retries and manual ingest actions may remain scripts/Convex console.
  - Candidates + approve/start:
    - For editions with state such as `waiting_admin`, show Firecrawl‑discovered candidates:
      - Rulebook candidate list (URL, confidence).
      - Optional forum candidates list (URL, thread title).
    - Allow selecting 1 rulebook URL and optionally 1–2 forum URLs for later forum ingestion.
    - Single “Approve & Start ingest” action that:
      - Creates `documents` records for selected URLs.
      - Transitions state `waiting_admin → ingesting_rules`.
      - Enqueues the appropriate Trigger.dev job; on success, marks state `ready_rules`.
- Out of scope:
  - Advanced admin mutations, audit logs UI, webhooks history, retries, manual game creation forms, and any public‑facing admin features.

## F007 - Forum v1 (curated community context)

- Status: planned
- Goal: Ingest a small, curated set of forum threads per game as clearly labeled, lower‑priority context for edge cases and ambiguous rules.
- Scope:
  - Admin UX:
    - In the game detail/candidate view, allow selecting 1–2 vetted forum URLs for ingestion per game.
  - Backend ingestion:
    - Use Firecrawl or a scraper to fetch selected threads.
    - Break threads into Q/A or post‑level chunks.
    - Store as `chunks` with fields like `sourceType = 'forum'`, `isOfficial = false`, and a simple `forumScore`.
  - RAG behavior:
    - Update prompts so rulebooks/official FAQs/errata are always preferred over forums.
    - Use forum chunks only when rules do not clearly answer; label any answer based primarily on forums as “community consensus” in the response.
- Out of scope:
  - Complex consensus heuristics, special forum ranking logic beyond basic scoring, and additional Admin UI beyond selection + status display.

## F008 - Retries & manual add

- Status: planned
- Goal: Provide basic controls to retry failed ingests and manually add new games into the pipeline.
- Scope:
  - Manual add:
    - Either documented scripts or a small Admin form to create a `gameTitle` + `gameEdition` (and optional `publisherId`, `imageUrl`) and place it into a queued/waiting state.
  - Retries:
    - For games in `error` or similar failure states, add a “Retry last step” action on the Admin game detail view.
    - Reset state back to `queued` or `discovering` and re‑enqueue the appropriate Trigger.dev job.
- Out of scope:
  - Full workflow editing, arbitrary state overrides, bulk retries, or complex scheduling.

## Suggested execution order

- Ship F001 (single‑game foundations) to ingest and answer rules for one chosen game.
- Ship F002 (Firecrawl integration) so the backend can discover rulebook and forum URLs automatically.
- Ship F003 (Top‑10 auto seeding) to scale the backend pipeline to the remaining seed games.
- Ship F004 (Web Alpha) with manual game selection and basic citations over the “ready” games.
- Layer F005 (Public Web MVP) features once alpha is stable: auto game detection, waitlist, localization, and rate limiting.
- Ship F006 (Admin v0) to give devs a minimal operational dashboard with approve/start flows.
- Consider F007 (Forum v1) and F008 (Retries & manual add) as v1+ enhancements after the public MVP is live.

Notes

- Check the box at the feature line when the Reviewer marks it done.
- Keep this file feature-level; task details live in `docs/current/F###-<feature>/design.md` during active work.
