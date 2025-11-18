export type ReductoJobStatus =
  | 'queued'
  | 'processing'
  | 'succeeded'
  | 'failed'
  | 'retrying'
  | 'canceled'
  | string

export type ReductoMetadata = Record<string, unknown>

export type ReductoUrlResult = {
  type: 'UrlResult'
  url: string
  expires_at?: string | number
}

export type ReductoFullResult = {
  type?: string
  chunks?: unknown
  ocr?: unknown
  enhance?: unknown
  [key: string]: unknown
}

export type ReductoResultEnvelope =
  | ReductoUrlResult
  | ReductoFullResult
  | Record<string, unknown>
  | undefined

export type ReductoWebhookPayload = {
  job_id: string
  status: ReductoJobStatus
  metadata?: ReductoMetadata
  pdf_url?: string
  result_url?: string
  result?: ReductoResultEnvelope
  error?: string | { message?: string; detail?: string }
  started_at?: string | number
  completed_at?: string | number
}

export type NormalizedReductoWebhook = {
  jobId: string
  status: ReductoJobStatus
  metadata: ReductoMetadata
  pdfUrl?: string
  resultUrl?: string
  inlineResult?: unknown
  errorMessage?: string
  startedAt?: number
  completedAt?: number
}

export type CreateReductoClientOptions = {
  apiKey: string
  baseUrl?: string
  fetchFn?: typeof fetch
}

export type ReductoParseOverrides = {
  enhance?: Record<string, unknown>
  retrieval?: Record<string, unknown>
  formatting?: Record<string, unknown>
  spreadsheet?: Record<string, unknown>
  settings?: Record<string, unknown>
}

export type StartParseOptions = {
  inputUrl: string
  metadata: ReductoMetadata
  overrides?: ReductoParseOverrides
}

export type ReductoParseResponse = {
  job_id: string
  status?: ReductoJobStatus
  pdf_url?: string
  result_url?: string
  result?: ReductoResultEnvelope
}

export type ReductoJobDetails = {
  job_id: string
  status: ReductoJobStatus
  pdf_url?: string
  result_url?: string
  result?: ReductoResultEnvelope
  metadata?: ReductoMetadata
}

export type SvixHeaders = {
  'svix-id': string
  'svix-timestamp': string
  'svix-signature': string
}
