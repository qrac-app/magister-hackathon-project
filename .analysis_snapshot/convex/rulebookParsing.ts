import type { Id } from './_generated/dataModel'
import {
  action,
  httpAction,
  internalMutation,
  internalQuery,
} from './_generated/server'
import { api, internal } from './_generated/api'
import { v } from 'convex/values'

import {
  createReductoClient,
  normalizeWebhookPayload,
  verifySvixWebhook,
} from '@magister/reducto'

export const startRulebookParse = action({
  args: {
    documentId: v.id('documents'),
  },
  handler: async (ctx, args) => {
    const { document, edition } = await ctx.runQuery(
      internal.rulebookParsing.getRulebookDocument,
      { documentId: args.documentId },
    )

    const apiKey = process.env.REDUCTO_API_KEY
    if (!apiKey) {
      throw new Error('Missing REDUCTO_API_KEY environment variable')
    }

    const client = createReductoClient({ apiKey })
    const response = await client.startParse({
      inputUrl: document.sourceUrl,
      metadata: {
        documentId: document._id,
        editionId: edition._id,
      },
    })

    const now = Date.now()
    await ctx.runMutation(
      internal.rulebookParsing.markRulebookParseJob,
      {
        documentId: args.documentId,
        jobId: response.job_id,
        status: response.status ?? 'queued',
        pdfUrl: response.pdf_url ?? undefined,
        resultUrl: response.result_url ?? undefined,
        timestamp: now,
      },
    )

    return {
      jobId: response.job_id,
      status: response.status ?? 'queued',
    }
  },
})

export const recordReductoResult = action({
  args: {
    documentId: v.optional(v.id('documents')),
    jobId: v.string(),
    status: v.string(),
    pdfUrl: v.optional(v.string()),
    resultUrl: v.optional(v.string()),
    resultData: v.optional(v.any()),
    error: v.optional(v.string()),
    startedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
    receivedAt: v.optional(v.number()),
    metadata: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const resolvedDocumentId =
      args.documentId ??
      (typeof args.metadata === 'object' &&
      args.metadata &&
      typeof (args.metadata as Record<string, unknown>).documentId === 'string'
        ? ((args.metadata as Record<string, string>).documentId as Id<'documents'>)
        : undefined)

    const document =
      resolvedDocumentId !== undefined
        ? (
            await ctx.runQuery(internal.rulebookParsing.getRulebookDocument, {
              documentId: resolvedDocumentId,
            })
          ).document
        : await ctx.runQuery(
            internal.rulebookParsing.findDocumentByJobId,
            { jobId: args.jobId },
          )

    if (!document) {
      throw new Error('Document not found for webhook payload')
    }

    let newStorageId = document.reductoResultStorageId
    if (args.resultData !== undefined) {
      const blob = new Blob(
        [JSON.stringify(args.resultData)],
        { type: 'application/json' },
      )
      const storedId = await ctx.storage.store(blob)
      if (document.reductoResultStorageId) {
        await ctx.storage.delete(document.reductoResultStorageId)
      }
      newStorageId = storedId
    }

    await ctx.runMutation(
        internal.rulebookParsing.applyReductoResultPatch,
        {
          documentId: document._id,
          editionId: document.gameEditionId,
          jobId: args.jobId,
          status: args.status,
          pdfUrl: args.pdfUrl ?? undefined,
          resultUrl: args.resultUrl ?? undefined,
          storageId: newStorageId ?? undefined,
          error: args.error ?? undefined,
          startedAt: args.startedAt ?? undefined,
          completedAt: args.completedAt ?? undefined,
          receivedAt: args.receivedAt ?? Date.now(),
        },
      )

    // If parse completed, trigger ingest asynchronously
    if (args.status.toLowerCase() === 'completed') {
      await ctx.scheduler.runAfter(0, api.adminCandidates.finalizeIngestFromParse, {
        editionId: document.gameEditionId,
        documentId: document._id,
      })
    }
  },
})

const extractDocumentId = (
  metadata: unknown,
): Id<'documents'> | undefined => {
  if (
    typeof metadata === 'object' &&
    metadata &&
    typeof (metadata as Record<string, unknown>).documentId === 'string'
  ) {
    return (metadata as { documentId: string }).documentId as Id<'documents'>
  }
  return undefined
}

