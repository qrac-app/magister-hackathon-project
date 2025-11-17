import '@/polyfill'

import { createFileRoute } from '@tanstack/react-router'
import { ConvexHttpClient } from 'convex/browser'

import { api } from '#convex/_generated/api'
import type { Id } from '#convex/_generated/dataModel'
import { env } from '@/env'
import {
  normalizeWebhookPayload,
  verifySvixWebhook,
  type NormalizedReductoWebhook,
} from '@magister/reducto'

const ROUTE_PATH = '/api/webhooks/reducto'

async function fetchResultPayload(url: string) {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Failed to fetch Reducto result (status ${response.status})`)
  }
  return response.json()
}

async function handle({ request }: { request: Request }) {
  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 })
  }

  const secret = env.REDUCTO_WEBHOOK_SECRET
  if (!secret) {
    console.error('Missing REDUCTO_WEBHOOK_SECRET environment variable')
    return new Response('Webhook secret not configured', { status: 500 })
  }

  const rawBody = await request.text()

  let normalizedPayload: NormalizedReductoWebhook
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

  const convexUrl = env.VITE_CONVEX_URL
  if (!convexUrl) {
    console.error('Missing VITE_CONVEX_URL environment variable')
    return new Response('Convex URL not configured', { status: 500 })
  }

  const client = new ConvexHttpClient(convexUrl)

  try {
    await client.action(api.rulebookParsing.recordReductoResult, {
      documentId:
        typeof normalizedPayload.metadata.documentId === 'string'
          ? (normalizedPayload.metadata.documentId as Id<'documents'>)
          : undefined,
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
}

export const Route = createFileRoute(ROUTE_PATH)({
  server: {
    handlers: {
      POST: handle,
    },
  },
})
