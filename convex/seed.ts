import type { MutationCtx } from './_generated/server'
import type { Id } from './_generated/dataModel'
import { mutation, query } from './_generated/server'
import { v } from 'convex/values'

const DEFAULT_SEED_TITLE = 'Catan'
const DEFAULT_EDITION_NAME = 'Base game (2025 rulebook)'

type NormalizedSeedArgs = {
  title: string
  slug: string
  publisherNames?: string[]
  imageUrl?: string
  editionName: string
  rulebookUrl: string
  documentTitle: string
  now: number
}

type SeedTableName = 'gameTitles' | 'gameEditions' | 'documents'

type UpsertResult<TTableName extends SeedTableName> = {
  id: Id<TTableName>
  created: boolean
}

export const seedGame = mutation({
  args: {
    title: v.string(),
    publisherNames: v.optional(v.array(v.string())),
    rulebookUrl: v.string(),
    imageUrl: v.optional(v.string()),
    editionName: v.optional(v.string()),
    documentTitle: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now()
    const normalizedArgs: NormalizedSeedArgs = {
      title: args.title.trim(),
      slug: slugify(args.title),
      publisherNames: normalizePublisherNames(args.publisherNames),
      imageUrl: args.imageUrl?.trim() || undefined,
      editionName: args.editionName?.trim() || DEFAULT_EDITION_NAME,
      rulebookUrl: args.rulebookUrl.trim(),
      documentTitle:
        args.documentTitle?.trim() || `${args.title.trim()} Rulebook`,
      now,
    }

    const titleResult = await upsertGameTitle(ctx, normalizedArgs)
    const editionResult = await upsertEdition(ctx, normalizedArgs, titleResult.id)
    const documentResult = await upsertRulebookDocument(
      ctx,
      normalizedArgs,
      editionResult.id,
    )

    return {
      titleId: titleResult.id,
      editionId: editionResult.id,
      documentId: documentResult.id,
      created: {
        title: titleResult.created,
        edition: editionResult.created,
        document: documentResult.created,
      },
    }
  },
})

async function upsertGameTitle(
  ctx: MutationCtx,
  {
    title,
    slug,
    publisherNames,
    imageUrl,
    now,
  }: NormalizedSeedArgs,
): Promise<UpsertResult<'gameTitles'>> {
  const existing = await ctx.db
    .query('gameTitles')
    .filter((q) => q.eq(q.field('slug'), slug))
    .collect()

  const current = existing[0]
  if (!current) {
    const id = await ctx.db.insert('gameTitles', {
      name: title,
      slug,
      publisherNames,
      imageUrl,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    })
    return { id, created: true }
  }

  const updates: Partial<{
    publisherNames: string[] | undefined
    imageUrl?: string
    updatedAt: number
    isActive: boolean
  }> = {}

  if (
    publisherNames &&
    !stringArraysEqual(publisherNames, current.publisherNames ?? [])
  ) {
    updates.publisherNames = publisherNames
  }

  if (imageUrl && imageUrl !== current.imageUrl) {
    updates.imageUrl = imageUrl
  }

  if (!current.isActive) {
    updates.isActive = true
  }

  if (Object.keys(updates).length > 0) {
    updates.updatedAt = now
    await ctx.db.patch(current._id, updates)
  }

  return { id: current._id, created: false }
}

export const getSeededGame = query({
  args: {
    slug: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const targetSlug = args.slug?.trim().toLowerCase() ?? ''
    const slugValue = targetSlug.length > 0 ? targetSlug : slugify(DEFAULT_SEED_TITLE)
    const titles = await ctx.db
      .query('gameTitles')
      .filter((q) => q.eq(q.field('slug'), slugValue))
      .collect()
    const title = titles[0]
    if (!title) {
      return null
    }

    const editions = await ctx.db
      .query('gameEditions')
      .filter((q) => q.eq(q.field('gameTitleId'), title._id))
      .collect()
    const edition =
      editions.find((ed) => ed.kind === 'base' && ed.isCurrent) ?? editions[0]
    if (!edition) {
      return null
    }

    const documents = await ctx.db
      .query('documents')
      .filter((q) => q.eq(q.field('gameEditionId'), edition._id))
      .filter((q) => q.eq(q.field('type'), 'rulebook'))
      .collect()
    const document = documents[0]
    if (!document) {
      return null
    }

    return {
      titleId: title._id,
      editionId: edition._id,
      documentId: document._id,
    }
  },
})

async function upsertEdition(
  ctx: MutationCtx,
  { editionName, now }: NormalizedSeedArgs,
  gameTitleId: Id<'gameTitles'>,
): Promise<UpsertResult<'gameEditions'>> {
  const existing = await ctx.db
    .query('gameEditions')
    .filter((q) => q.eq(q.field('gameTitleId'), gameTitleId))
    .filter((q) => q.eq(q.field('name'), editionName))
    .collect()

  const current = existing[0]
  if (!current) {
    const id = await ctx.db.insert('gameEditions', {
      gameTitleId,
      name: editionName,
      kind: 'base',
      isCurrent: true,
      isRulesReady: false,
      createdAt: now,
      updatedAt: now,
    })
    return { id, created: true }
  }

  const updates: Partial<{
    isCurrent: boolean
    updatedAt: number
  }> = {}

  if (!current.isCurrent) {
    updates.isCurrent = true
  }

  if (Object.keys(updates).length > 0) {
    updates.updatedAt = now
    await ctx.db.patch(current._id, updates)
  }

  return { id: current._id, created: false }
}

async function upsertRulebookDocument(
  ctx: MutationCtx,
  { rulebookUrl, documentTitle, now }: NormalizedSeedArgs,
  gameEditionId: Id<'gameEditions'>,
): Promise<UpsertResult<'documents'>> {
  const existing = await ctx.db
    .query('documents')
    .filter((q) => q.eq(q.field('gameEditionId'), gameEditionId))
    .filter((q) => q.eq(q.field('sourceUrl'), rulebookUrl))
    .collect()

  const current = existing[0]
  if (!current) {
    const id = await ctx.db.insert('documents', {
      gameEditionId,
      type: 'rulebook',
      sourceUrl: rulebookUrl,
      storageFileId: undefined,
      title: documentTitle,
      language: 'en',
      isOfficial: true,
      createdAt: now,
      updatedAt: now,
    })
    return { id, created: true }
  }

  const updates: Partial<{
    title: string
    updatedAt: number
  }> = {}

  if (documentTitle !== current.title) {
    updates.title = documentTitle
  }

  if (Object.keys(updates).length > 0) {
    updates.updatedAt = now
    await ctx.db.patch(current._id, updates)
  }

  return { id: current._id, created: false }
}

function normalizePublisherNames(
  publisherNames?: string[],
): string[] | undefined {
  if (!publisherNames) {
    return undefined
  }
  const normalized = publisherNames
    .map((name) => name.trim())
    .filter((name) => name.length > 0)
  if (normalized.length === 0) {
    return undefined
  }
  return Array.from(new Set(normalized))
}

function slugify(value: string): string {
  const base = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return base.length > 0 ? base : 'game'
}

function stringArraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) {
    return false
  }
  return a.every((value, index) => value === b[index])
}