async function fetchResultPayload(url: string) {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Failed to fetch Reducto result (status ${response.status})`)
  }
  return response.json()
}

export const reductoWebhook = httpAction(async (ctx, request) => {
  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 })
  }

  const secret = process.env.REDUCTO_WEBHOOK_SECRET
  if (!secret) {
    console.error('Missing REDUCTO_WEBHOOK_SECRET environment variable')
    return new Response('Webhook secret not configured', { status: 500 })
  }

  const rawBody = await request.text()

  let normalizedPayload
  try {
    const payload = verifySvixWebhook(
      secret,
      {
        'svix-id': request.headers.get('svix-id') ?? undefined,
        'svix-timestamp': request.headers.get('svix-timestamp') ?? undefined,
        'svix-signature': request.headers.get('svix-signature') ?? undefined,
      },
      rawBody,
    )
    normalizedPayload = normalizeWebhookPayload(payload)
  } catch (error) {
    console.error('Reducto webhook verification failed', error)
    return new Response('Invalid signature', { status: 401 })
  }

  let resultData = normalizedPayload.inlineResult
  if (!resultData && normalizedPayload.resultUrl) {
    try {
      resultData = await fetchResultPayload(normalizedPayload.resultUrl)
    } catch (error) {
      console.error('Failed to download Reducto result payload', error)
      return new Response('Failed to fetch result', { status: 502 })
    }
  }

  try {
    await ctx.runAction(api.rulebookParsing.recordReductoResult, {
      documentId: extractDocumentId(normalizedPayload.metadata),
      jobId: normalizedPayload.jobId,
      status: normalizedPayload.status,
      pdfUrl: normalizedPayload.pdfUrl,
      resultUrl: normalizedPayload.resultUrl,
      resultData: resultData as unknown,
      error: normalizedPayload.errorMessage,
      startedAt: normalizedPayload.startedAt,
      completedAt: normalizedPayload.completedAt,
      receivedAt: Date.now(),
      metadata: normalizedPayload.metadata,
    })
  } catch (error) {
    console.error('Failed to record Reducto result in Convex', error)
    return new Response('Persist error', { status: 500 })
  }

  return new Response('ok', { status: 200 })
})

export const getRulebookDocument = internalQuery({
  args: {
    documentId: v.id('documents'),
  },
  handler: async (ctx, args) => {
    const document = await ctx.db.get(args.documentId)
    if (!document) {
      throw new Error('Document not found')
    }

    const edition = await ctx.db.get(document.gameEditionId)
    if (!edition) {
      throw new Error('Associated edition not found')
    }

    return { document, edition }
  },
})

export const markRulebookParseJob = internalMutation({
  args: {
    documentId: v.id('documents'),
    jobId: v.string(),
    status: v.string(),
    pdfUrl: v.optional(v.string()),
    resultUrl: v.optional(v.string()),
    timestamp: v.number(),
  },
  handler: async (ctx, args) => {
    const document = await ctx.db.get(args.documentId)
    if (!document) {
      throw new Error('Document not found when marking parse job')
    }

    await ctx.db.patch(document._id, {
      reductoJobId: args.jobId,
      reductoStatus: args.status,
      reductoPdfUrl: args.pdfUrl ?? document.reductoPdfUrl,
      reductoResultUrl: args.resultUrl ?? document.reductoResultUrl,
      reductoUpdatedAt: args.timestamp,
      reductoStartedAt: document.reductoStartedAt ?? args.timestamp,
      reductoLastError: undefined,
    })
  },
})

export const applyReductoResultPatch = internalMutation({
  args: {
    documentId: v.id('documents'),
    editionId: v.id('gameEditions'),
    jobId: v.string(),
    status: v.string(),
    pdfUrl: v.optional(v.string()),
    resultUrl: v.optional(v.string()),
    storageId: v.optional(v.id('_storage')),
    error: v.optional(v.string()),
    startedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
    receivedAt: v.number(),
  },
  handler: async (ctx, args) => {
    const document = await ctx.db.get(args.documentId)
    if (!document) {
      throw new Error('Document not found for webhook payload')
    }

    if (document.gameEditionId !== args.editionId) {
      throw new Error('Edition mismatch for webhook payload')
    }

    const patch: Partial<typeof document> = {
      reductoJobId: args.jobId,
      reductoStatus: args.status,
      reductoPdfUrl: args.pdfUrl ?? document.reductoPdfUrl,
      reductoResultUrl: args.resultUrl ?? document.reductoResultUrl,
      reductoLastError: args.error,
      reductoUpdatedAt: args.receivedAt,
      reductoStartedAt: args.startedAt ?? document.reductoStartedAt,
      reductoCompletedAt: args.completedAt ?? document.reductoCompletedAt,
    }

    if (args.storageId) {
      patch.reductoResultStorageId = args.storageId
    }

    await ctx.db.patch(document._id, patch)
  },
})

export const findDocumentByJobId = internalQuery({
  args: {
    jobId: v.string(),
  },
  handler: async (ctx, args) => {
    const doc = await ctx.db
      .query('documents')
      .filter((q) => q.eq(q.field('reductoJobId'), args.jobId))
      .first()
    if (!doc) {
      return null
    }
    return doc
  },
})
