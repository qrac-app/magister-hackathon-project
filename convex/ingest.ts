import type { Doc, Id } from './_generated/dataModel'
import { action, internalMutation, internalQuery } from './_generated/server'
import { internal } from './_generated/api'
import { v } from 'convex/values'

import { createReductoClient } from '@magister/reducto'

const INTERNAL_API = internal as Record<string, any>

type NormalizedChunk = {
  text: string
  embeddingText: string
  pageStart?: number
  pageEnd?: number
  sectionPath?: string
}

const DEFAULT_EMBEDDING_MODEL = '@cf/baai/bge-base-en-v1.5'
const EMBEDDING_TEXT_LIMIT = 4000

export const ingestRulebook = action({
  args: {
    documentId: v.id('documents'),
  },
  handler: async (ctx, args) => {
    const { document, edition } = await ctx.runQuery(
      INTERNAL_API.ingest.getDocumentForIngest,
      {
        documentId: args.documentId,
      },
    )

    const resultPayload = await loadReductoResult(ctx, document)
    const normalizedChunks = normalizeReductoChunks(resultPayload)
    if (normalizedChunks.length === 0) {
      throw new Error('Reducto parse payload did not include any chunks')
    }

    const embeddings = await generateEmbeddings(
      normalizedChunks.map((chunk) => chunk.embeddingText),
    )
    if (embeddings.length !== normalizedChunks.length) {
      throw new Error('Mismatched embeddings returned from Workers AI')
    }

    await ctx.runMutation(INTERNAL_API.ingest.clearChunksForDocument, {
      documentId: document._id,
    })

    const now = Date.now()
    const sourceType = document.type === 'rulebook' ? 'rules' : document.type

    let inserted = 0
    for (let i = 0; i < normalizedChunks.length; i += 1) {
      const chunk = normalizedChunks[i]
      const embedding = embeddings[i]

      if (!embedding || embedding.length === 0) {
        continue
      }

      await ctx.runMutation(INTERNAL_API.ingest.insertChunk, {
        documentId: document._id,
        editionId: edition._id,
        chunk: {
          text: chunk.text,
          pageStart: chunk.pageStart,
          pageEnd: chunk.pageEnd,
          sectionPath: chunk.sectionPath,
        },
        embedding,
        metadata: {
          sourceType,
          isOfficial: document.isOfficial,
          createdAt: now,
        },
      })
      inserted += 1
    }

    if (inserted === 0) {
      throw new Error('Reducto payload did not produce any insertable chunks')
    }

    await ctx.runMutation(INTERNAL_API.ingest.markEditionReady, {
      editionId: edition._id,
      documentId: document._id,
      completedAt: now,
    })

    return {
      documentId: document._id,
      editionId: edition._id,
      chunksInserted: inserted,
    }
  },
})

export const clearChunksForDocument = internalMutation({
  args: {
    documentId: v.id('documents'),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query('chunks')
      .filter((q) => q.eq(q.field('documentId'), args.documentId))
      .collect()
    await Promise.all(existing.map((chunk) => ctx.db.delete(chunk._id)))
  },
})

