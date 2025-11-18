/**
 * Tests for the Firecrawl orchestrator
 * 
 * Note: These tests use mocked Firecrawl SDK responses to avoid hitting the live API.
 * In a real test suite, you would use a mocking library like vitest or jest.
 * 
 * This file demonstrates the testing approach and key scenarios.
 */

import { describe, it, expect, beforeEach } from 'bun:test'
import type { FirecrawlClient } from '../client'
import { discoverGameSourcesByName } from '../orchestrator'

// Mock client factory
function createMockClient(overrides?: Partial<FirecrawlClient>): FirecrawlClient {
  return {
    searchWeb: async () => [],
    scrapePage: async () => ({
      markdown: '',
      links: [],
      metadata: {},
    }),
    ...overrides,
  }
}

describe('discoverGameSourcesByName', () => {
  it('should return complete sources when BGG game, cover image, publisher site, and rulebook are found', async () => {
    const mockClient = createMockClient({
      searchWeb: async (query: string) => {
        if (query.includes('boardgamegeek.com')) {
          return [
            {
              url: 'https://boardgamegeek.com/boardgame/266192/wingspan',
              title: 'Wingspan | Board Game | BoardGameGeek',
              description: 'Attract a beautiful and diverse collection of birds...',
              position: 1,
            },
          ]
        }
        return []
      },
      scrapePage: async (url: string) => {
        if (url.includes('boardgamegeek.com')) {
          return {
            markdown: 'Game page content...\n## Official Links\n- Publisher: https://stonemaiergames.com/games/wingspan/\n',
            links: [
              'https://stonemaiergames.com/games/wingspan/',
              'https://boardgamegeek.com/other-link',
              'https://rpggeek.com/some-nav',
            ],
            metadata: {
              ogImage: 'https://cf.geekdo-images.com/yLZJCVLlIx4c7eJEWUNJ7w__opengraph/img/cover.jpg',
              ogTitle: 'Wingspan',
            },
          }
        }
        if (url.includes('stonemaiergames.com')) {
          return {
            markdown: 'Publisher page...',
            links: [
              'https://stonemaiergames.com/games/wingspan/wingspan-rulebook.pdf',
              'https://stonemaiergames.com/other-page',
            ],
            metadata: {},
          }
        }
        return { markdown: '', links: [], metadata: {} }
      },
    })

    const result = await discoverGameSourcesByName(mockClient, 'Wingspan')

    expect(result.bggGameUrl).toBe('https://boardgamegeek.com/boardgame/266192/wingspan')
    expect(result.coverImageUrl).toContain('cf.geekdo-images.com')
    expect(result.publisherSiteUrl).toBe('https://stonemaiergames.com/games/wingspan/')
    expect(result.officialName).toBe('Wingspan')
    expect(result.rulebookCandidates.length).toBeGreaterThan(0)
    expect(result.rulebookCandidates[0].url).toContain('rulebook.pdf')
    expect(result.rulebookCandidates[0].confidence).toBeGreaterThanOrEqual(0.6)
  })

  it('should return null values when no BGG game is found', async () => {
    const mockClient = createMockClient({
      searchWeb: async () => [], // No results
    })

    const result = await discoverGameSourcesByName(mockClient, 'NonexistentGame')

    expect(result.bggGameUrl).toBeNull()
    expect(result.coverImageUrl).toBeNull()
    expect(result.publisherSiteUrl).toBeNull()
    expect(result.rulebookCandidates).toEqual([])
  })

  it('should handle BGG page found but no publisher site', async () => {
    const mockClient = createMockClient({
      searchWeb: async (query: string) => {
        if (query.includes('boardgamegeek.com')) {
          return [
            {
              url: 'https://boardgamegeek.com/boardgame/12345/test-game',
              title: 'Test Game | Board Game | BoardGameGeek',
              position: 1,
            },
          ]
        }
        return []
      },
      scrapePage: async (url: string) => {
        if (url.includes('boardgamegeek.com')) {
          return {
            markdown: 'Game page without external links...\n## Official Links\nNo official links listed.',
            links: [], // No publisher site link
            metadata: {
              ogImage: 'https://cf.geekdo-images.com/test-cover.jpg',
              ogTitle: 'Test Game Title',
            },
          }
        }
        return { markdown: '', links: [], metadata: {} }
      },
    })

    const result = await discoverGameSourcesByName(mockClient, 'Test Game')

    expect(result.bggGameUrl).toBe('https://boardgamegeek.com/boardgame/12345/test-game')
    expect(result.coverImageUrl).toContain('test-cover.jpg')
    expect(result.publisherSiteUrl).toBeNull()
    expect(result.officialName).toBe('Test Game Title')
    expect(result.rulebookCandidates).toEqual([])
  })

  it('should throw error when game name is empty', async () => {
    const mockClient = createMockClient()

    await expect(discoverGameSourcesByName(mockClient, '')).rejects.toThrow(
      'Game name cannot be empty',
    )
  })

  it('should reject low-confidence BGG matches', async () => {
    const mockClient = createMockClient({
      searchWeb: async (query: string) => {
        if (query.includes('boardgamegeek.com')) {
          return [
            {
              url: 'https://boardgamegeek.com/boardgame/99999/different-game',
              title: 'Completely Different Game Title',
              position: 3, // Not first result, and title doesn't match
            },
          ]
        }
        return []
      },
    })

    const result = await discoverGameSourcesByName(mockClient, 'Wingspan')

    // Should return nulls because confidence is too low
    expect(result.bggGameUrl).toBeNull()
    expect(result.coverImageUrl).toBeNull()
    expect(result.publisherSiteUrl).toBeNull()
    expect(result.rulebookCandidates).toEqual([])
  })
})

/**
 * Additional test scenarios to implement:
 * 
 * - Test searchBGGGame with various title matching scenarios
 * - Test scrapeBGGGamePage with different metadata formats
 * - Test discoverRulebookCandidatesFromPublisher with various PDF link patterns
 * - Test error handling for network failures
 * - Test confidence scoring edge cases
 * - Test with real Firecrawl API (integration tests, separate from unit tests)
 */
