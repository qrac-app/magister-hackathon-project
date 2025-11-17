# Coding Notes — F006-admin-v0

Date: 2025-11-16 • Coder: AI Assistant

## Plan (approved)

- T01: Admin auth schema + helpers + login + route guards
  - Create admin auth tables (adminUsers, adminSessions) in Convex schema
  - Implement password hashing with Web Crypto API (PBKDF2)
  - Build auth mutations (adminLogin, seedAdminUser) and queries (adminGetCurrentUser)
  - Create assertAdmin helper for authorization gates
  - Build /login route with email+password form
  - Create \_protected layout with session verification
  - Clean up demo content and update root routes

- T02: Queue view implementation
  - Create adminGetQueue Convex query with sorting and filtering
  - Aggregate game editions with pipeline state, scores, and counts
  - Build /queue route with sortable table
  - Implement state filter and real-time updates via Convex subscriptions

- T03: Game detail/progress view
  - Create adminGetGameDetails Convex query
  - Fetch pipeline state, ingest jobs, documents, and errors
  - Build /games/$gameId route with:
    - Pipeline status visualization
    - Job timeline with status icons and durations
    - Error panel (when present)
    - Discovered documents list with external links

- T04: Source candidates + approval workflow
  - Create adminGetEditionCandidates query (though redundant with game details)
  - Create adminApproveEditionSources mutation
  - Add candidate selection UI to game detail page:
    - Radio buttons for rulebook selection (required)
    - Checkboxes for forum selection (0-2, optional)
    - Approve & Start Ingest button
  - Mutation creates documents, transitions state, and queues ingest job

## Summary

Implemented complete F006 Admin v0 feature:

- Simple Convex-based auth (replaced Better Auth per design change)
- Password hashing with PBKDF2 (100k iterations, random salt)
- Admin-only routes with session validation
- Queue view with sortable columns and state filtering
- Game detail view with pipeline visualization and job timeline
- Source candidate approval workflow

All routes are protected via \_protected layout that validates sessions on every access.
All Convex admin functions use assertAdmin helper to enforce authorization.

## Doc updates needed

None. All policy files (structure.rules.json, commands.json, quick.config.json) remain unchanged.

## Commands used

Commands were identified in `docs/agents/commands.json`:

- dev: `bun run -F web dev` (or admin variant)
- test: `bun run -F web test && bun run -F admin test`
- lint: `bun run -F web lint && bun run -F admin lint`
- typecheck: `bun x tsc --noEmit`
- convexDev: `bun run convex:dev`
- convexCodegen: `bun run convex:codegen`

Note: Convex codegen requires CONVEX_DEPLOYMENT to be set. Will be configured when running `convex dev`.

## Blockers & Resolutions

- B1: Convex codegen failed due to missing CONVEX_DEPLOYMENT env var
  - Resolution: Deferred until deployment setup; types will generate when user runs `convex dev`

- B2: Better Auth complexity vs. timeline
  - Resolution: User approved switch to simple Convex-based auth with password hashing

## Improvements / Follow-ups

- I1: Password reset flow (out of scope for Admin v0)
- I2: Session cleanup cron job to remove expired sessions
- I3: Audit log for admin actions (noted as F008 candidate in design)
- I4: Actual Trigger.dev integration for ingest pipeline (TODO comment added in approval mutation)
- I5: WebSocket or polling for real-time job updates (Convex subscriptions handle this partially)
- I6: Retry/bump priority UI (noted as post-MVP in PRD)

## File Changes

### Convex (backend)

- `convex/schema.ts` — Added adminUsers, adminSessions, ingestJobs tables; extended gameEditions with pipeline tracking
- `convex/adminAuth.ts` — Auth helpers: adminLogin, adminGetCurrentUser, adminLogout, assertAdmin, seedAdminUser
- `convex/adminQueue.ts` — Queue query with sorting and filtering
- `convex/adminGameDetails.ts` — Game detail query with jobs, docs, errors
- `convex/adminCandidates.ts` — Candidates query and approval mutation

### Admin App (frontend)

- `apps/admin/src/lib/auth.ts` — Client-side session token helpers
- `apps/admin/src/routes/login.tsx` — Login page with form
- `apps/admin/src/routes/_protected.tsx` — Protected layout with session validation and nav
- `apps/admin/src/routes/_protected/queue.tsx` — Queue table with sorting and filtering
- `apps/admin/src/routes/_protected/games.$gameId.tsx` — Game detail page with candidates UI
- `apps/admin/src/routes/index.tsx` — Redirect to /queue
- `apps/admin/src/routes/__root.tsx` — Removed demo header, updated title
- Deleted: `apps/admin/src/routes/demo/` — Removed all demo content

### Documentation

- `docs/current/F006-admin-v0/design.md` — Updated auth section, marked open questions resolved
- `docs/current/F006-admin-v0/coding-notes.md` — This file

## Testing Notes

Manual testing required:

1. Seed admin user via Convex dashboard or mutation with ADMIN_SEED_SECRET
2. Test login flow: invalid credentials, valid credentials, session persistence
3. Test protected routes: redirect to login when unauthenticated
4. Test queue: sorting, filtering, navigation to game detail
5. Test game detail: pipeline display, job timeline, error panel
6. Test candidate approval: selection validation, mutation success, state transition

Unit tests and E2E tests are out of scope for Admin v0.