export const insertChunk = internalMutation({
  args: {
    documentId: v.id('documents'),
    editionId: v.id('gameEditions'),
    chunk: v.object({
      text: v.string(),
      pageStart: v.optional(v.number()),
      pageEnd: v.optional(v.number()),
      sectionPath: v.optional(v.string()),
    }),
    embedding: v.array(v.number()),
    metadata: v.object({
      sourceType: v.union(
        v.literal('rules'),
        v.literal('faq'),
        v.literal('errata'),
        v.literal('forum'),
      ),
      isOfficial: v.boolean(),
      createdAt: v.number(),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert('chunks', {
      gameEditionId: args.editionId,
      documentId: args.documentId,
      sourceType: args.metadata.sourceType,
      isOfficial: args.metadata.isOfficial,
      text: args.chunk.text,
      pageStart: args.chunk.pageStart,
      pageEnd: args.chunk.pageEnd,
      sectionPath: args.chunk.sectionPath,
      embedding: args.embedding,
      createdAt: args.metadata.createdAt,
    })
  },
})

export const markEditionReady = internalMutation({
  args: {
    editionId: v.id('gameEditions'),
    documentId: v.id('documents'),
    completedAt: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.editionId, {
      isRulesReady: true,
      updatedAt: args.completedAt,
    })
    await ctx.db.patch(args.documentId, {
      reductoCompletedAt: args.completedAt,
      reductoUpdatedAt: args.completedAt,
    })
  },
})

export const attachStoredResult = internalMutation({
  args: {
    documentId: v.id('documents'),
    storageId: v.id('_storage'),
    resultUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const document = await ctx.db.get(args.documentId)
    if (!document) {
      throw new Error('Document not found while attaching Reducto payload')
    }
    if (document.reductoResultStorageId) {
      await ctx.storage.delete(document.reductoResultStorageId)
    }
    await ctx.db.patch(args.documentId, {
      reductoResultStorageId: args.storageId,
      reductoResultUrl: args.resultUrl ?? document.reductoResultUrl,
      reductoUpdatedAt: Date.now(),
    })
  },
})

export const getDocumentForIngest = internalQuery({
  args: {
    documentId: v.id('documents'),
  },
  handler: async (ctx, args) => {
    const document = await ctx.db.get(args.documentId)
    if (!document) {
      throw new Error('Document not found for ingest')
    }
    const edition = await ctx.db.get(document.gameEditionId)
    if (!edition) {
      throw new Error('Edition not found for ingest')
    }
    return { document, edition }
  },
})

async function loadReductoResult(ctx: any, document: Doc<'documents'>) {
  if (document.reductoResultStorageId) {
    const blob = await ctx.storage.get(document.reductoResultStorageId)
    if (blob) {
      const text = await blob.text()
      const parsed = JSON.parse(text)
      if (hasChunkData(parsed)) {
        return parsed
      }
    }
  }

  const directPayload = await fetchAndPersistReductoResult(ctx, document)
  if (!directPayload || !hasChunkData(directPayload)) {
    throw new Error('Unable to retrieve Reducto result for document')
  }
  return directPayload
}

async function fetchAndPersistReductoResult(
  ctx: any,
  document: Doc<'documents'>,
) {
  const apiKey = process.env.REDUCTO_API_KEY
  if (!apiKey) {
    throw new Error('Missing REDUCTO_API_KEY environment variable')
  }
  const client = createReductoClient({ apiKey })

  if (!document.reductoJobId) {
    throw new Error('Document does not reference a Reducto job id')
  }

  const job = await client.getJob(document.reductoJobId)

  if (job.status !== 'Completed') {
    throw new Error(`Reducto job ${job.job_id ?? document.reductoJobId} status ${job.status}`)
  }

  const resultUrl =
    resolveResultUrl(job) ??
    document.reductoResultUrl

  let parsedData: any
  if (resultUrl) {
    parsedData = await fetchJsonFromUrl(resultUrl)
  } else {
    const inlineCandidate = resolveInlineResult(job)
    parsedData = inlineCandidate
  }

  if (!parsedData) {
    throw new Error('Could not download Reducto result payload')
  }

  const blob = new Blob([JSON.stringify(parsedData)], {
    type: 'application/json',
  })
  const storageId = await ctx.storage.store(blob)
  await ctx.runMutation(INTERNAL_API.ingest.attachStoredResult, {
    documentId: document._id,
    storageId,
    resultUrl,
  })
  return parsedData
}

async function fetchJsonFromUrl(url: string) {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(
      `Failed to download Reducto result: ${response.status} ${await response.text()}`,
    )
  }
  return await response.json()
}

function resolveResultUrl(job: any): string | undefined {
  const candidates = [
    job?.result?.url,
    job?.result?.result?.url,
    job?.result?.result_url,
    job?.result_url,
  ]
  return candidates.find(
    (candidate) => typeof candidate === 'string' && candidate.length > 0,
  )
}

function resolveInlineResult(job: any): any {
  if (hasChunkData(job?.result?.result)) {
    return job.result.result
  }
  if (hasChunkData(job?.result)) {
    return job.result
  }
  if (hasChunkData(job?.result?.data)) {
    return job.result.data
  }
  return undefined
}

function extractChunkCandidates(payload: any): any[] {
  if (!payload) {
    return []
  }
  if (Array.isArray(payload.chunks)) {
    return payload.chunks
  }
  if (Array.isArray(payload.result?.chunks)) {
    return payload.result.chunks
  }
  if (Array.isArray(payload.data?.chunks)) {
    return payload.data.chunks
  }
  if (Array.isArray(payload.result?.data?.chunks)) {
    return payload.result.data.chunks
  }
  return []
}

function hasChunkData(payload: any): boolean {
  return extractChunkCandidates(payload).length > 0
}

