import { createOpenAI, type OpenAIProvider } from "@ai-sdk/openai";
import {
  generateText,
  streamText,
  type CoreMessage,
  type FinishReason,
  type GenerateTextResult,
  type LanguageModelUsage,
  type StreamTextResult,
  type ToolSet,
} from "ai";

const FALLBACK_MODEL = "gpt-5.1";
const FALLBACK_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_MAX_RETRIES = 2;
const RETRYABLE_STATUS_CODES = new Set([
  408, // Request Timeout
  409, // Conflict (often returned for rate limits)
  425,
  429, // Too Many Requests
  500,
  502,
  503,
  504,
  598,
  599,
]);
const RETRY_BASE_DELAY_MS = 200;
const RETRY_MAX_DELAY_MS = 2000;

type PromptInput = {
  prompt?: string;
  messages?: CoreMessage[];
};

export type RuntimeOverrides = {
  apiKey?: string;
  baseURL?: string;
  organization?: string;
  project?: string;
  defaultModel?: string;
  headers?: Record<string, string | undefined>;
  maxRetries?: number;
};

export type OpenAICallOptions = PromptInput & {
  system?: string;
  model?: string;
  temperature?: number;
  topP?: number;
  maxOutputTokens?: number;
  maxRetries?: number;
  stream?: boolean;
  abortSignal?: AbortSignal;
  headers?: Record<string, string | undefined>;
  runtime?: RuntimeOverrides;
};

type GenerateArgs = Parameters<typeof generateText>[0];
type BaseCallArgs = Omit<GenerateArgs, "prompt" | "messages">;
type GenericGenerateResult = GenerateTextResult<ToolSet, unknown>;
type GenericStreamResult = StreamTextResult<ToolSet, unknown>;

type CreateOpenAIFn = typeof createOpenAI;
type GenerateTextFn = typeof generateText;
type StreamTextFn = typeof streamText;
type WaitFn = (ms: number) => Promise<void>;

let createOpenAIImpl: CreateOpenAIFn = createOpenAI;
let generateTextImpl: GenerateTextFn = generateText;
let streamTextImpl: StreamTextFn = streamText;
const defaultWait: WaitFn = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
let waitImpl: WaitFn = defaultWait;

export type OpenAITextResponse = {
  type: "text";
  text: string;
  finishReason: FinishReason;
  usage: LanguageModelUsage;
  raw: GenericGenerateResult;
};

export type OpenAIStreamResponse = {
  type: "stream";
  raw: GenericStreamResult;
};

export type OpenAICallResponse = OpenAITextResponse | OpenAIStreamResponse;

export class OpenAIConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OpenAIConfigError";
  }
}

export class OpenAIRequestError extends Error {
  readonly status?: number;

  constructor(
    message: string,
    options: { status?: number; cause?: unknown } = {}
  ) {
    super(message);
    this.name = "OpenAIRequestError";
    this.status = options.status;
    if (options.cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = options.cause;
    }
  }
}

type ResolvedConfig = {
  apiKey: string;
  baseURL: string;
  organization?: string;
  project?: string;
  headers?: Record<string, string>;
  defaultModel: string;
  maxRetries: number;
};

let cachedProvider: { key: string; provider: OpenAIProvider } | null = null;

type TestOverrides = {
  createOpenAI?: CreateOpenAIFn;
  generateText?: GenerateTextFn;
  streamText?: StreamTextFn;
  wait?: WaitFn;
};

/**
 * Test-only helper to override internal implementations.
 */
export function __setTestOverrides(overrides: TestOverrides) {
  if (overrides.createOpenAI) {
    createOpenAIImpl = overrides.createOpenAI;
    cachedProvider = null;
  }
  if (overrides.generateText) {
    generateTextImpl = overrides.generateText;
  }
  if (overrides.streamText) {
    streamTextImpl = overrides.streamText;
  }
  if (overrides.wait) {
    waitImpl = overrides.wait;
  }
}

export function __resetTestOverrides() {
  createOpenAIImpl = createOpenAI;
  generateTextImpl = generateText;
  streamTextImpl = streamText;
  waitImpl = defaultWait;
  cachedProvider = null;
}

/**
 * Executes an OpenAI Responses API call with optional streaming support.
 * The helper centralizes provider configuration, retries, and error handling
 * so downstream code can focus on prompts plus RAG wiring.
 */
export async function callOpenAI(
  options: OpenAICallOptions
): Promise<OpenAICallResponse> {
  const config = resolveConfig(options.runtime);
  const provider = getProvider(config);
  const baseArgs = buildBaseArgs(config, options, provider);
  const buildArgs = createCallBuilder(options, baseArgs);
  const maxRetries = options.maxRetries ?? config.maxRetries;

  if (options.stream) {
    const raw = await withRetry(() => streamTextImpl(buildArgs()), {
      maxRetries,
    });
    return { type: "stream", raw };
  }

  const raw = await withRetry(() => generateTextImpl(buildArgs()), {
    maxRetries,
  });

  return {
    type: "text",
    text: raw.text,
    finishReason: raw.finishReason,
    usage: raw.usage,
    raw,
  };
}

function buildBaseArgs(
  config: ResolvedConfig,
  options: OpenAICallOptions,
  provider: OpenAIProvider
): BaseCallArgs {
  const modelName = coerceString(options.model) ?? config.defaultModel;
  if (!modelName) {
    throw new OpenAIConfigError(
      "No model provided. Pass options.model or set OPENAI_DEFAULT_MODEL."
    );
  }

  const headers = mergeHeaders(config.headers, options.headers);

  return {
    model: provider(modelName),
    system: coerceString(options.system),
    temperature: options.temperature,
    topP: options.topP,
    maxOutputTokens: options.maxOutputTokens,
    abortSignal: options.abortSignal,
    headers,
    maxRetries: 0,
  };
}

