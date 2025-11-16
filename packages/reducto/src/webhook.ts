import { Webhook } from 'svix'
import type {
  NormalizedReductoWebhook,
  ReductoMetadata,
  ReductoWebhookPayload,
  SvixHeaders,
} from './types'

function ensureMetadata(metadata?: ReductoMetadata): ReductoMetadata {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return {}
  }
  return metadata
}

function extractInlineResult(result: ReductoWebhookPayload['result']) {
  if (!result || typeof result !== 'object') {
    return undefined
  }
  if ('type' in result && result.type === 'UrlResult') {
    return undefined
  }
  return result
}

function extractResultUrl(payload: ReductoWebhookPayload): string | undefined {
  if (payload.result_url && typeof payload.result_url === 'string') {
    return payload.result_url
  }
  const fromEnvelope = payload.result
  if (
    fromEnvelope &&
    typeof fromEnvelope === 'object' &&
    'type' in fromEnvelope &&
    fromEnvelope.type === 'UrlResult' &&
    typeof (fromEnvelope as { url?: unknown }).url === 'string'
  ) {
    return (fromEnvelope as { url: string }).url
  }
  return undefined
}

function normalizeTimestamp(value?: string | number): number | undefined {
  if (typeof value === 'number') {
    return value
  }
  if (typeof value === 'string') {
    const parsed = Number(value)
    if (!Number.isNaN(parsed)) {
      return parsed
    }
    const millis = Date.parse(value)
    return Number.isNaN(millis) ? undefined : millis
  }
  return undefined
}

export function normalizeWebhookPayload(
  payload: ReductoWebhookPayload,
): NormalizedReductoWebhook {
  return {
    jobId: payload.job_id,
    status: payload.status,
    metadata: ensureMetadata(payload.metadata),
    pdfUrl: payload.pdf_url,
    resultUrl: extractResultUrl(payload),
    inlineResult: extractInlineResult(payload.result),
    errorMessage:
      typeof payload.error === 'string'
        ? payload.error
        : payload.error?.message ?? payload.error?.detail,
    startedAt: normalizeTimestamp(payload.started_at),
    completedAt: normalizeTimestamp(payload.completed_at),
  }
}

export function verifySvixWebhook(
  secret: string,
  headers: Partial<SvixHeaders>,
  rawBody: string,
): ReductoWebhookPayload {
  if (!secret) {
    throw new Error('Missing Svix secret for webhook verification')
  }
  const cleanedHeaders: SvixHeaders = {
    'svix-id': headers['svix-id'] ?? '',
    'svix-timestamp': headers['svix-timestamp'] ?? '',
    'svix-signature': headers['svix-signature'] ?? '',
  }

  if (
    !cleanedHeaders['svix-id'] ||
    !cleanedHeaders['svix-timestamp'] ||
    !cleanedHeaders['svix-signature']
  ) {
    throw new Error('Missing Svix signature headers')
  }

  const webhook = new Webhook(secret)
  const payload = webhook.verify(rawBody, cleanedHeaders)
  return payload as ReductoWebhookPayload
}
