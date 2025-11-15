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
- Added a Convex `seedGame` mutation (`convex/seed.ts`) with helpers that slugify the title, upsert the game/edition/document rows, and return the created IDs; rerunning the mutation is safe because it patches existing rows instead of duplicating data. Convex codegen is currently blocked because the repo has no `CONVEX_DEPLOYMENT` configured.

## Doc updates needed

- Once a Convex deployment is configured (add `convex.json` / `CONVEX_DEPLOYMENT`), document the `npx convex codegen` + `seedGame` invocation flow for other devs.

## Commands used

- dev: `bun run -F web dev` (smoke-only; exited immediately)
- test: `bun run -F web test` (fails: “No test files found” in apps/web)
- lint: `bun run -F web lint`
- typecheck:
  - `bun x tsc --noEmit` (fails due to pre-existing admin-only demo issues)
  - `bun x tsc --noEmit -p apps/web/tsconfig.json`
- other:
  - `npx convex codegen` (blocked: repository lacks `convex.json` / `CONVEX_DEPLOYMENT`)

## Blockers & Resolutions

- None.

## Improvements / Follow-ups

- None.
