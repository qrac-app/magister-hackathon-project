import type { Doc, Id } from './_generated/dataModel'
import { internal } from './_generated/api'
import { action, internalMutation } from './_generated/server'
import { v } from 'convex/values'

import { createFirecrawlClient, discoverGameSourcesByName } from '@magister/firecrawl'

const INTERNAL_API = internal as Record<string, any>

type RulebookCandidate = {
  type: 'rulebook'
  url: string
  title?: string
  confidence?: number
  createdAt: number
  updatedAt: number
}

export const prepareGameFromName = action({
  args: {
    name: v.string(),
    publisherName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const apiKey = process.env.FIRECRAWL_API_KEY
    if (!apiKey) {
      throw new Error('FIRECRAWL_API_KEY environment variable is required')
    }

    const name = args.name.trim()
    if (!name) {
      throw new Error('Game name cannot be empty')
    }

    const now = Date.now()
    const slug = slugify(name)

    const title = await ctx.runMutation(INTERNAL_API.prepareGame.upsertTitle, {
      name,
      slug,
      publisherName: args.publisherName,
      now,
    })

    const edition = await ctx.runMutation(INTERNAL_API.prepareGame.ensureBaseEdition, {
      gameTitleId: title._id,
      gameName: name,
      now,
    })

    const pipelineState = edition.pipeline?.state
    if (pipelineState === 'ingesting' || pipelineState === 'ready' || edition.isRulesReady) {
      return {
        status: 'skipped' as const,
        reason: 'already_ingesting_or_ready' as const,
        titleId: title._id,
        editionId: edition._id,
      }
    }

    await ctx.runMutation(INTERNAL_API.prepareGame.setPipelineState, {
      editionId: edition._id,
      pipeline: {
        state: 'discovering',
        progressPct: 10,
        lastUpdated: now,
      },
    })

    try {
      const client = createFirecrawlClient({ apiKey, fetchFn: fetch })
      const discovered = await discoverGameSourcesByName(client, name)

      const candidates = buildRulebookCandidates(discovered, now)

      if (discovered.officialName) {
        await ctx.runMutation(INTERNAL_API.prepareGame.applyOfficialName, {
          titleId: title._id,
          officialName: discovered.officialName,
        })
      }

      if (discovered.coverImageUrl && !title.imageUrl) {
        await ctx.runMutation(INTERNAL_API.prepareGame.setTitleImageIfMissing, {
          titleId: title._id,
          imageUrl: discovered.coverImageUrl,
        })
      }

      if (candidates.length === 0) {
        await ctx.runMutation(INTERNAL_API.prepareGame.setPipelineError, {
          editionId: edition._id,
          message: 'no_candidates_found',
        })
        return {
          status: 'error' as const,
          reason: 'no_candidates_found',
          titleId: title._id,
          editionId: edition._id,
        }
      }

      await ctx.runMutation(INTERNAL_API.prepareGame.setCandidatesAndPipeline, {
        editionId: edition._id,
        candidates,
      })

      return {
        status: 'ok' as const,
        titleId: title._id,
        editionId: edition._id,
        candidatesCount: candidates.length,
      }
    } catch (error) {
      await ctx.runMutation(INTERNAL_API.prepareGame.setPipelineError, {
        editionId: edition._id,
        message: error instanceof Error ? error.message : String(error),
      })
      return {
        status: 'error' as const,
        reason: 'firecrawl_failed',
        message: error instanceof Error ? error.message : String(error),
        titleId: title._id,
        editionId: edition._id,
      }
    }
  },
})

export const upsertTitle = internalMutation({
  args: {
    name: v.string(),
    slug: v.string(),
    publisherName: v.optional(v.string()),
    now: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query('gameTitles')
      .filter((q) => q.eq(q.field('slug'), args.slug))
      .collect()

    const current = existing[0]
    if (!current) {
      const publisherNames = normalizePublisher(args.publisherName)
      const id = await ctx.db.insert('gameTitles', {
        name: args.name,
        slug: args.slug,
        publisherNames,
        isActive: false,
        createdAt: args.now,
        updatedAt: args.now,
      })
      const inserted = await ctx.db.get(id)
      if (!inserted) {
        throw new Error('Failed to create game title')
      }
      return inserted
    }

    const updates: Partial<Doc<'gameTitles'>> = {}
    if (current.name !== args.name) {
      updates.name = args.name
    }
    const publisherNames = normalizePublisher(args.publisherName)
    if (publisherNames) {
      const merged = Array.from(
        new Set([...(current.publisherNames ?? []), ...publisherNames]),
      )
      if (!arraysEqual(merged, current.publisherNames ?? [])) {
        updates.publisherNames = merged
      }
    }

    if (Object.keys(updates).length > 0) {
      updates.updatedAt = args.now
      await ctx.db.patch(current._id, updates)
      return { ...current, ...updates }
    }
    return current
  },
})