function normalizeReductoChunks(payload: any): NormalizedChunk[] {
  const chunkCandidates = extractChunkCandidates(payload)
  if (chunkCandidates.length === 0) {
    return []
  }

  const candidates: Array<NormalizedChunk | null> = chunkCandidates.map(
    (chunk: any) => {
      const text = extractChunkText(chunk)
      if (!text) {
        return null
      }

      const pageBounds = extractPageBounds(chunk)
      const sectionPath = extractSectionPath(chunk)

      return {
        text,
        embeddingText: truncateForEmbedding(text),
        pageStart: pageBounds?.start,
        pageEnd: pageBounds?.end,
        sectionPath,
      }
    },
  )

  return candidates.filter(
    (chunk): chunk is NormalizedChunk => chunk !== null,
  )
}

function extractChunkText(chunk: any): string | null {
  if (!chunk) {
    return null
  }
  if (typeof chunk.embed === 'string' && chunk.embed.trim().length > 0) {
    return chunk.embed.trim()
  }
  if (typeof chunk.content === 'string' && chunk.content.trim().length > 0) {
    return chunk.content.trim()
  }
  if (Array.isArray(chunk.blocks)) {
    const text = chunk.blocks
      .map((block: any) =>
        typeof block?.content === 'string' ? block.content.trim() : '',
      )
      .filter(Boolean)
      .join('\n')
    return text.trim() || null
  }
  return null
}

function extractPageBounds(chunk: any):
  | { start?: number; end?: number }
  | undefined {
  if (!Array.isArray(chunk?.blocks)) {
    return undefined
  }
  let minPage: number | undefined
  let maxPage: number | undefined
  for (const block of chunk.blocks) {
    const page =
      typeof block?.bbox?.page === 'number'
        ? block.bbox.page
        : typeof block?.bbox?.original_page === 'number'
          ? block.bbox.original_page
          : undefined
    if (page !== undefined) {
      if (minPage === undefined || page < minPage) {
        minPage = page
      }
      if (maxPage === undefined || page > maxPage) {
        maxPage = page
      }
    }
  }
  if (minPage === undefined && maxPage === undefined) {
    return undefined
  }
  return { start: minPage, end: maxPage }
}

function extractSectionPath(chunk: any): string | undefined {
  if (!Array.isArray(chunk?.blocks)) {
    return undefined
  }
  const headerBlock = chunk.blocks.find((block: any) =>
    typeof block?.type === 'string'
      ? block.type.toLowerCase().includes('header')
      : false,
  )
  if (
    headerBlock &&
    typeof headerBlock.content === 'string' &&
    headerBlock.content.trim().length > 0
  ) {
    return headerBlock.content.trim()
  }
  return undefined
}

function truncateForEmbedding(text: string): string {
  if (text.length <= EMBEDDING_TEXT_LIMIT) {
    return text
  }
  return text.slice(0, EMBEDDING_TEXT_LIMIT)
}

async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) {
    return []
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID
  const apiToken =
    process.env.CLOUDFLARE_AI_API_TOKEN ??
    process.env.CLOUDFLARE_WORKER_AI_TOKEN
  const gatewayUrl = process.env.CLOUDFLARE_AI_GATEWAY_URL
  const modelName =
    process.env.WORKERS_AI_EMBED_MODEL ?? DEFAULT_EMBEDDING_MODEL

  if (!gatewayUrl && (!accountId || !apiToken)) {
    throw new Error('Missing Workers AI credentials')
  }

  const endpoint = gatewayUrl
    ? `${gatewayUrl.replace(/\/$/, '')}/workers-ai/${encodeURIComponent(
        modelName,
      )}`
    : `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${encodeURIComponent(
        modelName,
      )}`

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (apiToken) {
    headers.Authorization = `Bearer ${apiToken}`
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ text: texts }),
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(
      `Workers AI embeddings failed (${response.status}): ${errorText}`,
    )
  }

  const body = (await response.json()) as any
  const data =
    body?.result?.data ??
    body?.result?.embeddings ??
    body?.result ??
    body?.data ??
    []

  if (!Array.isArray(data)) {
    throw new Error('Workers AI response did not include embedding data')
  }

  const embeddings = data.map((item: any) => {
    const raw = Array.isArray(item?.embedding)
      ? item.embedding
      : Array.isArray(item)
        ? item
        : []
    return raw.map((value: any) =>
      typeof value === 'number' ? value : Number(value) || 0,
    )
  })

  return embeddings
}
