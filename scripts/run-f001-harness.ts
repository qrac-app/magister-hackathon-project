#!/usr/bin/env bun
/**
 * F001 harness runner
 *
 * Usage:
 *   CONVEX_URL="https://<deployment>.convex.cloud" \
 *   OPENAI_API_KEY="..." \
 *   bun run scripts/run-f001-harness.ts --questions="When are players allowed to trade?;What does the robber do?"
 */
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";

type HarnessOptions = {
  questions: string[];
  slug: string;
  skipSeed: boolean;
  skipIngest: boolean;
  skipAsk: boolean;
};

const DEFAULT_SEED_PAYLOAD = {
  title: "Catan",
  publisherNames: ["Catan Studio"],
  rulebookUrl:
    "https://www.catan.com/sites/default/files/2025-03/CN3081%20CATAN%E2%80%93The%20Game%20Rulebook%20secure%20%281%29.pdf",
  imageUrl: undefined,
  editionName: "Base game (2025 rulebook)",
  documentTitle: "Catan Rulebook (2025)",
};

const DEFAULT_QUESTIONS = [
  "When are players allowed to trade?",
  "What does the robber do?",
  "Is there a maximum hand size?",
];

const DEFAULT_SLUG = "catan";

type SeedResult = {
  titleId: string;
  editionId: string;
  documentId: string;
  created: {
    title: boolean;
    edition: boolean;
    document: boolean;
  };
};

function parseArgs(argv: string[]): HarnessOptions {
  const options: HarnessOptions = {
    questions: DEFAULT_QUESTIONS,
    slug: DEFAULT_SLUG,
    skipSeed: false,
    skipIngest: false,
    skipAsk: false,
  };

  for (const arg of argv) {
    if (arg.startsWith("--questions=")) {
      const raw = arg.slice("--questions=".length);
      const parts = raw
        .split(";")
        .map((item) => item.trim())
        .filter(Boolean);
      if (parts.length > 0) {
        options.questions = parts;
      }
    } else if (arg.startsWith("--slug=")) {
      const slug = arg.slice("--slug=".length).trim().toLowerCase();
      if (slug) {
        options.slug = slug;
      }
    } else if (arg === "--skip-seed") {
      options.skipSeed = true;
    } else if (arg === "--skip-ingest") {
      options.skipIngest = true;
    } else if (arg === "--skip-ask") {
      options.skipAsk = true;
    }
  }

  return options;
}

function resolveConvexUrl(): string {
  const url =
    process.env.CONVEX_URL ??
    process.env.NEXT_PUBLIC_CONVEX_URL ??
    process.env.VITE_CONVEX_URL;
  if (!url) {
    throw new Error(
      "CONVEX_URL (or NEXT_PUBLIC_CONVEX_URL / VITE_CONVEX_URL) must be set to run the harness."
    );
  }
  return url;
}

async function runSeed(
  client: ConvexHttpClient<typeof api>
): Promise<SeedResult> {
  console.log("📦 Seeding Game #1 (Catan)...");
  const result = await client.mutation(api.seed.seedGame, DEFAULT_SEED_PAYLOAD);
  console.log(
    `  - Title ${result.created.title ? "created" : "already existed"} (${result.titleId})`
  );
  console.log(
    `  - Edition ${result.created.edition ? "created" : "already existed"} (${result.editionId})`
  );
  console.log(
    `  - Document ${result.created.document ? "created" : "already existed"} (${result.documentId})`
  );
  return result;
}

async function fetchExistingGame(
  client: ConvexHttpClient<typeof api>,
  slug: string
): Promise<SeedResult> {
  const existing = await client.query(api.seed.getSeededGame, { slug });
  if (!existing) {
    throw new Error(
      `No existing game found for slug "${slug}". Run without --skip-seed first.`
    );
  }
  console.log(
    `📦 Using existing records (title ${existing.titleId}, edition ${existing.editionId})`
  );
  return {
    titleId: existing.titleId,
    editionId: existing.editionId,
    documentId: existing.documentId,
    created: {
      title: false,
      edition: false,
      document: false,
    },
  };
}

async function runIngest(
  client: ConvexHttpClient<typeof api>,
  documentId: string
) {
  console.log("🧪 Ingesting rulebook via Reducto + Workers AI...");
  const result = await client.action(api.ingest.ingestRulebook, {
    documentId,
  });
  console.log(
    `  - Chunks inserted: ${result.chunksInserted} (edition ${result.editionId})`
  );
  return result;
}

async function runAsk(
  client: ConvexHttpClient<typeof api>,
  editionId: string,
  questions: string[]
) {
  console.log("🤖 Asking sample questions...\n");
  for (const question of questions) {
    console.log(`Q: ${question}`);
    const start = Date.now();
    const response = await client.action(api.ask.askGameQuestion, {
      editionId,
      question,
    });
    const latency = Date.now() - start;
    console.log(`Ruling: ${response.ruling}`);
    console.log(`Answer:\n${response.answer}\n`);
    if (response.citations.length > 0) {
      console.log("Citations:");
      response.citations.forEach((citation, index) => {
        const parts = [citation.documentTitle];
        if (citation.pageStart !== undefined) {
          const pageRange =
            citation.pageEnd && citation.pageEnd !== citation.pageStart
              ? `${citation.pageStart}-${citation.pageEnd}`
              : `${citation.pageStart}`;
          parts.push(`p.${pageRange}`);
        }
        if (citation.sectionPath) {
          parts.push(citation.sectionPath);
        }
        console.log(`  [C${index + 1}] ${parts.join(" — ")}`);
      });
    } else {
      console.log("Citations: (none returned)");
    }
    console.log(`Latency: ${latency}ms\n`);
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const convexUrl = resolveConvexUrl();
  const client = new ConvexHttpClient(convexUrl);

  const seedResult = options.skipSeed
    ? await fetchExistingGame(client, options.slug)
    : await runSeed(client);

  if (options.skipIngest) {
    console.log("🧪 Skipping ingest step (--skip-ingest)");
  } else {
    await runIngest(client, seedResult.documentId);
  }

  if (options.skipAsk) {
    console.log("🤖 Skipping ask step (--skip-ask)");
  } else {
    await runAsk(client, seedResult.editionId, options.questions);
  }

  console.log("✅ Harness complete");
}

main().catch((error) => {
  console.error("Harness run failed:", error);
  process.exit(1);
});
