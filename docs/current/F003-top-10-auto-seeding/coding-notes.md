# Coding Notes — F003-top-10-auto-seeding

Date: 2025-11-17 • Coder: Codex

## Plan (approved)

- Add a Convex action `prepareGameFromName` to create/reuse a title + base edition, call Firecrawl discovery, and stop at writing candidates/pipeline state (no ingest).
- Persist discovery outputs: keep titles inactive, ensure base edition pipeline set to `discovering` → `waiting_admin`, store rulebook candidates, record errors when discovery fails or returns none.
- Wire supporting internal mutations for idempotent upserts and pipeline updates; update design status and run lint/typecheck/tests.

## Summary

- Added Convex action `prepareGameFromName` that upserts a game title by slug, ensures a base edition, sets pipeline state, calls Firecrawl discovery, records rulebook candidates on the edition, and leaves ingest untouched with titles remaining inactive.
- Added internal mutations in the same module for upserting titles, ensuring the base edition, setting pipeline states/errors, optionally attaching a cover image, and storing candidates with a `waiting_admin` pipeline state.

## Doc updates needed

- structure.rules.json — none

## Commands used

- typecheck (convex scope): `bun x tsc -p convex/tsconfig.json --noEmit`
- test (firecrawl pkg): `bun test` (packages/firecrawl)
- other checks (web/admin lint/ts/tests) known red baseline — not rerun

## Blockers & Resolutions

- B1: Web/admin lint/ts/tests still failing baseline. Left untouched; Convex + Firecrawl paths typecheck/tests green.

## Improvements / Follow-ups

- I1: Add targeted tests for discovery pipeline and resolve baseline lint/type errors in web/admin packages.
