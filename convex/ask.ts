import { callOpenAI } from "@magister/openai-client";
import type { Doc, Id } from "./_generated/dataModel";
import {
  action,
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

import { generateEmbeddings, truncateForEmbedding } from "./embeddings";

const TOP_CHUNK_LIMIT = 6;
const VECTOR_SEARCH_LIMIT = 24;

type CitationLabel = {
  label: string;
  chunk: Doc<"chunks">;
  document?: Doc<"documents"> | null;
};

type CitationRecord = {
  documentId: Id<"documents">;
  pageStart?: number;
  pageEnd?: number;
  sectionPath?: string;
};

type AskResult = {
  ruling: string;
  answer: string;
  citations: Array<{
    documentTitle: string;
    pageStart?: number;
    pageEnd?: number;
    sectionPath?: string;
    url?: string;
  }>;
};

export type DetectGameResult =
  | {
      status: "ok";
      gameTitleId: Id<"gameTitles">;
      gameTitle: string;
      coverImage?: string;
    }
  | {
      status: "not_in_db";
      gameName: string;
    }
  | {
      status: "unidentifiable";
    };

type DetectionClassification = "clear_match" | "no_match" | "not_board_game";

type DetectionModelResponse = {
  classification: DetectionClassification;
  gameId: string | null;
  normalizedTitle: string | null;
};

export const detectGameForQuestion = action({
  args: {
    questionText: v.string(),
  },
  handler: async (ctx, args): Promise<DetectGameResult> => {
    const question = args.questionText.trim();
    if (!question) {
      return { status: "unidentifiable" };
    }

    const gameTitles: Doc<"gameTitles">[] = await ctx.runQuery(
      internal.ask.listTitlesForDetection,
      {}
    );
    if (gameTitles.length === 0) {
      return { status: "unidentifiable" };
    }

    const modelPrompt = [
      "You are helping identify which board game a user is asking about.",
      "You will receive the user question and a list of known games.",
      "",
      "Return exactly one JSON object with this shape:",
      "{",
      '  "classification": "clear_match" | "no_match" | "not_board_game",',
      '  "gameId": string | null,',
      '  "normalizedTitle": string | null',
      "}",
      "",
      "Rules:",
      '- "clear_match": Question is clearly about exactly one known game.',
      '  - "gameId" must be exactly one of the IDs from the list.',
      '- "no_match": Question is about a board game, but none of the known titles fit.',
      '  - "gameId" must be null.',
      '  - "normalizedTitle" is your best-guess title, even if not in the list.',
      '- "not_board_game": Question is not about a board game, or cannot be identified.',
      '  - Both "gameId" and "normalizedTitle" must be null.',
      "",
      'If uncertain, choose "not_board_game" with both fields null.',
      "",
      "Known games:",
      ...gameTitles.map(
        (game: Doc<"gameTitles">, index: number) =>
          `${index + 1}. ${game.name} (id: ${game._id})`
      ),
      "",
      `Question: "${question}"`,
    ].join("\n");

    let modelResponse: DetectionModelResponse | null = null;
    try {
      const openAIResponse = await callOpenAI({
        system:
          "You identify which board game a user is asking about, using a provided list of titles.",
        prompt: modelPrompt,
        temperature: 0,
        maxOutputTokens: 256,
      });

      if (openAIResponse.type === "text") {
        modelResponse = parseDetectionModelResponse(openAIResponse.text);
      }
    } catch (error) {
      console.error("detectGameForQuestion: OpenAI call failed", error);
    }

    if (!modelResponse) {
      return { status: "unidentifiable" };
    }

    if (modelResponse.classification === "not_board_game") {
      return { status: "unidentifiable" };
    }

    if (modelResponse.classification === "no_match") {
      if (modelResponse.normalizedTitle?.trim()) {
        return {
          status: "not_in_db",
          gameName: modelResponse.normalizedTitle.trim(),
        };
      }
      return { status: "unidentifiable" };
    }

    if (!modelResponse.gameId) {
      return { status: "unidentifiable" };
    }

    const matchedTitle = gameTitles.find(
      (title: Doc<"gameTitles">) =>
        title._id === (modelResponse.gameId as Id<"gameTitles">)
    );

    if (!matchedTitle) {
      return { status: "unidentifiable" };
    }

    if (!matchedTitle.isActive) {
      return {
        status: "not_in_db",
        gameName: matchedTitle.name,
      };
    }

    return {
      status: "ok",
      gameTitleId: matchedTitle._id,
      gameTitle: matchedTitle.name,
      coverImage: matchedTitle.imageUrl ?? undefined,
    };
  },
});

export const listTitlesForDetection = internalQuery({
  args: {},
  handler: async (ctx) => {
    return ctx.db.query("gameTitles").collect();
  },
});

export const askGameQuestion = action({
  args: {
    editionId: v.id("gameEditions"),
    question: v.string(),
  },
  handler: async (ctx, args): Promise<AskResult> => {
    const normalizedQuestion = args.question.trim();
    if (!normalizedQuestion) {
      throw new Error("Question must be provided");
    }

    const edition = await ctx.runQuery(internal.ask.getEditionForAsk, {
      editionId: args.editionId,
    });
    if (!edition) {
      throw new Error("Edition not found");
    }
    if (!edition.isRulesReady) {
      throw new Error("Edition is not ready for questions");
    }

    const startTime = Date.now();
    const [questionEmbedding] = await generateEmbeddings([
      truncateForEmbedding(normalizedQuestion),
    ]);
    if (!questionEmbedding || questionEmbedding.length === 0) {
      throw new Error("Failed to generate embedding for the question");
    }

    const vectorResults = await ctx.vectorSearch("chunks", "by_embedding", {
      vector: questionEmbedding,
      limit: VECTOR_SEARCH_LIMIT,
      filter: (q) => q.eq("gameEditionId", args.editionId),
    });

    if (vectorResults.length === 0) {
      throw new Error(
        "No ingested rulebook content available for this edition"
      );
    }

    const chunkIds = vectorResults.map((result) => result._id);
    const chunksWithDocuments = await ctx.runQuery(
      internal.ask.getChunksWithDocuments,
      {
        chunkIds,
      }
    );

    const hydratedChunks = chunksWithDocuments.slice(0, TOP_CHUNK_LIMIT);

    if (hydratedChunks.length === 0) {
      throw new Error(
        "Unable to find relevant rulebook passages for this question"
      );
    }

    const labeledChunks: CitationLabel[] = hydratedChunks.map(
      ({ chunk, document }, index) => ({
        label: `C${index + 1}`,
        chunk,
        document,
      })
    );

    const contextBlock = labeledChunks
      .map((entry) => formatSource(entry))
      .join("\n\n");

    const prompt = [
      "You are an expert board-game rules arbiter.",
      "Use ONLY the provided sources to answer the user question.",
      'Return a JSON object with keys "ruling", "answer", and "citations" (array of source labels like ["C1","C2"]).',
      "The ruling must be a single concise sentence. The answer can be a short paragraph (Markdown allowed).",
      "Reference sources inline using [C#] that correspond to the provided labels.",
      "",
      "Sources:",
      contextBlock,
      "",
      `Question: ${normalizedQuestion}`,
    ].join("\n");

    const openAIResponse = await callOpenAI({
      system:
        "You answer questions about board-game rules with precise rulings and cite the provided sources.",
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
    });

    if (openAIResponse.type !== "text") {
      throw new Error("Unexpected streaming response from OpenAI");
    }

    const parsed = parseModelResponse(openAIResponse.text);
    const citedLabels =
      parsed.citations.length > 0
        ? new Set(parsed.citations)
        : new Set(labeledChunks.map((entry) => entry.label));

    const citations = labeledChunks.filter((entry) =>
      citedLabels.has(entry.label)
    );

    const storedCitations: CitationRecord[] = citations.map((entry) => ({
      documentId: entry.chunk.documentId,
      pageStart: entry.chunk.pageStart,
      pageEnd: entry.chunk.pageEnd,
      sectionPath: entry.chunk.sectionPath,
    }));

    const readableCitations = citations.map((entry) => ({
      documentTitle: entry.document?.title ?? "Rulebook",
      pageStart: entry.chunk.pageStart,
      pageEnd: entry.chunk.pageEnd,
      sectionPath: entry.chunk.sectionPath,
      url: buildDocumentUrl(entry.document?.sourceUrl, entry.chunk.pageStart),
    }));

    const latency = Date.now() - startTime;
    await ctx.runMutation(internal.ask.recordMessage, {
      editionId: args.editionId,
      message: {
        question: normalizedQuestion,
        ruling: parsed.ruling,
        answer: parsed.answer,
        citations: storedCitations,
        latencyMs: latency,
        tokensIn: openAIResponse.usage?.inputTokens ?? undefined,
        tokensOut: openAIResponse.usage?.outputTokens ?? undefined,
        createdAt: Date.now(),
      },
    });

    return {
      ruling: parsed.ruling,
      answer: parsed.answer,
      citations: readableCitations,
    };
  },
});

export const getEditionForAsk = internalQuery({
  args: {
    editionId: v.id("gameEditions"),
  },
  handler: async (ctx, args) => {
    return ctx.db.get(args.editionId);
  },
});

export const getChunksWithDocuments = internalQuery({
  args: {
    chunkIds: v.array(v.id("chunks")),
  },
  handler: async (ctx, args) => {
    const documents = new Map<Id<"documents">, Doc<"documents"> | null>();
    const results: Array<{
      chunk: Doc<"chunks">;
      document?: Doc<"documents"> | null;
    }> = [];

    for (const chunkId of args.chunkIds) {
      const chunk = await ctx.db.get(chunkId);
      if (!chunk) {
        continue;
      }

      let document = documents.get(chunk.documentId);
      if (document === undefined) {
        document = await ctx.db.get(chunk.documentId);
        documents.set(chunk.documentId, document ?? null);
      }

      results.push({ chunk, document });
    }

    return results;
  },
});

export const getReadyEditionForTitle = query({
  args: {
    gameTitleId: v.id("gameTitles"),
  },
  handler: async (ctx, args) => {
    const editions = await ctx.db
      .query("gameEditions")
      .filter((q) => q.eq(q.field("gameTitleId"), args.gameTitleId))
      .collect();

    const ready = editions.filter((edition) => edition.isRulesReady);
    const current = ready.find((edition) => edition.isCurrent);
    const selected = current ?? ready[0];

    if (!selected) {
      return null;
    }

    return {
      editionId: selected._id,
      editionLabel: selected.name,
    };
  },
});

export const recordMessage = internalMutation({
  args: {
    editionId: v.id("gameEditions"),
    message: v.object({
      question: v.string(),
      ruling: v.string(),
      answer: v.string(),
      citations: v.array(
        v.object({
          documentId: v.id("documents"),
          pageStart: v.optional(v.number()),
          pageEnd: v.optional(v.number()),
          sectionPath: v.optional(v.string()),
        })
      ),
      latencyMs: v.number(),
      tokensIn: v.optional(v.number()),
      tokensOut: v.optional(v.number()),
      createdAt: v.number(),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("messages", {
      editionId: args.editionId,
      question: args.message.question,
      ruling: args.message.ruling,
      answer: args.message.answer,
      citations: args.message.citations,
      latencyMs: args.message.latencyMs,
      tokensIn: args.message.tokensIn,
      tokensOut: args.message.tokensOut,
      createdAt: args.message.createdAt,
    });
  },
});

function formatSource(entry: CitationLabel): string {
  const { label, chunk, document } = entry;
  const parts: string[] = [`Source ${label}`];
  if (document?.title) {
    parts.push(document.title);
  }
  if (chunk.pageStart !== undefined) {
    const pageRange =
      chunk.pageEnd && chunk.pageEnd !== chunk.pageStart
        ? `${chunk.pageStart}-${chunk.pageEnd}`
        : `${chunk.pageStart}`;
    parts.push(`Page ${pageRange}`);
  }
  if (chunk.sectionPath) {
    parts.push(chunk.sectionPath);
  }
  return `${parts.join(" — ")}\n${chunk.text.trim()}`;
}

function parseModelResponse(raw: string): {
  ruling: string;
  answer: string;
  citations: string[];
} {
  const trimmed = raw.trim();
  const fallback = {
    ruling: trimmed.split("\n")[0]?.trim() ?? "See answer",
    answer: trimmed,
    citations: [],
  };

  try {
    const snippet = extractJsonSnippet(trimmed);
    const parsed = JSON.parse(snippet) as {
      ruling?: unknown;
      answer?: unknown;
      citations?: unknown;
    };
    const ruling =
      typeof parsed.ruling === "string"
        ? parsed.ruling.trim()
        : fallback.ruling;
    const answer =
      typeof parsed.answer === "string"
        ? parsed.answer.trim()
        : fallback.answer;
    const citations =
      Array.isArray(parsed.citations) &&
      parsed.citations.every((item) => typeof item === "string")
        ? (parsed.citations as string[])
        : [];
    return {
      ruling,
      answer,
      citations,
    };
  } catch {
    return fallback;
  }
}

function extractJsonSnippet(text: string): string {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("No JSON payload detected");
  }
  return text.slice(start, end + 1);
}

function parseDetectionModelResponse(raw: string): DetectionModelResponse {
  const trimmed = raw.trim();
  const fallback: DetectionModelResponse = {
    classification: "no_match",
    gameId: null,
    normalizedTitle: null,
  };

  try {
    const snippet = extractJsonSnippet(trimmed);
    const parsed = JSON.parse(snippet) as Partial<DetectionModelResponse>;

    const classification: DetectionClassification =
      parsed.classification === "clear_match" ||
      parsed.classification === "no_match" ||
      parsed.classification === "not_board_game"
        ? parsed.classification
        : "no_match";

    return {
      classification,
      gameId:
        parsed.gameId === null || typeof parsed.gameId === "string"
          ? parsed.gameId
          : null,
      normalizedTitle:
        parsed.normalizedTitle === null ||
        typeof parsed.normalizedTitle === "string"
          ? parsed.normalizedTitle
          : null,
    };
  } catch {
    return fallback;
  }
}

function buildDocumentUrl(
  sourceUrl?: string,
  pageStart?: number
): string | undefined {
  if (!sourceUrl) {
    return undefined;
  }

  if (pageStart && pageStart > 0) {
    return `${sourceUrl}#page=${pageStart}`;
  }

  return sourceUrl;
}
