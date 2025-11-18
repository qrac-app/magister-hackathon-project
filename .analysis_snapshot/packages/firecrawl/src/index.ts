export {
  createFirecrawlClient,
  type FirecrawlClient,
} from './client'

export {
  searchBGGGame,
  scrapeBGGGamePage,
  discoverRulebookCandidatesFromPublisher,
} from './board-game-helpers'

export {
  discoverGameSourcesByName,
} from './orchestrator'

export type {
  CreateFirecrawlClientOptions,
  FirecrawlSearchResult,
  FirecrawlScrapeResult,
  SearchOptions,
  ScrapeOptions,
  RulebookCandidate,
  DiscoveredGameSources,
  BGGGameSearchResult,
  BGGGamePageData,
} from './types'

