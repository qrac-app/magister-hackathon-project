# Coding Notes — F001-single-game-foundations

Date: 2025-11-15 • Coder: Codex

## Plan (approved)

- Step 1: Switch to the feature branch `feat/F001-single-game-foundations` so all schema work stays scoped correctly.
- Step 2: Replace `convex/schema.ts` placeholder tables with the `publishers`, `gameTitles`, `gameEditions`, `documents`, `chunks`, and `messages` collections plus the required fields/relations.
- Step 3: Run `bun x tsc --noEmit` to confirm the updated schema type-checks.

## Summary

- Defined the five single-game RAG collections (gameTitles, gameEditions, documents, chunks, messages) and kept the legacy `todos` table for demo routes; publisher metadata now lives on `gameTitles.publisherNames` so we can record multiple publishers without a separate collection.

## Doc updates needed

- None currently.

## Commands used

- dev: `bun run -F web dev` (smoke-only; exited immediately)
- test: `bun run -F web test` (fails: “No test files found” in apps/web)
- lint: `bun run -F web lint`
- typecheck: `bun x tsc --noEmit` (fails due to pre-existing admin/web demo issues: missing `routeTree.gen`, `import.meta.env` typing, sample demo routes)

## Blockers & Resolutions

- None.

## Improvements / Follow-ups

- None.
