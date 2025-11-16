/**
 * F006-T03: Admin game detail queries
 * Provides detailed view of a single game/edition's pipeline state, jobs, docs, and errors
 */

import { query } from './_generated/server'
import { v } from 'convex/values'
import { assertAdmin } from './adminAuth'
import type { Id } from './_generated/dataModel'

/**
 * T03-S7: Admin get game details
 * Returns comprehensive details for a single edition:
 * - Current pipeline state and progress %
 * - Timeline of ingest jobs (type, state, timestamps, duration)
 * - List of discovered documents (URL, type, language, size)
 * - Most recent error (if any)
 */
export const adminGetGameDetails = query({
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

    // Get the parent title
    const title = await ctx.db.get(edition.gameTitleId)

    // Get pipeline state
    const pipeline = edition.pipeline || {
      state: 'idle' as const,
      progressPct: 0,
      lastUpdated: edition.updatedAt,
    }

    // Get ingest jobs for this edition
    const jobs = await ctx.db
      .query('ingestJobs')
      .withIndex('by_edition', (q) => q.eq('gameEditionId', args.editionId))
      .collect()

    // Sort jobs by creation time (most recent first)
    jobs.sort((a, b) => b.createdAt - a.createdAt)

    // Transform jobs for timeline
    const jobTimeline = jobs.map((job) => {
      const durationMs = job.finishedAt && job.startedAt 
        ? job.finishedAt - job.startedAt 
        : null
      
      return {
        _id: job._id,
        step: job.step,
        status: job.status,
        startedAt: job.startedAt,
        finishedAt: job.finishedAt,
        durationMs,
        attempt: job.attempt,
        errorMessage: job.errorMessage,
        metadata: job.metadata,
        createdAt: job.createdAt,
      }
    })

    // Get documents for this edition
    const documents = await ctx.db
      .query('documents')
      .filter((q) => q.eq(q.field('gameEditionId'), args.editionId))
      .collect()

    const documentsList = documents.map((doc) => ({
      _id: doc._id,
      type: doc.type,
      sourceUrl: doc.sourceUrl,
      title: doc.title,
      language: doc.language,
      pages: doc.pages,
      isOfficial: doc.isOfficial,
      createdAt: doc.createdAt,
    }))

    // Find the most recent error (from pipeline or latest failed job)
    let lastError: { message: string; when: number; where: string } | null = null
    
    if (pipeline.errorMessage) {
      lastError = {
        message: pipeline.errorMessage,
        when: pipeline.lastUpdated,
        where: 'Pipeline',
      }
    } else {
      const failedJob = jobs.find((j) => j.status === 'error')
      if (failedJob && failedJob.errorMessage) {
        lastError = {
          message: failedJob.errorMessage,
          when: failedJob.finishedAt || failedJob.createdAt,
          where: `Step: ${failedJob.step}`,
        }
      }
    }

    return {
      edition: {
        _id: edition._id,
        name: edition.name,
        kind: edition.kind,
        yearPublished: edition.yearPublished,
        isRulesReady: edition.isRulesReady,
      },
      title: title ? {
        _id: title._id,
        name: title.name,
        slug: title.slug,
      } : null,
      pipeline: {
        state: pipeline.state,
        progressPct: pipeline.progressPct,
        lastUpdated: pipeline.lastUpdated,
      },
      jobTimeline,
      documents: documentsList,
      lastError,
      sourceCandidates: edition.sourceCandidates || [],
    }
  },
})