function createCallBuilder(
  options: OpenAICallOptions,
  baseArgs: BaseCallArgs
): () => GenerateArgs {
  if (hasPrompt(options)) {
    if (options.messages && options.messages.length > 0) {
      throw new OpenAIConfigError(
        "Provide either prompt or messages, but not both."
      );
    }
    return () => ({
      ...baseArgs,
      prompt: options.prompt,
    });
  }

  const messages = ensureMessages(options.messages);
  return () => ({
    ...baseArgs,
    messages,
  });
}

function hasPrompt(
  options: PromptInput
): options is PromptInput & { prompt: string } {
  return typeof options.prompt === "string" && options.prompt.length > 0;
}

function ensureMessages(messages?: CoreMessage[]): CoreMessage[] {
  if (!messages || messages.length === 0) {
    throw new OpenAIConfigError(
      "At least one message is required when prompt is omitted."
    );
  }
  return messages;
}

function resolveConfig(overrides?: RuntimeOverrides): ResolvedConfig {
  const apiKey = coerceString(overrides?.apiKey) ?? readEnv("OPENAI_API_KEY");
  if (!apiKey) {
    throw new OpenAIConfigError(
      "OPENAI_API_KEY is not set. Provide it via process.env or runtime overrides."
    );
  }

  const baseURL =
    coerceString(overrides?.baseURL) ??
    readEnv("OPENAI_BASE_URL") ??
    FALLBACK_BASE_URL;

  const organization =
    coerceString(overrides?.organization) ??
    readEnv("OPENAI_ORG") ??
    readEnv("OPENAI_ORGANIZATION");
  const project = coerceString(overrides?.project) ?? readEnv("OPENAI_PROJECT");
  const defaultModel =
    coerceString(overrides?.defaultModel) ??
    readEnv("OPENAI_DEFAULT_MODEL") ??
    FALLBACK_MODEL;
  const headers = mergeHeaders(overrides?.headers);
  const maxRetries =
    overrides?.maxRetries ??
    parsePositiveInteger(readEnv("OPENAI_MAX_RETRIES")) ??
    DEFAULT_MAX_RETRIES;

  return {
    apiKey,
    baseURL,
    organization,
    project,
    headers,
    defaultModel,
    maxRetries,
  };
}

function getProvider(config: ResolvedConfig): OpenAIProvider {
  const cacheKey = JSON.stringify({
    apiKey: config.apiKey,
    baseURL: config.baseURL,
    organization: config.organization ?? "",
    project: config.project ?? "",
  });

  if (!cachedProvider || cachedProvider.key !== cacheKey) {
    cachedProvider = {
      key: cacheKey,
      provider: createOpenAIImpl({
        apiKey: config.apiKey,
        baseURL: config.baseURL,
        organization: config.organization,
        project: config.project,
        headers: config.headers,
      }),
    };
  }

  return cachedProvider.provider;
}

async function withRetry<T>(
  operation: () => Promise<T> | T,
  options: { maxRetries: number }
): Promise<T> {
  let attempt = 0;
  let delay = RETRY_BASE_DELAY_MS;

  for (;;) {
    try {
      return await Promise.resolve(operation());
    } catch (error) {
      const shouldRetry =
        attempt < options.maxRetries && isRetryableError(error);

      if (!shouldRetry) {
        throw toRequestError(error);
      }

      await waitImpl(delay);
      delay = Math.min(delay * 2, RETRY_MAX_DELAY_MS);
      attempt += 1;
    }
  }
}

function isRetryableError(error: unknown): boolean {
  if (isAbortError(error)) {
    return false;
  }
  const status = getErrorStatus(error);
  if (status === undefined) {
    return true;
  }
  return RETRYABLE_STATUS_CODES.has(status);
}

function toRequestError(error: unknown): OpenAIRequestError {
  if (error instanceof OpenAIRequestError) {
    return error;
  }

  const status = getErrorStatus(error);
  const message =
    error instanceof Error && typeof error.message === "string"
      ? error.message
      : "OpenAI request failed";

  return new OpenAIRequestError(message, { status, cause: error });
}

function getErrorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") {
    return undefined;
  }

  const candidates = [
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (error as any).status,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (error as any).statusCode,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (error as any).response?.status,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (error as any).cause?.status,
  ];

  for (const candidate of candidates) {
    const value = toNumber(candidate);
    if (typeof value === "number") {
      return value;
    }
  }

  return undefined;
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim().length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const name =
    typeof (error as { name?: unknown }).name === "string"
      ? (error as { name?: string }).name
      : undefined;
  return name === "AbortError";
}

function readEnv(key: string): string | undefined {
  const globalObject = globalThis as {
    process?: { env?: Record<string, string | undefined> };
    __env?: Record<string, string | undefined>;
    ENV?: Record<string, string | undefined>;
  };

  const sources = [
    globalObject.process?.env,
    globalObject.__env,
    globalObject.ENV,
  ];

  for (const source of sources) {
    const value = source?.[key];
    if (coerceString(value)) {
      return coerceString(value);
    }
  }

  return undefined;
}

function mergeHeaders(
  ...groups: Array<Record<string, string | undefined> | undefined>
): Record<string, string> | undefined {
  const merged: Record<string, string> = {};

  for (const group of groups) {
    if (!group) {
      continue;
    }

    for (const [key, value] of Object.entries(group)) {
      const headerValue = coerceString(value);
      if (headerValue) {
        merged[key] = headerValue;
      }
    }
  }

  return Object.keys(merged).length > 0 ? merged : undefined;
}

function coerceString(value?: string | null): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parsePositiveInteger(value?: string): number | undefined {
  if (!value) {
    return undefined;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}
