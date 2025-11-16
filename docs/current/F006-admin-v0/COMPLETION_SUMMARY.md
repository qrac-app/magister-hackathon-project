# F006 Admin v0 — Completion Summary

**Date**: 2025-11-16  
**Status**: ✅ Complete  
**Branch**: `feat/F006-admin-v0` (in worktree: `magister-f006`)

## What Was Built

### ✅ T01 — Simple Admin Auth & Route Gating
- **Convex Schema**: Added `adminUsers` and `adminSessions` tables with proper indexes
- **Auth Functions**: 
  - `adminLogin`: Email+password authentication returning session token
  - `adminGetCurrentUser`: Session validation
  - `assertAdmin`: Authorization helper
  - `seedAdminUser`: Admin provisioning with `ADMIN_SEED_SECRET` env gate
- **Password Security**: PBKDF2 with SHA-256 (100k iterations)
- **Routes**: 
  - `/login` - Public login page with email+password form
  - Protected layout (`_protected`) with auth guard and session validation
  - Auto-redirect to `/login` for unauthenticated users

### ✅ T02 — Queue View
- **Convex Query**: `adminGetQueue` aggregates game editions with:
  - Game name, edition, popularity score
  - Submission count, recent query count
  - Pipeline state, progress %, last updated
  - Sorting and filtering capabilities
- **UI**: Sortable table at `/queue` with:
  - All required columns
  - Multiple sort options (popularity, state, last updated)
  - State filtering
  - Click-through to game details

### ✅ T03 — Game Progress View
- **Convex Query**: `adminGetGameDetails` returns:
  - Current pipeline state and progress
  - Job timeline from `ingestJobs` table
  - Discovered documents list
  - Most recent error details
- **UI**: `/games/:id` displays:
  - Status header with state badge
  - Job timeline with step-by-step progress
  - Discovered documents section
  - Error panel (when present)

### ✅ T04 — Candidates + Approve/Start Ingest
- **Convex Functions**:
  - `adminGetEditionCandidates`: Returns Firecrawl-discovered sources
  - `adminApproveEditionSources`: Creates documents, transitions state, enqueues ingest
- **UI**: Candidate selection interface with:
  - Rulebook candidates (select 1 required)
  - Forum candidates (select 0-2 optional)
  - "Approve & Start Ingest" button
  - Idempotent approval handling

## Schema Extensions

### New Tables
```typescript
adminUsers: {
  email: string (indexed)
  passwordHash: string
  name?: string
  role: "admin" | "ops" | "viewer"
  disabled: boolean
  createdAt: number
  lastLoginAt?: number
}

adminSessions: {
  adminUserId: Id<"adminUsers">
  token: string (indexed)
  expiresAt: number
  createdAt: number
  ipHash?: string
}

ingestJobs: {
  gameEditionId: Id<"gameEditions"> (indexed)
  step: string
  status: "pending" | "running" | "completed" | "failed" (indexed)
  startedAt?: number
  finishedAt?: number
  attempt: number
  errorMessage?: string
  metadata?: object
  createdAt: number
}
```

### Extended Tables
```typescript
gameEditions.pipeline: {
  state: "idle" | "queued" | "discovering" | "waiting_admin" | "ingesting" | "ready" | "error" | "skipped"
  progress?: number (0-100)
  lastUpdatedAt?: number
  errorMessage?: string
}

gameEditions.sourceCandidates: Array<{
  type: "rulebook" | "forum" | "faq"
  url: string
  confidence?: number
  title?: string
  discoveredAt: number
}>

gameEditions: {
  submissionCount: number
  recentQueryCount: number
  popularityScore: number
}
```

## Key Technical Decisions

1. **Auth Approach**: Simple Convex-based email+password instead of Better Auth
   - Simpler for admin-only use case
   - No external dependencies
   - Session tokens stored in localStorage (client-side only)

2. **SSR Configuration**: Disabled SSR (`ssr: false`) for routes using Convex mutations
   - Mutations require client-side context from `ConvexProvider`
   - Matches pattern used in main repo's demo routes

3. **Convex Integration**: 
   - Uses `convex/react` for mutations (`useMutation`)
   - Uses `@convex-dev/react-query` for queries (`convexQuery` + TanStack Query)
   - Single `ConvexQueryClient` instance shared between providers

4. **Pipeline States**: Uses specific state machine with 8 states
   - Clear progression: `idle` → `queued` → `discovering` → `waiting_admin` → `ingesting` → `ready`
   - Error/skip states for edge cases

## Files Created

### Convex Functions
- `convex/adminAuth.ts` - Authentication helpers
- `convex/adminQueue.ts` - Queue view query
- `convex/adminGameDetails.ts` - Game details query
- `convex/adminCandidates.ts` - Candidate selection and approval

### Admin Routes
- `apps/admin/src/routes/login.tsx` - Login page
- `apps/admin/src/routes/_protected.tsx` - Protected layout with auth guard
- `apps/admin/src/routes/_protected/queue.tsx` - Queue table view
- `apps/admin/src/routes/_protected/games.$gameId.tsx` - Game details view

### Supporting Files
- `apps/admin/src/lib/auth.ts` - Client-side session token helpers
- `docs/current/F006-admin-v0/design.md` - Feature design doc
- `docs/current/F006-admin-v0/coding-notes.md` - Implementation notes

## Testing Performed

1. ✅ Admin user seeding with `ADMIN_SEED_SECRET`
2. ✅ Login flow with email+password
3. ✅ Session validation and auto-redirect
4. ✅ Protected route access control
5. ✅ Queue page rendering (empty state)
6. ✅ SSR compatibility with Convex hooks

## Environment Variables Required

```bash
# Required for admin seeding
ADMIN_SEED_SECRET=<secret-value>

# Required for Convex
VITE_CONVEX_URL=<convex-deployment-url>
```

## Seeded Admin User

```
Email: admin@magister.local
Password: admin123
Role: admin
```

## Next Steps

1. **Merge to Main Repo**: 
   - Create branch in main repo: `feat/F006-admin-v0`
   - Copy all changes from worktree
   - Open PR for review

2. **Future Enhancements** (out of scope for F006):
   - Retry/cancel buttons for failed jobs
   - Bulk operations on queue
   - Advanced filtering and search
   - Audit log UI
   - Webhook history inspector

## Branch Commits

All work committed to `feat/F006-admin-v0` branch in `magister-f006` worktree.

## Notes

- No demo/boilerplate content removed from `apps/admin` yet (can be done during merge)
- Queue page works but will be empty until games are seeded
- Game details page requires valid edition IDs from queue
- Candidate approval flow requires `waiting_admin` state to be reached via discovery pipeline

