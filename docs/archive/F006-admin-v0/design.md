# Planner — F006 Admin v0 (monitor & approve)

Date: 2025-11-16 • Planner

## Description

- Barebones Admin app so devs/ops can see ingestion status and queues without living in the Convex dashboard.
- Focus on minimal, internal-only workflows for monitoring and approving game ingestion; no public-facing features.
- Authentication and authorization are handled via Better Auth integrated with Convex, with a small allow-listed set of admin users.

## Goal

- The smallest outcome: an internal-only Admin surface in `apps/admin` where an authenticated admin can:
  - Log in via Better Auth.
  - View a queue of games and their ingestion pipeline state.
  - Drill into a single game to see progress and recent errors.
  - Review Firecrawl-discovered source candidates and approve a rulebook (and optionally forums) to start ingest.

## Task Status Legend

- [ ] Not started
- [~] In progress
- [x] Done

## Tasks & Acceptance Criteria (T## with Scenario IDs)

### T01 — Simple admin auth & route gating

- Status: [x] Done
- Acceptance Criteria
  - [x] S1 — Admin auth schema and helpers exist in Convex
    - Convex schema includes:
      - `adminUsers` table with: `email`, `passwordHash`, `name?`, `role` (`"admin" | "ops" | "viewer"`), `disabled`, timestamps (`createdAt`, `lastLoginAt?`)
      - `adminSessions` table with: `adminUserId`, `token` (random secure string), `expiresAt`, `createdAt`, `ipHash?`
    - Convex has auth helper functions:
      - `adminLogin` mutation: accepts email+password, returns session token on success
      - `adminGetCurrentUser` query: accepts session token, returns admin user or null
      - `assertAdmin` helper: throws error if caller lacks valid admin session
    - Password hashing uses a secure approach (bcrypt equivalent or Web Crypto API)
  - [x] S2 — Admin user seeding via env-gated mutation
    - A Convex mutation `seedAdminUser` exists that:
      - Checks for a required env var (e.g., `ADMIN_SEED_SECRET`) to prevent unauthorized access
      - Accepts email, password, name, role
      - Creates admin user with hashed password (idempotent: skips if email exists)
    - Seed script or instructions exist in `convex/README.md` for provisioning initial admin users
  - [x] S3 — Admin login route exists with simple email+password form
    - The existing `apps/admin` TanStack Start app exposes a `/login` route that:
      - Shows a simple email+password login form (no signup option)
      - Calls the Convex `adminLogin` mutation on submit
      - On success, stores the session token in a secure, HttpOnly cookie (or session storage as fallback)
      - Shows a clear "signups disabled" / "contact devs to be added" message below the form
  - [x] S4 — Admin routes are gated and the admin app is gutted to F006 surfaces
    - All protected routes in `apps/admin` are wrapped in a layout/guard that:
      - Redirects unauthenticated users to `/login`
      - Checks session validity via Convex on each protected route access
    - Existing boilerplate/demo content in `apps/admin` is removed or disabled so that the app only exposes:
      - `/login` (public)
      - `/queue` (protected)
      - `/games/[id]` (protected)
    - Any remaining shared layout/components are minimal and focused on the Admin v0 use cases (no leftover marketing/demo UI)

### T02 — Queue view (`/queue`)

- Status: [x] Done
- Acceptance Criteria
  - [x] S5 — Convex queue query aggregates key ingest signals
    - A Convex query (e.g., `adminGetQueue`) returns a list of games/editions that:
      - Includes for each row: game name, year (or edition label), `popularityScore`, submission count, recent query count (e.g., last 7 days), pipeline state, progress %, and last updated timestamp.
      - Draws data from the existing F001/F002/F003 collections (e.g., `gameTitles`, `gameEditions`, `documents`, `messages`, ingest tracking tables) without duplicating state.
      - Is restricted to admin callers via the T01 authorization gate.
  - [x] S6 — `/queue` shows a sortable queue table
    - The `/admin/queue` route renders a table backed by the Convex queue query with:
      - Columns for: name, year/edition, `popularityScore`, submission count, recent query count, pipeline state, progress %, last updated.
      - Default sort by `popularityScore` descending.
      - At least one additional sort option (e.g., by state, last updated).
      - Optional simple filter-by-state control (e.g., queued / ingesting / ready / error) if implementation is straightforward.
    - Clicking a row navigates to `/admin/games/:id` for that game/edition.
    - The route is fully protected by the T01 guard (no content leaks to non-admins).

