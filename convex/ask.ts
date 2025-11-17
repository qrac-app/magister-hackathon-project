import { callOpenAI } from '@magister/openai-client'
import type { Doc, Id } from './_generated/dataModel'
import { action, internalMutation, internalQuery } from './_generated/server'
import { internal } from './_generated/api'
import { v } from 'convex/values'

import { generateEmbeddings, truncateForEmbedding } from './embeddings'

const TOP_CHUNK_LIMIT = 6
const VECTOR_SEARCH_LIMIT = 24

type CitationLabel = {
  label: string
  chunk: Doc<'chunks'>
  document?: Doc<'documents'> | null
}

type CitationRecord = {
  documentId: Id<'documents'>
  pageStart?: number
  pageEnd?: number
  sectionPath?: string
}

type AskResult = {
  ruling: string
  answer: string
  citations: Array<{
    documentTitle: string
    pageStart?: number
    pageEnd?: number
    sectionPath?: string
  }>
}

export const askGameQuestion = action({
  args: {
    editionId: v.id('gameEditions'),
    question: v.string(),
  },
  handler: async (ctx, args): Promise<AskResult> => {
    const normalizedQuestion = args.question.trim()
    if (!normalizedQuestion) {
      throw new Error('Question must be provided')
    }

    const edition = await ctx.runQuery(internal.ask.getEditionForAsk, {
      editionId: args.editionId,
    })
    if (!edition) {
      throw new Error('Edition not found')
    }
    if (!edition.isRulesReady) {
      throw new Error('Edition is not ready for questions')
    }

    const startTime = Date.now()
    const [questionEmbedding] = await generateEmbeddings([
      truncateForEmbedding(normalizedQuestion),
    ])
    if (!questionEmbedding || questionEmbedding.length === 0) {
      throw new Error('Failed to generate embedding for the question')
    }

    const vectorResults = await ctx.vectorSearch(
      'chunks',
      'by_embedding',
      {
        vector: questionEmbedding,
        limit: VECTOR_SEARCH_LIMIT,
        filter: (q) => q.eq('gameEditionId', args.editionId),
      },
    )

    if (vectorResults.length === 0) {
      throw new Error('No ingested rulebook content available for this edition')
    }

    const chunkIds = vectorResults.map((result) => result._id)
    const chunksWithDocuments = await ctx.runQuery(
      internal.ask.getChunksWithDocuments,
      {
        chunkIds,
      },
    )

    const hydratedChunks = chunksWithDocuments.slice(0, TOP_CHUNK_LIMIT)

    if (hydratedChunks.length === 0) {
      throw new Error('Unable to find relevant rulebook passages for this question')
    }

    const labeledChunks: CitationLabel[] = hydratedChunks.map(
      ({ chunk, document }, index) => ({
        label: `C${index + 1}`,
        chunk,
        document,
      }),
    )

    const contextBlock = labeledChunks
      .map((entry) => formatSource(entry))
      .join('\n\n')

    const prompt = [
      'You are an expert board-game rules arbiter.',
      'Use ONLY the provided sources to answer the user question.',
      'Return a JSON object with keys "ruling", "answer", and "citations" (array of source labels like ["C1","C2"]).',
      'The ruling must be a single concise sentence. The answer can be a short paragraph (Markdown allowed).',
      'Reference sources inline using [C#] that correspond to the provided labels.',
      '',
      'Sources:',
      contextBlock,
      '',
      `Question: ${normalizedQuestion}`,
    ].join('\n')

    const openAIResponse = await callOpenAI({
      system:
        'You answer questions about board-game rules with precise rulings and cite the provided sources.',
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
    })

    if (openAIResponse.type !== 'text') {
      throw new Error('Unexpected streaming response from OpenAI')
    }

    const parsed = parseModelResponse(openAIResponse.text)
    const citedLabels =
      parsed.citations.length > 0
        ? new Set(parsed.citations)
        : new Set(labeledChunks.map((entry) => entry.label))

    const citations = labeledChunks.filter((entry) =>
      citedLabels.has(entry.label),
    )

    const storedCitations: CitationRecord[] = citations.map((entry) => ({
      documentId: entry.chunk.documentId,
      pageStart: entry.chunk.pageStart,
      pageEnd: entry.chunk.pageEnd,
      sectionPath: entry.chunk.sectionPath,
    }))

    const readableCitations = citations.map((entry) => ({
      documentTitle: entry.document?.title ?? 'Rulebook',
      pageStart: entry.chunk.pageStart,
      pageEnd: entry.chunk.pageEnd,
      sectionPath: entry.chunk.sectionPath,
    }))

    const latency = Date.now() - startTime
    await ctx.runMutation(internal.ask.recordMessage, {
      editionId: args.editionId,
      message: {
        question: normalizedQuestion,
        ruling: parsed.ruling,
        answer: parsed.answer,
        citations: storedCitations,
        latencyMs: latency,
        tokensIn: openAIResponse.usage?.inputTokens ?? undefined,
        tokensOut: openAIResponse.usage?.outputTokens ?? undefined,
        createdAt: Date.now(),
      },
    })

    return {
      ruling: parsed.ruling,
      answer: parsed.answer,
      citations: readableCitations,
    }
  },
})

