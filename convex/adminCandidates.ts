/**
 * F006-T04: Admin source candidates and approval
 * Handles Firecrawl-discovered source candidates and admin approval workflow
 */

import { query, mutation } from './_generated/server'
import { v } from 'convex/values'
import { assertAdmin } from './adminAuth'

/**
 * T04-S9: Get source candidates for an edition in waiting_admin state
 * Returns Firecrawl-discovered candidates grouped by type
 */
export const adminGetEditionCandidates = query({
  args: {
    token: v.string(),
    editionId: v.id('gameEditions'),
  },
  handler: async (ctx, args) => {
    // Enforce admin auth
    await assertAdmin(ctx, args.token)

    // Get the edition
    const edition = await ctx.db.get(args.editionId)
    if (!edition) {
      throw new Error('Edition not found')
    }

    // Check if edition is in waiting_admin state
    const pipeline = edition.pipeline
    if (!pipeline || pipeline.state !== 'waiting_admin') {
      throw new Error('Edition is not in waiting_admin state')
    }

    // Get source candidates
    const candidates = edition.sourceCandidates || []

    // Group by type
    const rulebookCandidates = candidates.filter((c) => c.type === 'rulebook')
    const faqCandidates = candidates.filter((c) => c.type === 'faq')
    const errataCandidates = candidates.filter((c) => c.type === 'errata')
    const forumCandidates = candidates.filter((c) => c.type === 'bgg_forum')

    return {
      editionId: edition._id,
      state: pipeline.state,
      candidates: {
        rulebook: rulebookCandidates,
        faq: faqCandidates,
        errata: errataCandidates,
        forums: forumCandidates,
      },
    }
  },
})

/**
 * T04-S11: Approve edition sources and start ingest
 * Creates document records, transitions state, and enqueues ingest
 */
export const adminApproveEditionSources = mutation({
  args: {
    token: v.string(),
    editionId: v.id('gameEditions'),
    rulebookUrl: v.string(),
    forumUrls: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    // Enforce admin auth (admin role required)
    await assertAdmin(ctx, args.token, 'admin')

    const now = Date.now()

    // Get the edition
    const edition = await ctx.db.get(args.editionId)
    if (!edition) {
      throw new Error('Edition not found')
    }

    // Validate state
    const pipeline = edition.pipeline
    if (!pipeline || pipeline.state !== 'waiting_admin') {
      throw new Error('Edition is not in waiting_admin state')
    }

    // Validate that selected URLs exist in candidates
    const candidates = edition.sourceCandidates || []
    const rulebookCandidate = candidates.find(
      (c) => c.type === 'rulebook' && c.url === args.rulebookUrl
    )
    if (!rulebookCandidate) {
      throw new Error('Selected rulebook URL is not a valid candidate')
    }

    // Check for existing documents to avoid duplicates
    const existingDocs = await ctx.db
      .query('documents')
      .filter((q) => q.eq(q.field('gameEditionId'), args.editionId))
      .collect()

    const existingUrls = new Set(existingDocs.map((d) => d.sourceUrl))

    // Create document for rulebook if not exists
    if (!existingUrls.has(args.rulebookUrl)) {
      await ctx.db.insert('documents', {
        gameEditionId: args.editionId,
        type: 'rulebook',
        sourceUrl: args.rulebookUrl,
        title: rulebookCandidate.title || 'Rulebook',
        language: 'en',
        isOfficial: true,
        createdAt: now,
        updatedAt: now,
      })
    }

    // Create documents for forums (max 2)
    const forumUrls = args.forumUrls?.slice(0, 2) || []
    for (const forumUrl of forumUrls) {
      if (!existingUrls.has(forumUrl)) {
        const forumCandidate = candidates.find(
          (c) => c.type === 'bgg_forum' && c.url === forumUrl
        )
        if (forumCandidate) {
          await ctx.db.insert('documents', {
            gameEditionId: args.editionId,
            type: 'forum',
            sourceUrl: forumUrl,
            title: forumCandidate.title || 'Forum Thread',
            language: 'en',
            isOfficial: false,
            createdAt: now,
            updatedAt: now,
          })
        }
      }
    }

    // Transition pipeline state to 'ingesting'
    await ctx.db.patch(args.editionId, {
      pipeline: {
        state: 'ingesting',
        progressPct: 10,
        lastUpdated: now,
      },
      updatedAt: now,
    })

    // Create initial ingest job (fetchDocs step)
    await ctx.db.insert('ingestJobs', {
      gameEditionId: args.editionId,
      step: 'fetchDocs',
      status: 'queued',
      attempt: 1,
      createdAt: now,
    })

    // TODO: In a real implementation, this would trigger a Trigger.dev workflow
    // or other async ingest pipeline. For now, we just create the job record.

    return {
      success: true,
      message: 'Ingest started',
      editionId: args.editionId,
    }
  },
})

