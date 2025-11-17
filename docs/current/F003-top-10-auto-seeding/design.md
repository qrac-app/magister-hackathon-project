# Planner — F003 Top‑10 auto seeding (prepare & admin‑gated ingest, v1)
Date: 2025-11-17 • Planner

## Description

Enable operators to seed new games one at a time by name using the existing backend pipeline: a Convex action prepares a game by running Firecrawl discovery and populating game metadata and source candidates, then the Admin dashboard lets an operator review/adjust that metadata and explicitly trigger the existing ingest + embeddings job for the chosen rulebook. This lays the groundwork for later Top‑10 automation while keeping humans in the loop for the first set of games.

## Goal

From the Convex console/CLI, an operator can call a single “prepare game from name” function, then visit the Admin dashboard to (a) see the newly prepared game with discovered candidates and pipeline state and (b) click an “activate ingest” button that runs the existing ingest pipeline and moves the game into a “ready” state when successful. No BGG API calls are involved; discovery is Firecrawl‑only. Newly created titles start inactive and only become active after embeddings are created for at least one edition.

## Task Status Legend

- [ ] Not started  
- [~] In progress  
- [x] Done  

## Tasks & Acceptance Criteria (T## with Scenario IDs)

### T01 — Prepare game from name (Firecrawl discovery only)

Status: [~] In progress

- Acceptance Criteria  
  - [ ] S1 — Convex action to prepare a game by name  
    - There is a Convex action (e.g. `prepareGameFromName(name, publisherId?)`) callable from the Convex console/CLI.  
    - Input: a human‑readable game name string and optional `publisherId`.  
    - The action is idempotent per name: re‑running it for the same game does not create duplicate titles/editions or candidates.  
  - [ ] S2 — Game title and base edition created or reused, title stays inactive  
    - If no `gameTitle` exists for that name, the action creates a new `gameTitle` with at least: `name`, generated `slug`, optional `publisherNames` / `imageUrl?`, `isActive = false`, and timestamps.  
    - If a `gameTitle` already exists, it is reused and not duplicated; the action does not flip `isActive` to `true` here.  
    - A base `gameEdition` (kind=`"base"`, `isCurrent=true`) exists for the title after the action completes; if one already existed, it is reused rather than duplicated.  
  - [ ] S3 — Firecrawl discovery is invoked for the edition  
    - The action calls the existing F002 Firecrawl discovery wrapper with the edition’s game name (and any obvious hints like publisher name if available), without using the BGG API.  
    - On success, the wrapper writes or updates a set of `sourceCandidates` records for the edition (stored on `gameEditions.sourceCandidates`), including at least `url`, `type`, `confidence`, and timestamps.  
    - If Firecrawl fails or returns no candidates, the action records a failure reason (e.g. `firecrawl_failed` or `no_candidates_found`) in a way the Admin view can eventually inspect (e.g. on the edition’s pipeline state or in an ingest/audit record), but it does not crash the whole process silently.  
  - [ ] S4 — Pipeline state moves to `waiting_admin`  
    - The edition has a simple pipeline state field that is updated by the action (e.g. `discovering` while Firecrawl runs, then `waiting_admin` when candidates are ready for review).  
    - In the “happy path”, after `prepareGameFromName` completes successfully, the edition is left in `waiting_admin` and no ingest has been triggered yet.  
    - In failure paths, the edition’s state is set to an appropriate failure value (e.g. `error`) and the error is captured in text form for later inspection.  
  - [ ] S5 — No ingest or embeddings triggered yet  
    - The action does not call the ingest pipeline; it stops after discovery and state update.  
    - No new `documents` or `chunks` are created by T01; the system is in a “ready for admin review” state rather than a “ready to answer questions” state.  

- Desired Output (optional)  
  - A documented Convex action `prepareGameFromName` that the operator can call with a game name from the console/CLI, a clear edition pipeline state transition to `waiting_admin` (or a failure state) visible in Convex data, and a newly created `gameTitle` that remains inactive until ingest succeeds.

---

### T02 — Admin‑activated ingest using existing pipeline

Status: [ ] Not started

