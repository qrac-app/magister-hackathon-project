/**
 * F006-T02: Admin queue queries
 * Provides aggregated view of games/editions with pipeline state and priority scores
 */

import { query } from './_generated/server'
import { v } from 'convex/values'
import { assertAdmin } from './adminAuth'

/**
 * T02-S5: Admin get queue
 * Returns list of game editions with:
 * - Game name, edition name, year
 * - popularityScore, submissionCount, recentQueryCount
 * - Pipeline state, progress %, last updated
 */
export const adminGetQueue = query({
  args: {
    token: v.string(),
    sortBy: v.optional(
      v.union(
        v.literal('popularityScore'),
        v.literal('lastUpdated'),
        v.literal('state'),
        v.literal('name'),
      ),
    ),
    sortOrder: v.optional(v.union(v.literal('asc'), v.literal('desc'))),
    filterByState: v.optional(
      v.union(
        v.literal('idle'),
        v.literal('queued'),
        v.literal('discovering'),
        v.literal('waiting_admin'),
        v.literal('ingesting'),
        v.literal('ready'),
        v.literal('error'),
        v.literal('skipped'),
      ),
    ),
  },
  handler: async (ctx, args) => {
    // Enforce admin auth
    await assertAdmin(ctx, args.token)

    // Get all editions
    const editions = await ctx.db.query('gameEditions').collect()

    // Get all titles for name lookup
    const titles = await ctx.db.query('gameTitles').collect()
    const titleMap = new Map(titles.map((t) => [t._id, t]))

    // Build queue items
    const queueItems = editions.map((edition) => {
      const title = titleMap.get(edition.gameTitleId)
      const pipeline = edition.pipeline || {
        state: 'idle' as const,
        progressPct: 0,
        lastUpdated: edition.updatedAt,
      }

      return {
        editionId: edition._id,
        gameName: title?.name || 'Unknown',
        editionName: edition.name,
        year: edition.yearPublished,
        popularityScore: edition.popularityScore || 0,
        submissionCount: edition.submissionCount || 0,
        recentQueryCount: edition.recentQueryCount || 0,
        state: pipeline.state,
        progressPct: pipeline.progressPct,
        lastUpdated: pipeline.lastUpdated,
        errorMessage: pipeline.errorMessage,
      }
    })

    // Apply state filter
    let filtered = queueItems
    if (args.filterByState) {
      filtered = queueItems.filter((item) => item.state === args.filterByState)
    }

    // Sort
    const sortBy = args.sortBy || 'popularityScore'
    const sortOrder = args.sortOrder || 'desc'

    filtered.sort((a, b) => {
      let aVal: string | number
      let bVal: string | number

      switch (sortBy) {
        case 'popularityScore':
          aVal = a.popularityScore
          bVal = b.popularityScore
          break
        case 'lastUpdated':
          aVal = a.lastUpdated
          bVal = b.lastUpdated
          break
        case 'state':
          aVal = a.state
          bVal = b.state
          break
        case 'name':
          aVal = a.gameName
          bVal = b.gameName
          break
        default:
          aVal = a.popularityScore
          bVal = b.popularityScore
      }

      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return sortOrder === 'asc'
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal)
      }

      return sortOrder === 'asc'
        ? (aVal as number) - (bVal as number)
        : (bVal as number) - (aVal as number)
    })

    return filtered
  },
})