### T03 — Game progress view (`/games/:id`)

- Status: [x] Done
- Acceptance Criteria
  - [x] S7 — Convex per-game progress query exposes pipeline state, jobs, docs, and errors
    - A Convex query (e.g., `adminGetGameDetails`) accepts a game or edition identifier and returns:
      - Current pipeline state and progress %.
      - A timeline of ingest jobs (job type, state, start timestamp, end timestamp or duration).
      - A list of discovered documents/sources for the game (URL, type such as `rulebook`/`rules_page`/`bgg_game`/`bgg_forum`/`other`, language when known, approximate size).
      - The most recent error for that game/edition (error message, which step failed, when).
    - The query is admin-only via the T01 gate and validates that the requested id exists.
  - [x] S8 — `/games/:id` visualizes pipeline progress and last error
    - The `/admin/games/:id` route renders:
      - A status header summarizing current pipeline state, progress %, and last updated time.
      - A “job timeline” section ordered from most recent to oldest, with clear job type and state badges.
      - A “discovered documents” section listing sources with their type and URL (clickable, opening in a new tab).
      - A “last error” panel (when present) showing the error message and when/where it occurred.
    - The view is read-only for F006: there are no retry buttons, manual state toggles, or destructive actions here.

### T04 — Candidates + approve/start ingest

- Status: [x] Done
- Acceptance Criteria
  - [x] S9 — Convex exposes rulebook/forum candidates for `waiting_admin` editions
    - A Convex query (e.g., `adminGetEditionCandidates`) accepts an edition identifier and:
      - Validates that the edition is in a state such as `waiting_admin` (or equivalent).
      - Returns Firecrawl-driven `sourceCandidates` grouped by `type`, with at least:
        - `rulebook` candidates (URL, confidence, optional title).
        - Optional forum candidates (type `bgg_forum` or similar) with URL and thread/title.
      - Is admin-only via the T01 gate.
  - [x] S10 — Admin UI allows selecting rulebook + optional forum candidates
    - When an edition is in `waiting_admin` state, `/admin/games/:id` includes:
      - A “Rulebook candidates” section where exactly one rulebook URL can be selected.
      - A “Forum candidates” section where 0–2 forum URLs can be selected.
      - A clearly labeled “Approve & Start ingest” button that is only enabled when a rulebook candidate is selected.
    - The UI surfaces confidence scores and enough metadata (titles, types) for a human to make a reasonable choice.
  - [x] S11 — Approve & Start ingest mutation creates documents, transitions state, and enqueues ingest
    - A Convex mutation (e.g., `adminApproveEditionSources`) accepts:
      - An edition identifier.
      - One selected rulebook URL and 0–2 selected forum URLs.
    - On success, the mutation:
      - Creates `documents` records for the selected URLs with appropriate type/metadata.
      - Transitions the edition’s pipeline state from `waiting_admin` to `ingesting_rules` (or the agreed next state).
      - Enqueues the appropriate ingest job (e.g., via Trigger.dev or the existing ingest pipeline).
      - Returns updated edition state so the UI can refresh.
    - The mutation is:
      - Admin-only via the T01 gate.
      - Idempotent enough to tolerate a double-submit without creating duplicate documents or jobs.

## Desired Output (optional)

- A minimal Admin surface in `apps/admin` that:
  - Keeps ops out of the Convex/Trigger.dev dashboards for routine monitoring and approvals.
  - Provides a single place to see ingest status, inspect failures, and kick off ingest for approved candidates.
  - Uses simple Convex-based auth (email+password) to ensure only seeded admins can access protected routes or Convex admin functions.

## Open Questions

- ~~Pipeline state machine~~ **RESOLVED**: Using states `idle`, `queued`, `discovering`, `waiting_admin`, `ingesting`, `ready`, `error`, `skipped`
- ~~Ingest history collection~~ **RESOLVED**: Creating dedicated `ingestJobs` table for job timeline tracking
- ~~Auth approach~~ **RESOLVED**: Using simple email+password stored in Convex (no Better Auth for Admin v0)
- ~~Admin provisioning~~ **RESOLVED**: Using seed script with env var gate (`ADMIN_SEED_SECRET`)

## Out of Scope

- Advanced admin mutations, bulk operations, or arbitrary state overrides.
- Full audit log UI, webhook history inspector, or retry UX (these are candidates for F008).
- Any public-facing admin or self-service user management flows.
- Non-admin-facing auth features (e.g., public user signup) tied to Better Auth.
