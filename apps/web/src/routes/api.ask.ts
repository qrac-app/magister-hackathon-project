import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

type MockCitation = {
  id: string
  documentTitle: string
  pageStart: number
  pageEnd?: number
  snippet: string
}

type MockAnswer = {
  chunks: string[]
  citations: MockCitation[]
}

const RESPONSES: Record<string, MockAnswer> = {
  'carcassonne-base': {
    chunks: [
      "When scoring a completed city, each tile is worth two points, and ",
      'each pennant adds two more points. ',
      'If either cathedral or builder modules are active, refer to the expanded scoring table.',
    ],
    citations: [
      {
        id: 'carc-city-1',
        documentTitle: 'Carcassonne Base Rules',
        pageStart: 6,
        pageEnd: 7,
        snippet: 'Each tile within a city is worth two points. Pennants are worth two additional points each.',
      },
    ],
  },
  'wingspan-base': {
    chunks: [
      'Birds may tuck cards only if their power explicitly states “tuck a card.” ',
      'Most tuck actions resolve immediately and do not persist across turns. ',
      'If a power triggers “once between turns,” it only affects the phase in which it is activated.',
    ],
    citations: [
      {
        id: 'wingspan-tuck-1',
        documentTitle: 'Wingspan Rulebook',
        pageStart: 11,
        snippet: 'Tucking cards removes them from your hand and places them under the bird card.',
      },
    ],
  },
}

/**
 * TODO(convex): Replace RESPONSES with a call to the Convex RAG pipeline.
 * Expected flow: Convex action resolves relevant chunks, calls OpenAI via the
 * Cloudflare AI Gateway, streams tokens back, then stores the transcript in
 * `messages`.
 */
const askInputSchema = z.object({
  text: z.string().min(1),
  gameId: z.string(),
})

export const askGameQuestion = createServerFn({ method: 'POST' })
  .inputValidator((input) => askInputSchema.parse(input))
  .handler(async ({ data }) => {
    const { text, gameId } = data
    // eslint-disable-next-line no-console
    console.info('[api/ask] mocked question received', { text, gameId })

    const answer = RESPONSES[gameId] ?? {
      chunks: [
        'Thanks for your question! ',
        'This alpha build only supports a single mocked response per game right now. ',
        'Check back soon for the real Convex-powered answers.',
      ],
      citations: [
        {
          id: 'placeholder',
          documentTitle: 'Magister Internal Notes',
          pageStart: 1,
          snippet: 'Stubbed answers will be replaced by Convex + OpenAI streaming output.',
        },
      ],
    }

    return answer
  })

export const Route = createFileRoute('/api/ask')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await request.json()
        const result = await askGameQuestion({ data: body })
        return new Response(JSON.stringify(result), {
          headers: { 'Content-Type': 'application/json' },
        })
      },
    },
  },
})

