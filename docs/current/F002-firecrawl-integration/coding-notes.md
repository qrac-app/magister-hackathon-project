# Coder — F002 Firecrawl Integration

Date: 2025-11-16 • Coder

## Implementation Summary

Successfully implemented all four tasks (T01–T04) for the Firecrawl integration package.

### T01 — Package Scaffolding ✅

**Created**: `packages/firecrawl/` with complete TypeScript package structure

**Files**:
- `package.json` - Package manifest with `@mendable/firecrawl-js` dependency
- `tsconfig.json` - TypeScript configuration extending root config
- `src/types.ts` - All type definitions exported by the package
- `src/client.ts` - Core `createFirecrawlClient` factory with `searchWeb` and `scrapePage` primitives
- `src/index.ts` - Public API exports

**Key decisions**:
- Used official `@mendable/firecrawl-js` SDK (v1.0.0) instead of manual HTTP calls
- Kept `fetchFn` parameter in client options for Convex compatibility (even though SDK handles HTTP internally)
- Wrapped SDK responses in our own typed interfaces for consistency with `@magister/reducto` pattern

### T02 — Board-Game Helpers ✅

**Created**: `src/board-game-helpers.ts`

**Functions implemented**:
1. `searchBGGGame(client, gameName)` 
   - Uses `site:boardgamegeek.com` search query
   - Validates URLs match `/boardgame/\d+/` pattern
   - Returns confidence score based on title match
   - High precision: only returns matches with confidence >= 0.6

2. `scrapeBGGGamePage(client, bggGameUrl)`
   - Extracts `coverImageUrl` from `og:image` metadata
   - Finds `publisherSiteUrl` from external links using heuristics:
     - Filters out BGG, Amazon, eBay, social media links
     - Prefers known publisher domains (stonemaiergames.com, etc.)
     - Falls back to first external homepage-like URL

3. `discoverRulebookCandidatesFromPublisher(client, publisherUrl)`
   - Scrapes publisher site for PDF links
   - Matches rulebook keywords: "rules", "rulebook", "rule book", "instructions", "manual"
   - Returns top 3 candidates with confidence >= 0.6
   - Extracts title from filename

**High-precision bias**: All helpers prefer correctness over recall, returning null/empty when uncertain.

### T03 — Orchestrator ✅

**Created**: `src/orchestrator.ts`

**Function**: `discoverGameSourcesByName(client, gameName)`

**Flow**:
1. Search for BGG game page → if confidence < 0.6, return early with nulls
2. Scrape BGG page → extract cover image + publisher site
3. If publisher site found → discover rulebook candidates

**Returns**: `DiscoveredGameSources` object with:
- `bggGameUrl: string | null`
- `coverImageUrl: string | null`
- `publisherSiteUrl: string | null`
- `rulebookCandidates: RulebookCandidate[]`

**Error handling**: Throws descriptive errors for empty input or network failures; never silently returns partial results.

### T04 — Tests & Documentation ✅

**Created**:
- `README.md` - Comprehensive usage guide with examples for:
  - Basic setup
  - High-level orchestrator usage
  - Mid-level helper usage
  - Low-level primitives
  - Convex integration example
  - API reference
- `src/__tests__/orchestrator.test.ts` - Test suite with mocked Firecrawl responses covering:
  - Happy path (all sources found)
  - No BGG match
  - BGG found but no publisher site
  - Empty game name validation
  - Low-confidence rejection

**Test results**: All 5 tests pass (19 expect calls, 86ms runtime)

## Package Structure

```
packages/firecrawl/
├── package.json
├── tsconfig.json
├── README.md
└── src/
    ├── index.ts                    # Public API
    ├── types.ts                    # Type definitions
    ├── client.ts                   # Low-level SDK wrapper
    ├── board-game-helpers.ts       # Domain-specific helpers
    ├── orchestrator.ts             # High-level orchestrator
    └── __tests__/
        └── orchestrator.test.ts    # Test suite
```

## Dependencies

- `@mendable/firecrawl-js` (v1.0.0) - Official Firecrawl SDK

## Commands Used

```bash
# Install dependencies
bun install

# Run tests
cd packages/firecrawl && bun test

# Type check
bun x tsc --noEmit
```

## Linting & Type Checking

- ✅ No linter errors
- ✅ TypeScript compiles without errors
- ✅ All tests pass

## Integration Points (Future Work)

The package is ready for Convex integration. Example usage:

```typescript
// convex/discoverSources.ts
import { action } from './_generated/server'
import { createFirecrawlClient, discoverGameSourcesByName } from '@magister/firecrawl'

export const discoverSourcesForGame = action({
  args: { gameName: v.string() },
  handler: async (ctx, args) => {
    const client = createFirecrawlClient({ 
      apiKey: process.env.FIRECRAWL_API_KEY! 
    })
    return await discoverGameSourcesByName(client, args.gameName)
  },
})
```

**Next steps** (not part of F002):
- Schema extensions to persist BGG URLs and publisher sites
- Convex background jobs to trigger discovery on game requests
- Admin UI for reviewing discovered sources

## Notes

- The Firecrawl MCP server was used during development to understand API responses (e.g., testing with "Wingspan")
- High-precision philosophy is baked into all helpers (confidence thresholds, strict URL patterns, conservative candidate filtering)
- Package follows same patterns as `@magister/reducto` for consistency

