import { v } from 'convex/values'
import { mutation } from './_generated/server'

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

    return { success: true, alreadyExists: false, id }
  },
})

