# @magister/firecrawl

Firecrawl integration package for discovering board game sources (BGG pages, publisher sites, rulebook PDFs).

## Installation

This package is part of the magister monorepo and is consumed internally by Convex backend code.

```bash
bun install
```

## Configuration

The package requires a Firecrawl API key. Set it as an environment variable:

```bash
FIRECRAWL_API_KEY=fc-your-api-key-here
```

Optionally, you can override the base URL:

```bash
FIRECRAWL_BASE_URL=https://api.firecrawl.dev
```

## Usage

### Basic Setup

```typescript
import { createFirecrawlClient, discoverGameSourcesByName } from '@magister/firecrawl'

// Create a client with your API key
const client = createFirecrawlClient({
  apiKey: process.env.FIRECRAWL_API_KEY!,
  fetchFn: globalThis.fetch?.bind(globalThis), // Optional, for Convex compatibility
})
```

### High-Level: Discover All Sources for a Game

The simplest way to use this package is via the orchestrator function:

```typescript
const sources = await discoverGameSourcesByName(client, 'Wingspan')

console.log('BGG Game URL:', sources.bggGameUrl)
console.log('Cover Image:', sources.coverImageUrl)
console.log('Publisher Site:', sources.publisherSiteUrl)
console.log('Rulebook Candidates:', sources.rulebookCandidates)

// Example output:
// {
//   bggGameUrl: 'https://boardgamegeek.com/boardgame/266192/wingspan',
//   coverImageUrl: 'https://cf.geekdo-images.com/yLZJCVLlIx4c7eJEWUNJ7w__opengraph/...',
//   publisherSiteUrl: 'https://stonemaiergames.com/games/wingspan/',
//   rulebookCandidates: [
//     {
//       url: 'https://stonemaiergames.com/.../wingspan-rulebook.pdf',
//       title: 'wingspan rulebook',
//       confidence: 0.9
//     }
//   ]
// }
```

### Mid-Level: Board Game Helpers

If you need more control, use the individual helper functions:

```typescript
import {
  searchBGGGame,
  scrapeBGGGamePage,
  discoverRulebookCandidatesFromPublisher,
} from '@magister/firecrawl'

// Step 1: Find the BGG game page
const bggResult = await searchBGGGame(client, 'Wingspan')
if (bggResult.bggGameUrl && bggResult.matchConfidence >= 0.6) {
  console.log('Found BGG page:', bggResult.bggGameUrl)

  // Step 2: Scrape the BGG page
  const pageData = await scrapeBGGGamePage(client, bggResult.bggGameUrl)
  console.log('Cover image:', pageData.coverImageUrl)
  console.log('Publisher site:', pageData.publisherSiteUrl)

  // Step 3: Find rulebook PDFs on the publisher site
  if (pageData.publisherSiteUrl) {
    const rulebooks = await discoverRulebookCandidatesFromPublisher(
      client,
      pageData.publisherSiteUrl,
    )
    console.log('Rulebook candidates:', rulebooks)
  }
}
```

### Low-Level: Direct Search and Scrape

For maximum control, use the low-level primitives:

```typescript
// Search the web
const searchResults = await client.searchWeb('site:boardgamegeek.com "Wingspan"', {
  limit: 5,
})

// Scrape a page
const scraped = await client.scrapePage('https://boardgamegeek.com/boardgame/266192/wingspan', {
  formats: ['markdown', 'links'],
  onlyMainContent: true,
})
```

## Integration with Convex

Example Convex action that uses this package:

```typescript
// convex/discoverSources.ts
import { action } from './_generated/server'
import { v } from 'convex/values'
import { createFirecrawlClient, discoverGameSourcesByName } from '@magister/firecrawl'

export const discoverSourcesForGame = action({
  args: {
    gameName: v.string(),
  },
  handler: async (ctx, args) => {
    const apiKey = process.env.FIRECRAWL_API_KEY
    if (!apiKey) {
      throw new Error('FIRECRAWL_API_KEY environment variable is required')
    }

    const client = createFirecrawlClient({ apiKey })
    const sources = await discoverGameSourcesByName(client, args.gameName)

    // TODO: Persist sources to Convex DB
    // - Update gameTitles.imageUrl with sources.coverImageUrl
    // - Add sources.rulebookCandidates to gameEditions.sourceCandidates
    // - Store BGG URL and publisher site URL (schema extension needed)

    return sources
  },
})
```

## High-Precision Philosophy

This package is intentionally biased toward **high precision over recall**:

- **No guessing**: If we can't confidently identify a BGG game page, we return `null` instead of a "best guess"
- **Strict thresholds**: Only BGG URLs matching `/boardgame/\d+/` are considered valid
- **Small candidate sets**: Rulebook discovery returns at most 3 high-confidence candidates
- **Conservative confidence**: We drop results below a 0.6 confidence threshold

This means you may get fewer results, but the results you do get are highly likely to be correct.

## API Reference

### Types

- `CreateFirecrawlClientOptions` - Client configuration
- `FirecrawlSearchResult` - Search result with url, title, description, position
- `FirecrawlScrapeResult` - Scraped content (markdown, html, links, metadata)
- `DiscoveredGameSources` - Complete set of discovered sources for a game
- `RulebookCandidate` - A rulebook PDF candidate with confidence score
- `BGGGameSearchResult` - BGG game URL with match confidence
- `BGGGamePageData` - Cover image and publisher site from BGG page

### Functions

- `createFirecrawlClient(options)` - Create a Firecrawl client
- `discoverGameSourcesByName(client, gameName)` - High-level orchestrator
- `searchBGGGame(client, gameName)` - Find BGG game page
- `scrapeBGGGamePage(client, bggGameUrl)` - Extract cover image and publisher site
- `discoverRulebookCandidatesFromPublisher(client, publisherUrl)` - Find rulebook PDFs

## Development

```bash
# Type check
bun x tsc --noEmit

# Lint (if configured)
bun run lint
```

## Future Work

- Schema extensions to persist BGG URLs and publisher sites
- Admin UI for reviewing and approving discovered sources
- Retry logic and error tracking for failed discoveries
- Support for forum URL discovery (F007)

