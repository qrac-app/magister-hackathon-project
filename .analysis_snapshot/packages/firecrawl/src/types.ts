/**
 * Configuration options for creating a Firecrawl client
 */
export type CreateFirecrawlClientOptions = {
  apiKey: string
  baseUrl?: string
  fetchFn?: typeof fetch
}

/**
 * Result from Firecrawl's search API
 */
export type FirecrawlSearchResult = {
  url: string
  title: string
  description?: string
  position?: number
}

/**
 * Result from Firecrawl's scrape API
 */
export type FirecrawlScrapeResult = {
  markdown?: string
  html?: string
  rawHtml?: string
  links?: string[]
  metadata?: Record<string, unknown>
}

/**
 * Options for search requests
 */
export type SearchOptions = {
  limit?: number
  lang?: string
  country?: string
}

/**
 * Options for scrape requests
 */
export type ScrapeOptions = {
  formats?: Array<'markdown' | 'html' | 'rawHtml' | 'links'>
  onlyMainContent?: boolean
  includeTags?: string[]
  excludeTags?: string[]
}

/**
 * A discovered rulebook candidate with confidence score
 */
export type RulebookCandidate = {
  url: string
  title?: string
  confidence: number
}

/**
 * Complete set of discovered sources for a board game
 */
export type DiscoveredGameSources = {
  bggGameUrl: string | null
  officialName: string | null
  coverImageUrl: string | null
  publisherSiteUrl: string | null
  rulebookCandidates: RulebookCandidate[]
}

/**
 * Result from searching for a BGG game page
 */
export type BGGGameSearchResult = {
  bggGameUrl: string | null
  matchConfidence: number
}

/**
 * Result from scraping a BGG game page
 */
export type BGGGamePageData = {
  officialName: string | null
  coverImageUrl: string | null
  publisherSiteUrl: string | null
}
