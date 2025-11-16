import type { FirecrawlClient } from './client'
import type {
  BGGGameSearchResult,
  BGGGamePageData,
  RulebookCandidate,
} from './types'

/**
 * High-precision search for a BoardGameGeek game page.
 * 
 * Applies strict heuristics to ensure we only return confident matches:
 * - URL must match boardgamegeek.com/boardgame/<id>/... pattern
 * - Title must reasonably match the game name
 * - Returns null if no confident match exists
 * 
 * @param client - Firecrawl client instance
 * @param gameName - Name of the board game to search for
 * @returns BGG game URL and confidence score, or null if no match
 */
export async function searchBGGGame(
  client: FirecrawlClient,
  gameName: string,
): Promise<BGGGameSearchResult> {
  if (!gameName || gameName.trim().length === 0) {
    throw new Error('Game name cannot be empty')
  }

  try {
    // Search specifically on BoardGameGeek
    const query = `site:boardgamegeek.com "${gameName}"`
    const results = await client.searchWeb(query, { limit: 5 })

    // Filter for valid BGG game URLs
    const bggGameUrlPattern = /^https?:\/\/boardgamegeek\.com\/boardgame\/\d+\//i

    for (const result of results) {
      if (bggGameUrlPattern.test(result.url)) {
        // Simple confidence heuristic: check if game name appears in title
        const normalizedGameName = gameName.toLowerCase().trim()
        const normalizedTitle = result.title.toLowerCase()

        // High confidence if game name is in the title
        if (normalizedTitle.includes(normalizedGameName)) {
          return {
            bggGameUrl: result.url,
            matchConfidence: 0.9,
          }
        }

        // Medium confidence if it's a BGG game URL but title doesn't match perfectly
        // (could be alternate name, expansion, etc.)
        if (result.position === 1) {
          return {
            bggGameUrl: result.url,
            matchConfidence: 0.6,
          }
        }
      }
    }

    // No confident match found
    return {
      bggGameUrl: null,
      matchConfidence: 0,
    }
  } catch (error) {
    throw new Error(
      `Failed to search BGG for "${gameName}": ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

/**
 * Scrapes a BGG game page to extract cover image and official website link.
 * 
 * @param client - Firecrawl client instance
 * @param bggGameUrl - URL of the BGG game page
 * @returns Cover image URL and publisher site URL (both nullable)
 */
export async function scrapeBGGGamePage(
  client: FirecrawlClient,
  bggGameUrl: string,
): Promise<BGGGamePageData> {
  if (!bggGameUrl || bggGameUrl.trim().length === 0) {
    throw new Error('BGG game URL cannot be empty')
  }

  try {
    const scraped = await client.scrapePage(bggGameUrl, {
      formats: ['markdown', 'links'],
      onlyMainContent: false, // We need metadata and external links
    })

    let coverImageUrl: string | null = null
    let publisherSiteUrl: string | null = null

    // Extract cover image from metadata (og:image)
    if (scraped.metadata?.ogImage) {
      coverImageUrl = String(scraped.metadata.ogImage)
    } else if (scraped.metadata?.['og:image']) {
      coverImageUrl = String(scraped.metadata['og:image'])
    }

    // Extract official website link from the links array
    // BGG typically has a section with "Official Links" that includes the publisher site
    // We look for links that are NOT boardgamegeek.com and appear to be official sites
    if (scraped.links && scraped.links.length > 0) {
      // Common publisher domains and patterns
      const publisherPatterns = [
        /stonemaiergames\.com/i,
        /fantasyflightgames\.com/i,
        /zmangames\.com/i,
        /asmodee\.com/i,
        /boardgame.*\.com/i,
        /games.*\.com/i,
      ]

      // Filter out BGG internal links and common non-publisher sites
      const externalLinks = scraped.links.filter((link) => {
        const url = link.toLowerCase()
        return (
          !url.includes('boardgamegeek.com') &&
          !url.includes('amazon.com') &&
          !url.includes('ebay.com') &&
          !url.includes('youtube.com') &&
          !url.includes('twitter.com') &&
          !url.includes('facebook.com') &&
          !url.includes('instagram.com') &&
          !url.includes('kickstarter.com') &&
          (url.startsWith('http://') || url.startsWith('https://'))
        )
      })

      // Try to find a publisher site using patterns
      for (const link of externalLinks) {
        for (const pattern of publisherPatterns) {
          if (pattern.test(link)) {
            publisherSiteUrl = link
            break
          }
        }
        if (publisherSiteUrl) break
      }

      // If no pattern match, take the first external link that looks like a homepage
      if (!publisherSiteUrl && externalLinks.length > 0) {
        // Prefer links that don't have deep paths (likely homepage)
        const homepageCandidate = externalLinks.find((link) => {
          const url = new URL(link)
          return url.pathname === '/' || url.pathname.length < 20
        })
        if (homepageCandidate) {
          publisherSiteUrl = homepageCandidate
        }
      }
    }

    return {
      coverImageUrl,
      publisherSiteUrl,
    }
  } catch (error) {
    throw new Error(
      `Failed to scrape BGG page ${bggGameUrl}: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

/**
 * Discovers rulebook PDF candidates from a publisher website.
 * 
 * Uses high-precision heuristics to find likely rulebook links:
 * - Looks for .pdf file extensions
 * - Checks for "rules", "rulebook", "rule book" in link text or URL
 * - Returns a small, ranked list of top candidates
 * - Drops low-confidence results entirely
 * 
 * @param client - Firecrawl client instance
 * @param publisherUrl - URL of the publisher's website
 * @returns Array of rulebook candidates with confidence scores
 */
export async function discoverRulebookCandidatesFromPublisher(
  client: FirecrawlClient,
  publisherUrl: string,
): Promise<RulebookCandidate[]> {
  if (!publisherUrl || publisherUrl.trim().length === 0) {
    throw new Error('Publisher URL cannot be empty')
  }

  try {
    // Scrape the publisher page to find links
    const scraped = await client.scrapePage(publisherUrl, {
      formats: ['markdown', 'links'],
      onlyMainContent: true,
    })

    if (!scraped.links || scraped.links.length === 0) {
      return []
    }

    const candidates: RulebookCandidate[] = []

    // Rulebook-related keywords
    const rulebookKeywords = [
      'rules',
      'rulebook',
      'rule book',
      'game rules',
      'instructions',
      'manual',
    ]

    for (const link of scraped.links) {
      const url = link.toLowerCase()
      const isPdf = url.endsWith('.pdf')

      if (!isPdf) continue

      let confidence = 0.5 // Base confidence for any PDF

      // Boost confidence if URL or surrounding text contains rulebook keywords
      for (const keyword of rulebookKeywords) {
        if (url.includes(keyword.replace(' ', '-')) || url.includes(keyword.replace(' ', '_'))) {
          confidence += 0.3
          break
        }
      }

      // Extract a title from the URL
      const urlParts = link.split('/')
      const filename = urlParts[urlParts.length - 1]
      const title = filename.replace('.pdf', '').replace(/[-_]/g, ' ')

      // Only include candidates with confidence >= 0.6 (high precision)
      if (confidence >= 0.6) {
        candidates.push({
          url: link,
          title,
          confidence: Math.min(confidence, 1.0),
        })
      }
    }

    // Sort by confidence descending and return top 3
    candidates.sort((a, b) => b.confidence - a.confidence)
    return candidates.slice(0, 3)
  } catch (error) {
    throw new Error(
      `Failed to discover rulebooks from ${publisherUrl}: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

