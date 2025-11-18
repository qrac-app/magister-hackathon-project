import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export default defineSchema({
  gameTitles: defineTable({
    name: v.string(),
    slug: v.string(),
    publisherNames: v.optional(v.array(v.string())),
    imageUrl: v.optional(v.string()),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }),
  gameEditions: defineTable({
    gameTitleId: v.id('gameTitles'),
    name: v.string(),
    kind: v.union(
      v.literal('base'),
      v.literal('expansion'),
      v.literal('standalone-expansion'),
    ),
    yearPublished: v.optional(v.number()),
    isCurrent: v.boolean(),
    isRulesReady: v.boolean(),
    requiresEditionId: v.optional(v.id('gameEditions')),
    // Pipeline tracking for admin monitoring
    pipeline: v.optional(
      v.object({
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
    ),
    // Popularity scoring for queue prioritization
    submissionCount: v.optional(v.number()),
    recentQueryCount: v.optional(v.number()), // last 7 days
    popularityScore: v.optional(v.number()),
    // Source candidates pending admin approval
    sourceCandidates: v.optional(
      v.array(
        v.object({
          type: v.union(
            v.literal('rulebook'),
            v.literal('faq'),
            v.literal('errata'),
            v.literal('bgg_forum'),
          ),
          url: v.string(),
          title: v.optional(v.string()),
          confidence: v.optional(v.number()),
        }),
      ),
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  }),
  documents: defineTable({
    gameEditionId: v.id('gameEditions'),
    type: v.union(
      v.literal('rulebook'),
      v.literal('faq'),
      v.literal('errata'),
      v.literal('forum'),
    ),
    sourceUrl: v.string(),
    storageFileId: v.optional(v.id('_storage')),
    title: v.optional(v.string()),
    pages: v.optional(v.number()),
    language: v.string(),
    isOfficial: v.boolean(),
    reductoJobId: v.optional(v.string()),
    reductoStatus: v.optional(v.string()),
    reductoPdfUrl: v.optional(v.string()),
    reductoResultUrl: v.optional(v.string()),
    reductoResultStorageId: v.optional(v.id('_storage')),
    reductoLastError: v.optional(v.string()),
    reductoStartedAt: v.optional(v.number()),
    reductoCompletedAt: v.optional(v.number()),
    reductoUpdatedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }),
  chunks: defineTable({
    gameEditionId: v.id('gameEditions'),
    documentId: v.id('documents'),
    sourceType: v.union(
      v.literal('rules'),
      v.literal('faq'),
      v.literal('errata'),
      v.literal('forum'),
    ),
    isOfficial: v.boolean(),
    text: v.string(),
    pageStart: v.optional(v.number()),
    pageEnd: v.optional(v.number()),
    sectionPath: v.optional(v.string()),
    embedding: v.array(v.number()),
    createdAt: v.number(),
  }).vectorIndex('by_embedding', {
    vectorField: 'embedding',
    dimensions: 768,
    filterFields: ['gameEditionId'],
  }),
  messages: defineTable({
    editionId: v.id('gameEditions'),
    question: v.string(),
    ruling: v.optional(v.string()),
    answer: v.optional(v.string()),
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
  todos: defineTable({
    text: v.string(),
    completed: v.boolean(),
  }),
  // Admin auth tables
  adminUsers: defineTable({
    email: v.string(),
    passwordHash: v.string(),
    name: v.optional(v.string()),
    role: v.union(v.literal('admin'), v.literal('ops'), v.literal('viewer')),
    disabled: v.boolean(),
    createdAt: v.number(),
    lastLoginAt: v.optional(v.number()),
  }).index('by_email', ['email']),
  adminSessions: defineTable({
    adminUserId: v.id('adminUsers'),
    token: v.string(),
    expiresAt: v.number(),
    createdAt: v.number(),
    ipHash: v.optional(v.string()),
  }).index('by_token', ['token']),
  // Ingest job tracking for admin timeline view
  ingestJobs: defineTable({
    gameEditionId: v.id('gameEditions'),
    step: v.union(
      v.literal('resolveGame'),
      v.literal('discoverSources'),
      v.literal('fetchDocs'),
      v.literal('parse'),
      v.literal('embed'),
      v.literal('validate'),
      v.literal('publish'),
    ),
    status: v.union(
      v.literal('queued'),
      v.literal('running'),
      v.literal('done'),
      v.literal('error'),
    ),
    startedAt: v.optional(v.number()),
    finishedAt: v.optional(v.number()),
    attempt: v.number(),
    errorMessage: v.optional(v.string()),
    metadata: v.optional(v.any()), // flexible field for step-specific data
    createdAt: v.number(),
  })
    .index('by_edition', ['gameEditionId'])
    .index('by_status', ['status']),
  // Waitlist for games not yet in our system
  submissionRequests: defineTable({
    email: v.string(),
    gameName: v.string(), // user-provided or detected game name
    status: v.union(
      v.literal('queued'),
      v.literal('processing'),
      v.literal('ready'),
      v.literal('notified'),
    ),
    gameEditionId: v.optional(v.id('gameEditions')), // linked once game is added
    notifiedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index('by_email', ['email'])
    .index('by_game_name', ['gameName'])
    .index('by_status', ['status']),
})
