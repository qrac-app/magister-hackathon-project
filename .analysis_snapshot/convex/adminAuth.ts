/**
 * Admin authentication helpers for F006 Admin v0
 * Simple email+password auth with sessions stored in Convex
 */

import { mutation, query } from './_generated/server'
import { v } from 'convex/values'
import type { MutationCtx, QueryCtx } from './_generated/server'
import type { Id } from './_generated/dataModel'

// Session duration: 12 hours
const SESSION_DURATION_MS = 12 * 60 * 60 * 1000

/**
 * Hash password using Web Crypto API (available in Convex runtime)
 * Uses PBKDF2 with SHA-256
 */
async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(password)
  
  // Generate random salt
  const salt = crypto.getRandomValues(new Uint8Array(16))
  
  // Import password as key material
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    data,
    'PBKDF2',
    false,
    ['deriveBits']
  )
  
  // Derive key using PBKDF2
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  )
  
  // Combine salt and hash into single string
  const hashArray = new Uint8Array(derivedBits)
  const saltBase64 = btoa(String.fromCharCode(...salt))
  const hashBase64 = btoa(String.fromCharCode(...hashArray))
  
  return `${saltBase64}:${hashBase64}`
}

/**
 * Verify password against stored hash
 */
async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [saltBase64, expectedHashBase64] = storedHash.split(':')
  
  if (!saltBase64 || !expectedHashBase64) {
    return false
  }
  
  const encoder = new TextEncoder()
  const data = encoder.encode(password)
  
  // Decode salt from base64
  const salt = Uint8Array.from(atob(saltBase64), c => c.charCodeAt(0))
  
  // Import password as key material
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    data,
    'PBKDF2',
    false,
    ['deriveBits']
  )
  
  // Derive key using same parameters
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  )
  
  // Compare hashes
  const hashArray = new Uint8Array(derivedBits)
  const actualHashBase64 = btoa(String.fromCharCode(...hashArray))
  
  return actualHashBase64 === expectedHashBase64
}

/**
 * Generate secure random session token
 */
function generateSessionToken(): string {
  const randomBytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...randomBytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '')
}

/**
 * S1: Admin login mutation
 * Accepts email+password, returns session token on success
 */
