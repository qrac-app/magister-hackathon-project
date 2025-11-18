#!/usr/bin/env bun
import { callOpenAI } from "../src/index";

type CliOptions = {
  stream: boolean;
  model?: string;
  system?: string;
  question: string;
};

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    stream: false,
    question: "",
  };

  const freeArgs: string[] = [];
  for (const arg of argv) {
    if (arg === "--stream") {
      options.stream = true;
      continue;
    }
    if (arg.startsWith("--model=")) {
      options.model = arg.slice("--model=".length);
      continue;
    }
    if (arg.startsWith("--system=")) {
      options.system = arg.slice("--system=".length);
      continue;
    }
    freeArgs.push(arg);
  }

  options.question =
    freeArgs.join(" ").trim() ||
    "When are players allowed to trade in Catan?";

  return options;
}

async function main() {
  if (!process.env.OPENAI_API_KEY) {
    console.error("OPENAI_API_KEY must be set before running this script.");
    process.exit(1);
  }

  const options = parseArgs(process.argv.slice(2));

  const response = await callOpenAI({
    model: options.model,
    system:
      options.system ??
      "You are a concise game-rules assistant. Cite the rulebook when possible.",
    stream: options.stream,
    messages: [
      {
        role: "user",
        content: options.question,
      },
    ],
  });

  if (response.type === "text") {
    console.log("=== OpenAI response ===");
    console.log(response.text);
    console.log("--- Usage ---");
    console.log(response.usage);
    return;
  }

  console.log("Streaming response (aggregated at the end)...");
  const finalText = await response.raw.text;
  console.log("=== OpenAI response ===");
  console.log(finalText);
  const usage = await response.raw.totalUsage;
  console.log("--- Usage ---");
  console.log(usage);
}

main().catch((error) => {
  console.error("OpenAI manual call failed:", error);
  process.exit(1);
});
