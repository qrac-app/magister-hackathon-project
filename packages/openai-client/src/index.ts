import { type ChatMessage } from 'ai'
import { streamText } from 'ai'
import { createOpenAI } from '@ai-sdk/openai'

type ChatOptions = {
  model?: string
  temperature?: number
  maxTokens?: number
}

type StreamHandlers = {
  onToken: (token: string) => void
  onComplete?: () => void
  onError?: (error: Error) => void
}

const DEFAULT_MODEL = 'gpt-4o-mini'

function getClient() {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    throw new Error('Missing OPENAI_API_KEY environment variable')
  }
  return createOpenAI({ apiKey })
}

export async function callChatModel({
  messages,
  options = {},
}: {
  messages: ChatMessage[]
  options?: ChatOptions
}) {
  const client = getClient()
  const response = await client.chat.completions.create({
    model: options.model ?? DEFAULT_MODEL,
    temperature: options.temperature,
    max_tokens: options.maxTokens,
    messages,
  })

  const content = response.choices[0]?.message?.content ?? ''

  return {
    message: content,
    usage: {
      promptTokens: response.usage?.prompt_tokens ?? undefined,
      completionTokens: response.usage?.completion_tokens ?? undefined,
    },
  }
}

export async function streamChatModel({
  messages,
  options = {},
  handlers,
}: {
  messages: ChatMessage[]
  options?: ChatOptions
  handlers: StreamHandlers
}) {
  const client = getClient()
  const result = await streamText({
    model: client.chat(options.model ?? DEFAULT_MODEL),
    temperature: options.temperature,
    maxTokens: options.maxTokens,
    messages,
  })

  try {
    for await (const delta of result.fullStream) {
      if (delta.type === 'text-delta' && delta.textDelta) {
        handlers.onToken(delta.textDelta)
      }
    }
    handlers.onComplete?.()
  } catch (error) {
    handlers.onError?.(error as Error)
    throw error
  }
}
