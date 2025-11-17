const DEFAULT_EMBEDDING_MODEL = '@cf/baai/bge-base-en-v1.5'
const EMBEDDING_TEXT_LIMIT = 4000

export function truncateForEmbedding(text: string): string {
  if (text.length <= EMBEDDING_TEXT_LIMIT) {
    return text
  }
  return text.slice(0, EMBEDDING_TEXT_LIMIT)
}

export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) {
    return []
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID
  const apiToken =
    process.env.CLOUDFLARE_AI_API_TOKEN ??
    process.env.CLOUDFLARE_WORKER_AI_TOKEN
  const gatewayUrl = process.env.CLOUDFLARE_AI_GATEWAY_URL
  const modelName =
    process.env.WORKERS_AI_EMBED_MODEL ?? DEFAULT_EMBEDDING_MODEL

  if (!gatewayUrl && (!accountId || !apiToken)) {
    throw new Error('Missing Workers AI credentials')
  }

  const endpoint = gatewayUrl
    ? `${gatewayUrl.replace(/\/$/, '')}/workers-ai/${modelName}`
    : `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${modelName}`

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (apiToken) {
    headers.Authorization = `Bearer ${apiToken}`
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ text: texts }),
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(
      `Workers AI embeddings failed (${response.status}): ${errorText}`,
    )
  }

  const body = (await response.json()) as any
  const data =
    body?.result?.data ??
    body?.result?.embeddings ??
    body?.result ??
    body?.data ??
    []

  if (!Array.isArray(data)) {
    throw new Error('Workers AI response did not include embedding data')
  }

  const embeddings = data.map((item: any) => {
    const raw = Array.isArray(item?.embedding)
      ? item.embedding
      : Array.isArray(item)
        ? item
        : []
    return raw.map((value: any) =>
      typeof value === 'number' ? value : Number(value) || 0,
    )
  })

  return embeddings
}

export const embeddings = {
  truncateForEmbedding,
  generateEmbeddings,
}

export type EmbeddingGenerator = typeof generateEmbeddings