export const ensureBaseEdition = internalMutation({
  args: {
    gameTitleId: v.id('gameTitles'),
    gameName: v.string(),
    now: v.number(),
  },
  handler: async (ctx, args) => {
    const editions = await ctx.db
      .query('gameEditions')
      .filter((q) => q.eq(q.field('gameTitleId'), args.gameTitleId))
      .collect()

    const existingBase =
      editions.find((ed) => ed.kind === 'base' && ed.isCurrent) ||
      editions.find((ed) => ed.kind === 'base')

    if (!existingBase) {
      const pipeline = {
        state: 'discovering' as const,
        progressPct: 0,
        lastUpdated: args.now,
      }
      const id = await ctx.db.insert('gameEditions', {
        gameTitleId: args.gameTitleId,
        name: `${args.gameName} (Base)`,
        kind: 'base',
        isCurrent: true,
        isRulesReady: false,
        pipeline,
        createdAt: args.now,
        updatedAt: args.now,
      })
      const inserted = await ctx.db.get(id)
      if (!inserted) {
        throw new Error('Failed to create base edition')
      }
      return inserted
    }

    return existingBase
  },
})

export const setPipelineState = internalMutation({
  args: {
    editionId: v.id('gameEditions'),
    pipeline: v.object({
      state: v.union(
        v.literal('idle'),
        v.literal('queued'),
        v.literal('discovering'),
        v.literal('waiting_admin'),
        v.literal('ingesting'),
        v.literal('ready'),
        v.literal('error'),
        v.literal('skipped'),
      ),
      progressPct: v.number(),
      lastUpdated: v.number(),
      errorMessage: v.optional(v.string()),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.editionId, {
      pipeline: args.pipeline,
      updatedAt: args.pipeline.lastUpdated,
    })
  },
})

export const setPipelineError = internalMutation({
  args: {
    editionId: v.id('gameEditions'),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.runMutation(INTERNAL_API.prepareGame.setPipelineState, {
      editionId: args.editionId,
      pipeline: {
        state: 'error',
        progressPct: 0,
        lastUpdated: Date.now(),
        errorMessage: args.message,
      },
    })
  },
})

export const setTitleImageIfMissing = internalMutation({
  args: {
    titleId: v.id('gameTitles'),
    imageUrl: v.string(),
  },
  handler: async (ctx, args) => {
    const title = await ctx.db.get(args.titleId)
    if (!title) return
    if (title.imageUrl) return
    await ctx.db.patch(args.titleId, {
      imageUrl: args.imageUrl,
      updatedAt: Date.now(),
    })
  },
})

export const applyOfficialName = internalMutation({
  args: {
    titleId: v.id('gameTitles'),
    officialName: v.string(),
  },
  handler: async (ctx, args) => {
    const title = await ctx.db.get(args.titleId)
    if (!title) return

    const normalized = args.officialName.trim()
    if (normalized.length === 0 || normalized === title.name) return

    await ctx.db.patch(args.titleId, {
      name: normalized,
      updatedAt: Date.now(),
    })
  },
})

export const setCandidatesAndPipeline = internalMutation({
  args: {
    editionId: v.id('gameEditions'),
    candidates: v.array(
      v.object({
        type: v.literal('rulebook'),
        url: v.string(),
        title: v.optional(v.string()),
        confidence: v.optional(v.number()),
        createdAt: v.number(),
        updatedAt: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.editionId, {
      sourceCandidates: args.candidates,
      pipeline: {
        state: 'waiting_admin',
        progressPct: 100,
        lastUpdated: Date.now(),
      },
      updatedAt: Date.now(),
    })
  },
})

function buildRulebookCandidates(discovered: {
  rulebookCandidates?: Array<{ url: string; title?: string; confidence?: number }>
}, now: number): RulebookCandidate[] {
  const candidates = discovered.rulebookCandidates ?? []
  return candidates.map((candidate) => ({
    type: 'rulebook',
    url: candidate.url,
    title: candidate.title,
    confidence: candidate.confidence,
    createdAt: now,
    updatedAt: now,
  }))
}

function normalizePublisher(publisherName?: string): string[] | undefined {
  if (!publisherName) return undefined
  const normalized = publisherName.trim()
  if (!normalized) return undefined
  return [normalized]
}

function slugify(value: string): string {
  const base = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return base.length > 0 ? base : 'game'
}

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false
  return a.every((value, index) => value === b[index])
}

export type PrepareGameFromNameResult =
  | {
      status: 'ok'
      titleId: Id<'gameTitles'>
      editionId: Id<'gameEditions'>
      candidatesCount: number
    }
  | {
      status: 'error'
      reason: 'no_candidates_found' | 'firecrawl_failed'
      message?: string
      titleId: Id<'gameTitles'>
      editionId: Id<'gameEditions'>
    }
  | {
      status: 'skipped'
      reason: 'already_ingesting_or_ready'
      titleId: Id<'gameTitles'>
      editionId: Id<'gameEditions'>
    }
