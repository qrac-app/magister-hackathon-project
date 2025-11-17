/**
 * F006-T04: Admin source candidates and approval
 * Handles Firecrawl-discovered source candidates and admin approval workflow
 */

import { query, mutation, action, internalMutation } from './_generated/server'
import { v } from 'convex/values'
import { api, internal } from './_generated/api'
import { assertAdmin } from './adminAuth'

const INTERNAL_API = internal as Record<string, any>
const PUBLIC_API = api as Record<string, any>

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

    const candidates = edition.sourceCandidates || []
    const trimmedRulebookUrl = args.rulebookUrl.trim()
    const rulebookCandidate = candidates.find(
      (c) => c.type === 'rulebook' && c.url === trimmedRulebookUrl
    )
    const isManualRulebook = !rulebookCandidate

    if (!isValidHttpUrl(trimmedRulebookUrl)) {
      throw new Error('Rulebook URL must be a valid http(s) URL')
    }

    const forumUrls = (args.forumUrls ?? []).map((url) => url.trim()).filter(Boolean)

    const upsertResult = await ctx.runMutation(INTERNAL_API.adminCandidates.upsertDocumentsForApproval, {
      editionId: args.editionId,
      rulebookUrl: trimmedRulebookUrl,
      forumUrls: forumUrls.slice(0, 2),
      rulebookTitle: rulebookCandidate?.title || (isManualRulebook ? 'Manual rulebook' : 'Rulebook'),
      now,
    })

    // Transition pipeline state to 'ingesting'
    await ctx.db.patch(args.editionId, {
      pipeline: {
        state: 'ingesting',
        progressPct: 10,
        lastUpdated: now,
      },
      updatedAt: now,
    })

    // Kick off real ingest in the background
    await ctx.scheduler.runAfter(0, PUBLIC_API.adminCandidates.runEditionIngest, {
      editionId: args.editionId,
      documentId: upsertResult.rulebookDocumentId,
    })

    return {
      success: true,
      message: 'Ingest started',
      editionId: args.editionId,
    }
  },
})

export const runEditionIngest = action({
  args: {
    editionId: v.id('gameEditions'),
    documentId: v.id('documents'),
  },
  handler: async (ctx, args) => {
    try {
      const document = await ctx.runQuery(INTERNAL_API.rulebookParsing.getRulebookDocument, {
        documentId: args.documentId,
      })

      const apiKey = process.env.REDUCTO_API_KEY
      if (!apiKey) {
        throw new Error('Missing REDUCTO_API_KEY environment variable')
      }

      // Start parse if not already started
      let reductoJobId = document.document.reductoJobId
      if (!reductoJobId) {
        const parseStart = await ctx.runAction(PUBLIC_API.rulebookParsing.startRulebookParse, {
          documentId: args.documentId,
        })
        reductoJobId = parseStart.jobId
      }
      return { jobId: reductoJobId, started: true }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      await ctx.runMutation(INTERNAL_API.adminCandidates.markEditionIngestError, {
        editionId: args.editionId,
        message,
      })
      throw error
    }
  },
})

export const upsertDocumentsForApproval = internalMutation({
  args: {
    editionId: v.id('gameEditions'),
    rulebookUrl: v.string(),
    forumUrls: v.array(v.string()),
    rulebookTitle: v.string(),
    now: v.number(),
  },
  handler: async (ctx, args) => {
    const existingDocs = await ctx.db
      .query('documents')
      .filter((q) => q.eq(q.field('gameEditionId'), args.editionId))
      .collect()

    const existingUrls = new Map(existingDocs.map((d) => [d.sourceUrl, d]))

    let rulebookDocumentId = existingUrls.get(args.rulebookUrl)?._id
    if (!rulebookDocumentId) {
      rulebookDocumentId = await ctx.db.insert('documents', {
        gameEditionId: args.editionId,
        type: 'rulebook',
        sourceUrl: args.rulebookUrl,
        title: args.rulebookTitle,
        language: 'en',
        isOfficial: true,
        createdAt: args.now,
        updatedAt: args.now,
      })
    }

    const forumUrls = args.forumUrls.slice(0, 2)
    for (const forumUrl of forumUrls) {
      if (existingUrls.has(forumUrl)) continue
      await ctx.db.insert('documents', {
        gameEditionId: args.editionId,
        type: 'forum',
        sourceUrl: forumUrl,
        title: 'Forum Thread',
        language: 'en',
        isOfficial: false,
        createdAt: args.now,
        updatedAt: args.now,
      })
    }

    return { rulebookDocumentId }
  },
})

export const markEditionReadyWithPipeline = internalMutation({
  args: {
    editionId: v.id('gameEditions'),
    documentId: v.id('documents'),
  },
  handler: async (ctx, args) => {
    // Ensure edition exists
    const edition = await ctx.db.get(args.editionId)
    if (!edition) return

    const now = Date.now()

    await ctx.db.patch(args.editionId, {
      isRulesReady: true,
      pipeline: {
        state: 'ready',
        progressPct: 100,
        lastUpdated: now,
      },
      updatedAt: now,
    })

    // Promote parent title to active
    const title = await ctx.db.get(edition.gameTitleId)
    if (title && !title.isActive) {
      await ctx.db.patch(title._id, {
        isActive: true,
        updatedAt: now,
      })
    }

    await ctx.db.patch(args.documentId, {
      updatedAt: now,
    })
  },
})

export const markEditionIngestError = internalMutation({
  args: {
    editionId: v.id('gameEditions'),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.editionId, {
      pipeline: {
        state: 'error',
        progressPct: 0,
        lastUpdated: Date.now(),
        errorMessage: args.message,
      },
      updatedAt: Date.now(),
    })
  },
})

export const finalizeIngestFromParse = action({
  args: {
    editionId: v.id('gameEditions'),
    documentId: v.id('documents'),
  },
  handler: async (ctx, args) => {
    try {
      const ingestResult = await ctx.runAction(PUBLIC_API.ingest.ingestRulebook, {
        documentId: args.documentId,
      })

      await ctx.runMutation(INTERNAL_API.adminCandidates.markEditionReadyWithPipeline, {
        editionId: args.editionId,
        documentId: args.documentId,
      })

      return ingestResult
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      await ctx.runMutation(INTERNAL_API.adminCandidates.markEditionIngestError, {
        editionId: args.editionId,
        message,
      })
      throw error
    }
  },
})

function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch (error) {
    return false
  }
}
