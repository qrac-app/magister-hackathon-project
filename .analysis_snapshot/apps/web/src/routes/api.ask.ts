import { createFileRoute } from '@tanstack/react-router'
import { ConvexHttpClient } from 'convex/browser'
import { z } from 'zod'

import { api } from '#convex/_generated/api'
import { env } from '@/env'

const askInputSchema = z.object({
  text: z.string().min(1),
})

export const Route = createFileRoute('/api/ask')({
  server: {
    handlers: {
      POST: async ({ request }) => handleAsk(request),
    },
  },
})

async function handleAsk(request: Request) {
  const convexUrl = env.VITE_CONVEX_URL
  if (!convexUrl) {
    console.error('[api/ask] Missing VITE_CONVEX_URL')
    return jsonResponse({ code: 'server_misconfigured' }, 500)
  }

  let parsedInput: z.infer<typeof askInputSchema>
  try {
    const raw = await request.json()
    parsedInput = askInputSchema.parse(raw)
  } catch (error) {
    console.error('[api/ask] Invalid request body', error)
    return jsonResponse({ code: 'invalid_request' }, 400)
  }

  const questionText = parsedInput.text.trim()
  if (!questionText) {
    return jsonResponse({ code: 'unidentifiable' }, 400)
  }

  const client = new ConvexHttpClient(convexUrl)

  try {
    const detection = await client.action(api.ask.detectGameForQuestion, {
      questionText,
    })

    if (detection.status === 'unidentifiable') {
      return jsonResponse({ code: 'unidentifiable' }, 400)
    }

    if (detection.status === 'not_in_db') {
      return jsonResponse(
        { code: 'game_not_in_db', gameName: detection.gameName },
        404,
      )
    }

    const edition = await client.query(api.ask.getReadyEditionForTitle, {
      gameTitleId: detection.gameTitleId,
    })

    if (!edition) {
      return jsonResponse(
        { code: 'game_not_in_db', gameName: detection.gameTitle },
        404,
      )
    }

    const askResult = await client.action(api.ask.askGameQuestion, {
      editionId: edition.editionId,
      question: questionText,
    })

    return jsonResponse({
      ruling: askResult.ruling,
      answer: askResult.answer,
      citations: askResult.citations,
      game: {
        id: detection.gameTitleId,
        title: detection.gameTitle,
        editionLabel: edition.editionLabel,
        coverImage: detection.coverImage,
      },
    })
  } catch (error) {
    console.error('[api/ask] Failed to resolve question', error)
    return jsonResponse({ code: 'internal_error' }, 500)
  }
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}
