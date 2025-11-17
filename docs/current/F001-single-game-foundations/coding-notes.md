# Coding Notes — F001-single-game-foundations

Date: 2025-11-17 • Coder: Codex

## Plan (approved)

- Step 1: Re-read T06 requirements plus the empty `@magister/openai-client` package to confirm dependencies/env expectations and decide on an API shape that can be shared by Convex and TanStack Start server functions.
- Step 2: Implement `callOpenAI` inside `packages/openai-client/src/index.ts`, wiring up the AI SDK provider, runtime/env configuration, streaming and non-streaming paths, and a small retry/error helper.
- Step 3: Update the coding notes + design status, then run `bun x tsc --noEmit -p packages/openai-client/tsconfig.json` to ensure the package type-checks in isolation.
- Step 4: Remove the unused Cloudflare AI gateway knob, add injectable test hooks, and write Bun unit tests that cover prompt vs. message inputs, streaming behavior, retryable failures, and base URL selection.
- Step 5: Share the Workers AI embedding helper, add a `chunks` vector index, and implement `convex/ask.ts` (action + internal query/mutation trio) so `askGameQuestion` can rank chunks, call OpenAI, and log telemetry.
- Step 6: Add the manual CLI harness, regenerate Convex bindings, and run both Convex + package-level type checks/tests before handoff.

## Summary

- Added a reusable `callOpenAI` helper that lazy-loads an `@ai-sdk/openai` provider from env/runtime overrides, normalizes prompts/messages, and exposes both streaming and one-shot responses through a single function.
- Tightened configuration by dropping the unused `CLOUDFLARE_AI_GATEWAY_URL` fallback, centralizing base URL selection on `OPENAI_BASE_URL`/default, and exposing lightweight test hooks for the provider, AI SDK calls, and retry wait handler.
- Authored Bun unit tests that stub the AI SDK to cover prompt vs. messages, streaming mode, retryable failures, and base URL precedence, ensuring the helper can be regression-tested without touching the real API.
- Added `packages/openai-client/scripts/manual-call.ts`, a simple CLI harness that reads `OPENAI_API_KEY` plus optional `--model`/`--stream` flags and hits the live OpenAI endpoint so we can sanity-check credentials and responses end-to-end.
- Extracted the Workers AI embedding helper into `convex/embeddings.ts`, added a `chunks.by_embedding` vector index, and created `convex/ask.ts` which uses that index for retrieval, calls OpenAI with `[C#]` citations, and records answers/usage in the `messages` collection.
- Added `scripts/run-f001-harness.ts`, a Bun CLI that sequentially runs `seedGame`, `ingestRulebook`, and `askGameQuestion` (with configurable sample questions) against the deployment referenced by `CONVEX_URL`.
- Updated `askGameQuestion` to call Convex's native `vectorSearch` (`chunks.by_embedding`) so every stored chunk participates in retrieval instead of slicing an arbitrary in-memory subset.

## Doc updates needed

- Document how to use the new OpenAI helper plus the env surface (`OPENAI_API_KEY`, `OPENAI_DEFAULT_MODEL`, `OPENAI_BASE_URL`, optional `OPENAI_ORG`, `OPENAI_PROJECT`, and `OPENAI_MAX_RETRIES`) in the onboarding/env reference.
- Add a short note (maybe under a “manual verification” section) showing how to run `bun run packages/openai-client/scripts/manual-call.ts --stream "your question"` to hit the real OpenAI endpoint locally once creds are configured.
- Call out the new Convex pieces (shared embeddings helper, `chunks` vector index, `askGameQuestion`, telemetry logging, and the harness script) so future ingest/ask tasks know where to extend the backend.

## Commands used

- typecheck: `bun x tsc --noEmit -p packages/openai-client/tsconfig.json`
- test: `bun test packages/openai-client/src`
- codegen: `npx convex@latest codegen` (fails under `bun run convex:codegen`; see blocker)
- typecheck: `bun x tsc --noEmit -p convex/tsconfig.json`

## Blockers & Resolutions

- B1: `bun run convex:codegen` repeatedly failed with `esbuild ... service was stopped (EPIPE)` after introducing `convex/ask.ts`; reran `npx convex@latest codegen`, which succeeded and regenerated `_generated` bindings.

## Improvements / Follow-ups

- Consider wiring a higher-level integration harness once `askGameQuestion` lands so we can smoke the full pipeline (seed → ingest → ask) via a single command.
- Once Convex exposes richer vector-search controls (score cutoffs, async filters), consider tuning the retrieval window so we can surface more than 24 chunks when editions grow.
