import { v } from 'convex/values'
import { mutation } from './_generated/server'
import { api } from './_generated/api'

/**
 * Add a user to the waitlist for a game not yet in our system.
 * F005 - Handle unknown games with email notification.
 */
export const addToWaitlist = mutation({
  args: {
    email: v.string(),
    gameName: v.string(),
  },
  handler: async (ctx, args) => {
    const { email, gameName } = args

    // Basic email validation
    if (!email || !email.includes('@')) {
      throw new Error('Invalid email address')
    }

    // Check if this email + game combo already exists
    const existing = await ctx.db
      .query('submissionRequests')
      .withIndex('by_email', (q) => q.eq('email', email))
      .filter((q) => q.eq(q.field('gameName'), gameName))
      .first()

    if (existing) {
      // Already on waitlist for this game
      return { success: true, alreadyExists: true, id: existing._id }
    }

    // Create new waitlist entry
    const id = await ctx.db.insert('submissionRequests', {
      email,
      gameName,
      status: 'queued',
      createdAt: Date.now(),
    })

    // Attempt to kick off Firecrawl discovery for this game name
    const slug = slugify(gameName)
    const existingTitle = await ctx.db
      .query('gameTitles')
      .filter((q) => q.eq(q.field('slug'), slug))
      .collect()
      .then((results) => results[0])

    if (existingTitle) {
      const editions = await ctx.db
        .query('gameEditions')
        .filter((q) => q.eq(q.field('gameTitleId'), existingTitle._id))
        .collect()

      const activeEdition = editions.find((edition) => {
        if (edition.kind !== 'base') return false
        if (edition.isRulesReady) return true
        const state = edition.pipeline?.state
        return (
          state === 'discovering' ||
          state === 'waiting_admin' ||
          state === 'ingesting' ||
          state === 'ready'
        )
      })

      // If a base edition is already in-flight or ready, skip enqueuing another Firecrawl run
      if (activeEdition) {
        return { success: true, alreadyExists: false, id, skippedPrepare: true }
      }
    }

    // Otherwise, enqueue prepareGameFromName; the action itself will early-return if already in progress
    await ctx.scheduler.runAfter(0, api.prepareGame.prepareGameFromName, {
      name: gameName,
    })

    return { success: true, alreadyExists: false, id }
  },
})

function slugify(value: string): string {
  const base = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return base.length > 0 ? base : 'game'
}
