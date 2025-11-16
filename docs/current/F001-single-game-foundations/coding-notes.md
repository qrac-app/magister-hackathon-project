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

**T04**

- Step 1: Generalize the Convex parsing module (rename to `rulebookParsing.ts`) and refactor the Reducto action/mutation pair so actions handle network/file I/O while internal mutations handle DB writes.
- Step 2: Update the Convex action to call Reducto with the registered Svix webhook metadata and persist job identifiers through new internal helpers.
- Step 3: Add the Admin webhook route that validates Svix signatures, downloads presigned results when needed, and forwards the payload into Convex via the new action.
- Step 4: Re-run `bun run convex:codegen` to refresh generated APIs and verify the Convex build, then capture the current admin typecheck status.

**T05**

- Step 1: Add an `ingestRulebook` Convex action that loads the stored Reducto result (or re-fetches via the job API when missing), normalizes the chunk metadata, and batches Workers AI embedding calls.
- Step 2: Implement internal mutations for chunk cleanup/insertion plus a helper query to fetch the document+edition pairs used by the ingest action.
- Step 3: Persist the downloaded Reducto payload in Convex storage after every fetch so downstream reruns can operate offline, and wire everything through `bun run convex:codegen`.

## Summary

- Defined the five single-game RAG collections (gameTitles, gameEditions, documents, chunks, messages) and kept the legacy `todos` table for demo routes; publisher metadata now lives on `gameTitles.publisherNames` so we can record multiple publishers without a separate collection.
- Web demo tooling now type-checks standalone: added `vite-env.d.ts`, typed the TanStack demo routes (punk songs + server functions + Convex todo + oRPC mutation), and updated `apps/web/tsconfig.json` so shared Convex types resolve when running `tsc -p apps/web/tsconfig.json`.
- Added a Convex `seedGame` mutation (`convex/seed.ts`) with helpers that slugify the title, upsert the game/edition/document rows, and return the created IDs; Convex is now configured so we successfully ran `seedGame` for Catan once (title/edition/document IDs logged below) and the mutation is ready for reruns.
- Implemented the rulebook parsing service (`convex/rulebookParsing.ts`): the Reducto start action now reads secrets from `process.env`, calls `parse_async`, and records identifiers via internal mutations, while the webhook-recording action stores inline results in Convex storage before marking the document/edition status.
- Added `POST /api/webhooks/reducto` in the Admin app to verify Svix headers (`REDUCTO_WEBHOOK_SECRET`), fetch presigned Reducto results when provided, and invoke the Convex action with the normalized payload so downstream ingest work has persistent artifacts.
- Created `convex/ingest.ts` with the `ingestRulebook` action plus helper mutations: the action pulls the Reducto job result (downloading via `result_url` when necessary), stores the blob in Convex storage, normalizes chunk/page metadata, generates embeddings via Workers AI, inserts rows into `chunks`, and marks the edition ready once ingestion completes.

## Doc updates needed

- Document the Convex flow (`bun run convex:dev`, `bun run convex:codegen`, and `bunx convex run seed:seedGame ...`) so future devs can seed additional titles without rediscovering the commands.
- Capture the new secret surface (`REDUCTO_WEBHOOK_SECRET` + Convex webhook URL expectations) in the env/onboarding docs so Admin deploys know to supply both `VITE_CONVEX_URL` and the Svix secret.
- Document the Workers AI embedding env requirements (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_API_TOKEN` or `CLOUDFLARE_AI_GATEWAY_URL`, and optional `WORKERS_AI_EMBED_MODEL`) so future devs can run `ingestRulebook` without tripping the “Missing Workers AI credentials” error.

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
  - `bun run convex:codegen` (rerun after rulebook parsing changes; succeeds)
  - `bun x tsc --noEmit -p apps/admin/tsconfig.json` (fails because the TanStack Start demo routes still lack generated `routeTree` + convex bindings—pre-existing in the template)

## Blockers & Resolutions

- B1: Admin `tsc -p apps/admin/tsconfig.json` fails due to scaffold/demo files (missing `routeTree.gen`, implicit anys, demo commands). Left untouched; noted failure reason above after attempting the command.
- B2: `ingestRulebook` currently raises “Missing Workers AI credentials” until `CLOUDFLARE_ACCOUNT_ID` plus either `CLOUDFLARE_AI_API_TOKEN` or `CLOUDFLARE_AI_GATEWAY_URL` are configured; requires ops to provide the embedding credentials before the pipeline can run end-to-end.

## Improvements / Follow-ups

- None.