export const adminLogin = mutation({
  args: {
    email: v.string(),
    password: v.string(),
    ipHash: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<{ token: string; adminUser: { _id: Id<'adminUsers'>; email: string; name?: string; role: 'admin' | 'ops' | 'viewer' } }> => {
    const now = Date.now()
    
    // Find user by email
    const adminUser = await ctx.db
      .query('adminUsers')
      .withIndex('by_email', q => q.eq('email', args.email.toLowerCase()))
      .first()
    
    if (!adminUser) {
      throw new Error('Invalid email or password')
    }
    
    // Check if user is disabled
    if (adminUser.disabled) {
      throw new Error('Account is disabled')
    }
    
    // Verify password
    const isValid = await verifyPassword(args.password, adminUser.passwordHash)
    if (!isValid) {
      throw new Error('Invalid email or password')
    }
    
    // Generate session token
    const token = generateSessionToken()
    const expiresAt = now + SESSION_DURATION_MS
    
    // Create session
    await ctx.db.insert('adminSessions', {
      adminUserId: adminUser._id,
      token,
      expiresAt,
      createdAt: now,
      ipHash: args.ipHash,
    })
    
    // Update last login timestamp
    await ctx.db.patch(adminUser._id, {
      lastLoginAt: now,
    })
    
    return {
      token,
      adminUser: {
        _id: adminUser._id,
        email: adminUser.email,
        name: adminUser.name,
        role: adminUser.role,
      },
    }
  },
})

/**
 * S1: Get current admin user by session token
 * Returns admin user or null if session is invalid/expired
 */
export const adminGetCurrentUser = query({
  args: {
    token: v.string(),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query('adminSessions')
      .withIndex('by_token', q => q.eq('token', args.token))
      .first()
    
    if (!session) {
      return null
    }
    
    // Check if session is expired
    if (session.expiresAt < Date.now()) {
      // Session expired - return null (cleanup can happen via cron or manual mutation)
      return null
    }
    
    // Get admin user
    const adminUser = await ctx.db.get(session.adminUserId)
    if (!adminUser || adminUser.disabled) {
      return null
    }
    
    return {
      _id: adminUser._id,
      email: adminUser.email,
      name: adminUser.name,
      role: adminUser.role,
    }
  },
})

/**
 * Admin logout mutation
 * Deletes the session token
 */
export const adminLogout = mutation({
  args: {
    token: v.string(),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query('adminSessions')
      .withIndex('by_token', q => q.eq('token', args.token))
      .first()
    
    if (session) {
      await ctx.db.delete(session._id)
    }
    
    return { success: true }
  },
})

/**
 * Helper: Get admin user from session token in mutations/queries
 * Throws error if session is invalid or user lacks required role
 */
export async function assertAdmin(
  ctx: QueryCtx | MutationCtx,
  token: string,
  requiredRole?: 'admin' | 'ops' | 'viewer'
): Promise<{
  _id: Id<'adminUsers'>
  email: string
  name?: string
  role: 'admin' | 'ops' | 'viewer'
}> {
  const session = await ctx.db
    .query('adminSessions')
    .withIndex('by_token', q => q.eq('token', token))
    .first()
  
  if (!session) {
    throw new Error('Unauthorized: Invalid session')
  }
  
  // Check if session is expired
  if (session.expiresAt < Date.now()) {
    throw new Error('Unauthorized: Session expired')
  }
  
  // Get admin user
  const adminUser = await ctx.db.get(session.adminUserId)
  if (!adminUser || adminUser.disabled) {
    throw new Error('Unauthorized: User not found or disabled')
  }
  
  // Check role if required
  if (requiredRole) {
    const roleHierarchy = { viewer: 0, ops: 1, admin: 2 }
    if (roleHierarchy[adminUser.role] < roleHierarchy[requiredRole]) {
      throw new Error(`Unauthorized: Requires ${requiredRole} role`)
    }
  }
  
  return {
    _id: adminUser._id,
    email: adminUser.email,
    name: adminUser.name,
    role: adminUser.role,
  }
}

/**
 * S2: Seed admin user mutation (env var gated)
 * Creates admin user with hashed password
 */
export const seedAdminUser = mutation({
  args: {
    secret: v.string(),
    email: v.string(),
    password: v.string(),
    name: v.optional(v.string()),
    role: v.optional(v.union(v.literal('admin'), v.literal('ops'), v.literal('viewer'))),
  },
  handler: async (ctx, args) => {
    // Gate: check secret against env var
    const expectedSecret = process.env.ADMIN_SEED_SECRET
    if (!expectedSecret || args.secret !== expectedSecret) {
      throw new Error('Unauthorized: Invalid seed secret')
    }
    
    const now = Date.now()
    const email = args.email.toLowerCase()
    
    // Check if user already exists
    const existing = await ctx.db
      .query('adminUsers')
      .withIndex('by_email', q => q.eq('email', email))
      .first()
    
    if (existing) {
      return {
        _id: existing._id,
        created: false,
        message: 'User already exists',
      }
    }
    
    // Hash password
    const passwordHash = await hashPassword(args.password)
    
    // Create admin user
    const adminUserId = await ctx.db.insert('adminUsers', {
      email,
      passwordHash,
      name: args.name,
      role: args.role || 'admin',
      disabled: false,
      createdAt: now,
    })
    
    return {
      _id: adminUserId,
      created: true,
      message: 'Admin user created successfully',
    }
  },
})

/**
 * Reset admin user password (env var gated)
 * Updates password for existing admin user
 */
export const resetAdminPassword = mutation({
  args: {
    secret: v.string(),
    email: v.string(),
    newPassword: v.string(),
  },
  handler: async (ctx, args) => {
    // Gate: check secret against env var
    const expectedSecret = process.env.ADMIN_SEED_SECRET
    if (!expectedSecret || args.secret !== expectedSecret) {
      throw new Error('Unauthorized: Invalid seed secret')
    }
    
    const email = args.email.toLowerCase()
    
    // Find existing user
    const existing = await ctx.db
      .query('adminUsers')
      .withIndex('by_email', q => q.eq('email', email))
      .first()
    
    if (!existing) {
      throw new Error('User not found')
    }
    
    // Hash new password
    const passwordHash = await hashPassword(args.newPassword)
    
    // Update password
    await ctx.db.patch(existing._id, {
      passwordHash,
    })
    
    // Invalidate all existing sessions for this user
    const sessions = await ctx.db
      .query('adminSessions')
      .filter(q => q.eq(q.field('adminUserId'), existing._id))
      .collect()
    
    for (const session of sessions) {
      await ctx.db.delete(session._id)
    }
    
    return {
      success: true,
      message: 'Password updated successfully. All sessions invalidated.',
    }
  },
})

