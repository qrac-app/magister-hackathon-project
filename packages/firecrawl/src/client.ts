import FirecrawlApp from '@mendable/firecrawl-js'
import type {
  CreateFirecrawlClientOptions,
  FirecrawlSearchResult,
  FirecrawlScrapeResult,
  SearchOptions,
  ScrapeOptions,
} from './types'

/**
 * Creates a Firecrawl client with low-level search and scrape primitives.
 * 
 * @param options - Configuration including apiKey, optional baseUrl, and optional fetchFn
 * @returns Client with searchWeb and scrapePage methods
 * 
 * @example
 * ```ts
 * const client = createFirecrawlClient({
 *   apiKey: process.env.FIRECRAWL_API_KEY!,
 *   fetchFn: globalThis.fetch?.bind(globalThis),
 * })
 * ```
 */
export function createFirecrawlClient({
  apiKey,
  baseUrl,
  fetchFn,
}: CreateFirecrawlClientOptions) {
  if (!apiKey) {
    throw new Error('Firecrawl API key is required')
  }

  // Initialize the official Firecrawl SDK
  const firecrawl = new FirecrawlApp({
    apiKey,
    apiUrl: baseUrl,
  })

  // Store fetchFn for potential future use (Firecrawl SDK handles HTTP internally)
  // but we keep it in the signature for Convex compatibility
  const _fetchFn = fetchFn || globalThis.fetch?.bind(globalThis)

  /**
   * Search the web using Firecrawl's search API.
   * 
   * @param query - Search query string
   * @param options - Optional search parameters (limit, lang, country)
   * @returns Array of search results with url, title, description, position
   */
  async function searchWeb(
    query: string,
    options?: SearchOptions,
  ): Promise<FirecrawlSearchResult[]> {
    if (!query || query.trim().length === 0) {
      throw new Error('Search query cannot be empty')
    }

    try {
      const response = await firecrawl.search(query, {
        limit: options?.limit,
        lang: options?.lang,
        location: options?.country,
      })

      // Firecrawl returns { success: boolean, data?: [...] }
      if (!response.success || !response.data) {
        return []
      }

      // Map Firecrawl response to our typed format
      return response.data.map((item: any, index: number) => ({
        url: item.url || '',
        title: item.title || '',
        description: item.description,
        position: item.position ?? index + 1,
      }))
    } catch (error) {
      throw new Error(
        `Firecrawl search failed: ${error instanceof Error ? error.message : String(error)}`,
      )
    }
  }

  /**
   * Scrape a single page using Firecrawl's scrape API.
   * 
   * @param url - URL to scrape
   * @param options - Optional scrape parameters (formats, onlyMainContent, etc.)
   * @returns Scraped content in requested formats plus metadata
   */
  async function scrapePage(
    url: string,
    options?: ScrapeOptions,
  ): Promise<FirecrawlScrapeResult> {
    if (!url || url.trim().length === 0) {
      throw new Error('URL cannot be empty')
    }

    try {
      const response = await firecrawl.scrapeUrl(url, {
        formats: options?.formats || ['markdown', 'links'],
        onlyMainContent: options?.onlyMainContent ?? true,
        includeTags: options?.includeTags,
        excludeTags: options?.excludeTags,
      })

      if (!response.success) {
        throw new Error('Firecrawl scrape returned unsuccessful response')
      }

      // Map Firecrawl response to our typed format
      return {
        markdown: response.markdown,
        html: response.html,
        rawHtml: response.rawHtml,
        links: response.links,
        metadata: response.metadata,
      }
    } catch (error) {
      throw new Error(
        `Firecrawl scrape failed for ${url}: ${error instanceof Error ? error.message : String(error)}`,
      )
    }
  }

  return {
    searchWeb,
    scrapePage,
  }
}

export type FirecrawlClient = ReturnType<typeof createFirecrawlClient>

