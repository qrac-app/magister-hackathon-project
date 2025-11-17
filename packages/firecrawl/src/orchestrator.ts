import type { FirecrawlClient } from './client'
import {
  searchBGGGame,
  scrapeBGGGamePage,
  discoverRulebookCandidatesFromPublisher,
} from './board-game-helpers'
import type { DiscoveredGameSources } from './types'

/**
 * High-level orchestrator that discovers all key sources for a board game by name.
 * 
 * This function composes the board-game helpers in sequence:
 * 1. Search for the BGG game page
 * 2. If found, scrape it for cover image and publisher site
 * 3. If publisher site found, discover rulebook PDF candidates
 * 
 * Bias: High precision over recall
 * - Returns null/empty values if no confident match exists
 * - Never returns arbitrary "best guesses"
 * - Limits rulebook candidates to a small, high-confidence set
 * 
 * @param client - Firecrawl client instance
 * @param gameName - Name of the board game to discover sources for
 * @returns Complete set of discovered sources (BGG URL, cover image, publisher site, rulebook candidates)
 * 
 * @throws Error if gameName is empty or if network/API errors occur
 * 
 * @example
 * ```ts
 * const client = createFirecrawlClient({ apiKey: process.env.FIRECRAWL_API_KEY! })
 * const sources = await discoverGameSourcesByName(client, 'Wingspan')
 * 
 * if (sources.bggGameUrl) {
 *   console.log('Found BGG page:', sources.bggGameUrl)
 *   console.log('Cover image:', sources.coverImageUrl)
 *   console.log('Publisher site:', sources.publisherSiteUrl)
 *   console.log('Rulebook candidates:', sources.rulebookCandidates)
 * }
 * ```
 */
export async function discoverGameSourcesByName(
  client: FirecrawlClient,
  gameName: string,
): Promise<DiscoveredGameSources> {
  // Validate input
  if (!gameName || gameName.trim().length === 0) {
    throw new Error('Game name cannot be empty')
  }

  // Initialize result with null/empty values
  const result: DiscoveredGameSources = {
    bggGameUrl: null,
    officialName: null,
    coverImageUrl: null,
    publisherSiteUrl: null,
    rulebookCandidates: [],
  }

  try {
    // Step 1: Search for BGG game page
    const bggSearchResult = await searchBGGGame(client, gameName)

    // If no confident BGG match, return early with nulls
    // We use a confidence threshold of 0.6 (medium-high)
    if (!bggSearchResult.bggGameUrl || bggSearchResult.matchConfidence < 0.6) {
      return result
    }

    result.bggGameUrl = bggSearchResult.bggGameUrl

    // Step 2: Scrape BGG page for cover image and publisher site
    const bggPageData = await scrapeBGGGamePage(client, result.bggGameUrl)

    result.coverImageUrl = bggPageData.coverImageUrl
    result.publisherSiteUrl = bggPageData.publisherSiteUrl
    result.officialName = bggPageData.officialName

    // Step 3: If publisher site found, discover rulebook candidates
    if (result.publisherSiteUrl) {
      const rulebookCandidates = await discoverRulebookCandidatesFromPublisher(
        client,
        result.publisherSiteUrl,
      )

      // Only include candidates with confidence >= 0.6 (already filtered in helper)
      result.rulebookCandidates = rulebookCandidates
    }

    return result
  } catch (error) {
    // Re-throw with context
    throw new Error(
      `Failed to discover sources for "${gameName}": ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}
