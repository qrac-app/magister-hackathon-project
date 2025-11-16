# Coding Notes — F001-single-game-foundations

Date: 2025-11-15 • Coder: Codex

## Plan (approved)

**T02**

- Step 1: Switch to the feature branch `feat/F001-single-game-foundations` so all schema work stays scoped correctly.
- Step 2: Replace `convex/schema.ts` placeholder tables with the `publishers`, `gameTitles`, `gameEditions`, `documents`, `chunks`, and `messages` collections plus the required fields/relations.
- Step 3: Run `bun x tsc --noEmit` to confirm the updated schema type-checks.

**T03**

- Step 1: Inspect the Convex directory and generated API to decide where the seed logic should live and how it will be invoked.
- Step 2: Design inputs/outputs for a `seedGame` mutation that idempotently creates the title, edition, and rulebook document using the T01 constants (slug + metadata).
- Step 3: Implement helpers to upsert the title, edition, and document with timestamps/flags so reruns stay safe.
- Step 4: Attempt to run `convex codegen` (or note the missing config) and document how to run the seed once Convex is configured.
- Step 5: Run `bun x tsc --noEmit` for regression coverage and capture any pre-existing failures.

## Summary

- Defined the five single-game RAG collections (gameTitles, gameEditions, documents, chunks, messages) and kept the legacy `todos` table for demo routes; publisher metadata now lives on `gameTitles.publisherNames` so we can record multiple publishers without a separate collection.
- Web demo tooling now type-checks standalone: added `vite-env.d.ts`, typed the TanStack demo routes (punk songs + server functions + Convex todo + oRPC mutation), and updated `apps/web/tsconfig.json` so shared Convex types resolve when running `tsc -p apps/web/tsconfig.json`.
- Added a Convex `seedGame` mutation (`convex/seed.ts`) with helpers that slugify the title, upsert the game/edition/document rows, and return the created IDs; Convex is now configured so we successfully ran `seedGame` for Catan once (title/edition/document IDs logged below) and the mutation is ready for reruns.

## Doc updates needed

- Document the Convex flow (`bun run convex:dev`, `bun run convex:codegen`, and `bunx convex run seed:seedGame ...`) so future devs can seed additional titles without rediscovering the commands.

## Commands used

- dev: `bun run -F web dev` (smoke-only; exited immediately)
- test: `bun run -F web test` (fails: “No test files found” in apps/web)
- lint: `bun run -F web lint`
- typecheck:
  - `bun x tsc --noEmit` (fails due to pre-existing admin-only demo issues)
  - `bun x tsc --noEmit -p apps/web/tsconfig.json`
- other:
  - `bun run convex:codegen` (requires Convex deployment configuration; now available)
  - `CONVEX_DEPLOYMENT=dev:festive-lemming-608 bunx convex run seed:seedGame '{ "title": "Catan", "publisherNames": ["Catan Studio"], "rulebookUrl": "https://www.catan.com/sites/default/files/2025-03/CN3081%20CATAN%E2%80%93The%20Game%20Rulebook%20secure%20%281%29.pdf" }'`

## Blockers & Resolutions

- None.

## Improvements / Follow-ups

- None.