export const getEditionForAsk = internalQuery({
  args: {
    editionId: v.id('gameEditions'),
  },
  handler: async (ctx, args) => {
    return ctx.db.get(args.editionId)
  },
})

export const getChunksWithDocuments = internalQuery({
  args: {
    chunkIds: v.array(v.id('chunks')),
  },
  handler: async (ctx, args) => {
    const documents = new Map<Id<'documents'>, Doc<'documents'> | null>()
    const results: Array<{ chunk: Doc<'chunks'>; document?: Doc<'documents'> | null }> = []

    for (const chunkId of args.chunkIds) {
      const chunk = await ctx.db.get(chunkId)
      if (!chunk) {
        continue
      }

      let document = documents.get(chunk.documentId)
      if (document === undefined) {
        document = await ctx.db.get(chunk.documentId)
        documents.set(chunk.documentId, document ?? null)
      }

      results.push({ chunk, document })
    }

    return results
  },
})

export const recordMessage = internalMutation({
  args: {
    editionId: v.id('gameEditions'),
    message: v.object({
      question: v.string(),
      ruling: v.string(),
      answer: v.string(),
      citations: v.array(
        v.object({
          documentId: v.id('documents'),
          pageStart: v.optional(v.number()),
          pageEnd: v.optional(v.number()),
          sectionPath: v.optional(v.string()),
        }),
      ),
      latencyMs: v.number(),
      tokensIn: v.optional(v.number()),
      tokensOut: v.optional(v.number()),
      createdAt: v.number(),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert('messages', {
      editionId: args.editionId,
      question: args.message.question,
      ruling: args.message.ruling,
      answer: args.message.answer,
      citations: args.message.citations,
      latencyMs: args.message.latencyMs,
      tokensIn: args.message.tokensIn,
      tokensOut: args.message.tokensOut,
      createdAt: args.message.createdAt,
    })
  },
})

function formatSource(entry: CitationLabel): string {
  const { label, chunk, document } = entry
  const parts: string[] = [`Source ${label}`]
  if (document?.title) {
    parts.push(document.title)
  }
  if (chunk.pageStart !== undefined) {
    const pageRange =
      chunk.pageEnd && chunk.pageEnd !== chunk.pageStart
        ? `${chunk.pageStart}-${chunk.pageEnd}`
        : `${chunk.pageStart}`
    parts.push(`Page ${pageRange}`)
  }
  if (chunk.sectionPath) {
    parts.push(chunk.sectionPath)
  }
  return `${parts.join(' — ')}\n${chunk.text.trim()}`
}

function parseModelResponse(raw: string): {
  ruling: string
  answer: string
  citations: string[]
} {
  const trimmed = raw.trim()
  const fallback = {
    ruling: trimmed.split('\n')[0]?.trim() ?? 'See answer',
    answer: trimmed,
    citations: [],
  }

  try {
    const snippet = extractJsonSnippet(trimmed)
    const parsed = JSON.parse(snippet) as {
      ruling?: unknown
      answer?: unknown
      citations?: unknown
    }
    const ruling =
      typeof parsed.ruling === 'string' ? parsed.ruling.trim() : fallback.ruling
    const answer =
      typeof parsed.answer === 'string' ? parsed.answer.trim() : fallback.answer
    const citations =
      Array.isArray(parsed.citations) &&
      parsed.citations.every((item) => typeof item === 'string')
        ? (parsed.citations as string[])
        : []
    return {
      ruling,
      answer,
      citations,
    }
  } catch {
    return fallback
  }
}

function extractJsonSnippet(text: string): string {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('No JSON payload detected')
  }
  return text.slice(start, end + 1)
}