- Acceptance Criteria  
  - [ ] S1 — Admin can see prepared games awaiting review  
    - In the Admin app, there is a way to view games/editions whose pipeline state is `waiting_admin`.  
    - For a `waiting_admin` edition prepared by T01, the Admin UI shows: game name, edition label, and current pipeline state.  
    - The view includes the Firecrawl‑discovered `sourceCandidates` for that edition (at least rulebook‑like candidates if present).  
  - [ ] S2 — Admin can inspect and adjust metadata and rulebook choice  
    - On the same Admin screen (or a linked detail view), the operator can see the candidate URLs with type and confidence.  
    - The operator can select exactly one candidate to treat as the official rulebook URL for this edition.  
    - If necessary, the operator can override the URL (e.g. paste a corrected rulebook link) before activation.  
    - Any edits/selection are persisted so they can be revisited if the ingest fails.  
  - [ ] S3 — “Activate ingest” button wired to existing ingest pipeline  
    - For a `waiting_admin` edition with a chosen rulebook URL, the Admin view exposes a clear “Activate ingest” (or equivalent) button.  
    - Clicking the button creates or links a `document` record representing the chosen rulebook URL for that edition, consistent with the F001 design (type `rulebook`, language `"en"`, etc.).  
    - The existing ingest pipeline entry point used in F001 (e.g. `ingestRulebook(documentId)` or equivalent) is called for that document; no new ingest logic is reimplemented here.  
  - [ ] S4 — Edition state transitions across ingest  
    - When ingest starts, the edition pipeline state is updated to something like `ingesting`.  
    - On successful completion of the ingest pipeline, the edition becomes `isRulesReady = true` and its pipeline state is updated to `ready` (or the existing “ready to answer questions” state in the system).  
    - On failure, the state moves to a failure value such as `error`, and an error message is recorded (e.g. in an ingest/audit record or on the pipeline object) with enough information for an operator to understand what went wrong.  
  - [ ] S5 — Admin can see ingest outcome  
    - After activation, the Admin UI reflects the latest state (`ingesting`, `ready`, or `error`) without needing to inspect Convex manually.  
    - For failures, the Admin view surfaces a short error summary (even if detailed logs remain in Convex or logs).  
    - At least one end‑to‑end test case is exercised manually: a new game is prepared via `prepareGameFromName`, reviewed in Admin, activated, and ends in a ready state with a visible state change.  
  - [ ] S6 — Title activation is tied to a ready edition  
    - Newly created `gameTitle` rows remain with `isActive = false` through preparation and admin approval.  
    - When the first edition for a title successfully completes ingest (embeddings written, `isRulesReady = true`), the parent `gameTitle.isActive` flips to `true`.  
    - Later changes to editions (additional rulebooks, forum documents, retries) do not unset `isActive`; it continues to mean “this title is playable in magister”.  

- Desired Output (optional)  
  - An Admin flow where an operator can start from a prepared game in `waiting_admin`, choose/adjust the rulebook URL, click “Activate ingest”, and see the edition move to a ready state while the parent title becomes active only after embeddings exist.

---

### T03 — Firecrawl official name extraction (BGG title)

Status: [ ] Not started

- Acceptance Criteria  
  - [ ] S1 — Firecrawl discovery returns an official game name parsed from the BGG page (e.g. `officialName`) alongside existing fields (cover image, publisher site, rulebook candidates).  
  - [ ] S2 — The orchestrator (`discoverGameSourcesByName`) surfaces `officialName` in its return payload; existing fields remain unchanged.  
  - [ ] S3 — BGG page scraping captures the title from metadata (e.g. `og:title`/`title`) without requiring BGG API calls.  
  - [ ] S4 — Unit tests updated to assert `officialName` in the happy path while keeping negative paths stable.  

- Desired Output (optional)  
  - Firecrawl package returns `officialName` when available from the BGG page; tests cover the field; no behavioral change to ingest/pipeline wiring.

---

## Optional Notes

- Future F003 work (not in this task):  
  - Add a Convex action to seed a curated Top‑10 list by repeatedly calling `prepareGameFromName` and later activating ingest on each game.  
  - Add richer failure/audit logging (e.g. an `ingestErrors` collection with per‑run entries) and optional external alerts (Sentry or similar).  
- This spec intentionally avoids BGG API integration; all discovery is handled via the existing Firecrawl wrapper described in F002.  
- For the first implementation, it is acceptable that `prepareGameFromName` is only callable from the Convex console/CLI; a nicer Admin “Add game by name” entry point can be added later.  
