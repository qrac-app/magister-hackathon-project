// @ts-expect-error Bun test types are provided at runtime.
import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import type { GenerateTextResult, StreamTextResult, ToolSet } from "ai";
import type { OpenAIProvider } from "@ai-sdk/openai";
import {
  __resetTestOverrides,
  __setTestOverrides,
  callOpenAI,
  OpenAIRequestError,
} from "./index";

const ORIGINAL_ENV = { ...process.env };

const noopProvider = (() => ({})) as unknown as OpenAIProvider;

function makeTextResult(
  overrides: Partial<GenerateTextResult<ToolSet, unknown>> = {}
): GenerateTextResult<ToolSet, unknown> {
  const base = {
    content: [],
    text: "ok",
    reasoning: [],
    reasoningText: undefined,
    files: [],
    sources: [],
    toolCalls: [],
    staticToolCalls: [],
    dynamicToolCalls: [],
    toolResults: [],
    staticToolResults: [],
    dynamicToolResults: [],
    finishReason: "stop" as const,
    usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
    totalUsage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
    warnings: undefined,
    request: {} as unknown,
    response: { messages: [] } as unknown,
    providerMetadata: undefined,
    steps: [],
    experimental_output: undefined,
  };
  return { ...base, ...overrides } as GenerateTextResult<ToolSet, unknown>;
}

function makeStreamResult(): StreamTextResult<ToolSet, unknown> {
  const base = {
    content: Promise.resolve([]),
    text: Promise.resolve("stream-text"),
    reasoning: Promise.resolve([]),
    reasoningText: Promise.resolve(undefined),
    files: Promise.resolve([]),
    sources: Promise.resolve([]),
    toolCalls: Promise.resolve([]),
    staticToolCalls: Promise.resolve([]),
    dynamicToolCalls: Promise.resolve([]),
    staticToolResults: Promise.resolve([]),
    dynamicToolResults: Promise.resolve([]),
    toolResults: Promise.resolve([]),
    finishReason: Promise.resolve("stop"),
    usage: Promise.resolve({ inputTokens: 1, outputTokens: 1, totalTokens: 2 }),
    totalUsage: Promise.resolve({
      inputTokens: 1,
      outputTokens: 1,
      totalTokens: 2,
    }),
    warnings: Promise.resolve(undefined),
    steps: Promise.resolve([]),
    request: Promise.resolve({}),
    response: Promise.resolve({ messages: [] }),
    providerMetadata: Promise.resolve(undefined),
    textStream: {
      [Symbol.asyncIterator]: async function* () {
        yield "chunk";
      },
    },
    fullStream: {
      [Symbol.asyncIterator]: async function* () {
        yield { type: "text-delta", text: "chunk" };
      },
    },
    experimental_partialOutputStream: {
      [Symbol.asyncIterator]: async function* () {
        yield {};
      },
    },
    consumeStream: async () => {},
    toUIMessageStream: () =>
      ({
        [Symbol.asyncIterator]: async function* () {
          yield {};
        },
      }) as any,
    pipeUIMessageStreamToResponse: () => {},
    pipeTextStreamToResponse: () => {},
    toUIMessageStreamResponse: () => new Response(),
    toTextStreamResponse: () => new Response(),
  };
  return base as unknown as StreamTextResult<ToolSet, unknown>;
}

beforeEach(() => {
  process.env = { ...ORIGINAL_ENV };
  process.env.OPENAI_API_KEY = "test-key";
  process.env.OPENAI_DEFAULT_MODEL = "gpt-test";
  delete process.env.OPENAI_BASE_URL;
  delete process.env.CLOUDFLARE_AI_GATEWAY_URL;
  __resetTestOverrides();
});

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  __resetTestOverrides();
});

describe("callOpenAI", () => {
  it("returns a text response for prompt input", async () => {
    const calls: Array<any> = [];
    const fakeResult = makeTextResult({ text: "hello" });
    __setTestOverrides({
      generateText: (async (args: unknown) => {
        calls.push(args);
        return fakeResult;
      }) as any,
    });

    const result = await callOpenAI({ prompt: "Hi there" });

    expect(result.type).toBe("text");
    if (result.type !== "text") {
      throw new Error("Expected text response");
    }
    expect(result.text).toBe("hello");
    expect(calls[0]?.prompt).toBe("Hi there");
  });

  it("returns stream payload when stream flag is set", async () => {
    const calls: Array<any> = [];
    const streamResult = makeStreamResult();
    __setTestOverrides({
      streamText: (async (args: unknown) => {
        calls.push(args);
        return streamResult;
      }) as any,
    });

    const result = await callOpenAI({
      stream: true,
      messages: [{ role: "user", content: "Stream please" }],
    });

    expect(result.type).toBe("stream");
    expect(result.raw).toBe(streamResult);
    expect(calls[0]?.messages).toEqual([
      { role: "user", content: "Stream please" },
    ]);
  });

  it("requires at least one message when prompt is omitted", async () => {
    await expect(
      callOpenAI({
        messages: [],
      })
    ).rejects.toThrow("At least one message is required");
  });

  it("retries transient errors", async () => {
    let attempt = 0;
    const fakeResult = makeTextResult({ text: "after retry" });
    __setTestOverrides({
      wait: async () => {},
      generateText: (async () => {
        attempt += 1;
        if (attempt === 1) {
          throw new OpenAIRequestError("rate", { status: 429 });
        }
        return fakeResult;
      }) as any,
    });

    const result = await callOpenAI({ prompt: "hello" });

    expect(result.type).toBe("text");
    if (result.type !== "text") {
      throw new Error("Expected text response");
    }
    expect(result.text).toBe("after retry");
    expect(attempt).toBe(2);
  });

  it("prefers OPENAI_BASE_URL over Cloudflare gateway env", async () => {
    process.env.OPENAI_BASE_URL = "https://custom-openai";
    process.env.CLOUDFLARE_AI_GATEWAY_URL = "https://ignored";
    const calls: Array<any> = [];
    __setTestOverrides({
      createOpenAI: (options) => {
        calls.push(options ?? {});
        return noopProvider;
      },
      generateText: (async () => makeTextResult()) as any,
    });

    await callOpenAI({ prompt: "base url check" });

    expect(calls[0]?.baseURL).toBe("https://custom-openai");
  });

  it("falls back to default base URL when none configured", async () => {
    delete process.env.OPENAI_BASE_URL;
    const calls: Array<any> = [];
    __setTestOverrides({
      createOpenAI: (options) => {
        calls.push(options ?? {});
        return noopProvider;
      },
      generateText: (async () => makeTextResult()) as any,
    });

    await callOpenAI({ prompt: "fallback base" });

    expect(calls[0]?.baseURL).toBe("https://api.openai.com/v1");
  });
});
