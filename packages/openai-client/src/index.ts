import { createOpenAI } from 'ai'

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export type ChatOptions = {
  model?: string
  temperature?: number
  maxTokens?: number
  stream?: boolean
}

export type ChatResponse = {
  message: string
  citations?: Array<{
    title?: string
    pageStart?: number
    pageEnd?: number
    sectionPath?: string
  }>
  usage?: {
    promptTokens?: number
    completionTokens?: number
  }
}

const DEFAULT_MODEL = 'gpt-4o-mini'

function getClient() {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    throw new Error('Missing OPENAI_API_KEY environment variable')
  }
  return createOpenAI({
    apiKey,
  })
}

export async function callChatModel({
  messages,
  options = {},
}: {
  messages: ChatMessage[]
  options?: ChatOptions
}): Promise<ChatResponse> {
  const client = getClient()
  const response = await client.chat.completions.create({
    model: options.model ?? DEFAULT_MODEL,
    messages,
    temperature: options.temperature,
    max_tokens: options.maxTokens,
  })

  const choice = response.choices[0]
  const content = choice?.message?.content
  const text =
    typeof content === 'string'
      ? content
      : Array.isArray(content)
        ? content
            .map((partial) =>
              typeof partial === 'string'
                ? partial
                : partial?.text
                  ? partial.text
                  : '',
            )
            .join('')
        : ''

  return {
    message: text,
    usage: {
      promptTokens: response.usage?.prompt_tokens ?? undefined,
      completionTokens: response.usage?.completion_tokens ?? undefined,
    },
  }
}

export async function streamChatModel({
  messages,
  options = {},
  onToken,
}: {
  messages: ChatMessage[]
  options?: ChatOptions
  onToken: (token: string) => void
}): Promise<void> {
  const client = getClient()
  const stream = await client.chat.completions.create({
    model: options.model ?? DEFAULT_MODEL,
    messages,
    temperature: options.temperature,
    max_tokens: options.maxTokens,
    stream: true,
  })

  for await (const part of stream) {
    const delta = part.choices[0]?.delta?.content
    if (!delta) continue
    if (typeof delta === 'string') {
      onToken(delta)
    } else if (Array.isArray(delta)) {
      for (const entry of delta) {
        const text = typeof entry === 'string' ? entry : entry?.text ?? ''
        if (text) {
          onToken(text)
        }
      }
    }
  }
}
