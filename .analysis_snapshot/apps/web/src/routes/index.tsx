import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useMutation } from "convex/react";
import { api } from "#convex/_generated/api";

import AlphaHeader from "@/components/AlphaHeader";
import { Drawer } from "@/components/Drawer";
import { AnswerCard } from "@/components/AnswerCard";
import { NotFoundCard } from "@/components/NotFoundCard";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    title: "Magister — AI board games rules assistant",
    meta: [
      {
        name: "description",
        content:
          "Ask about board game rules and get fast, reliable answers with citations and edition context.",
      },
      {
        property: "og:title",
        content: "Magister — AI board games rules assistant",
      },
      {
        property: "og:description",
        content:
          "Ask any board game rules question and see sourced answers with page-level citations.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "Magister — AI board games rules assistant",
      },
      {
        name: "twitter:description",
        content:
          "Board game rulings, instantly, with citations and edition context.",
      },
    ],
  }),
  component: WebMVPShell,
});

type AskApiCitation = {
  documentTitle: string;
  pageStart?: number;
  pageEnd?: number;
  sectionPath?: string;
  url?: string;
};

type AskApiSuccess = {
  ruling: string;
  answer: string;
  citations: AskApiCitation[];
  game: {
    id: string;
    title: string;
    editionLabel: string;
    coverImage?: string;
  };
};

type AskApiError =
  | { code: "unidentifiable" }
  | { code: "game_not_in_db"; gameName: string }
  | { code: "internal_error" }
  | { code: "invalid_request" }
  | { code: "server_misconfigured" };

type Citation = {
  id: string;
  documentTitle: string;
  pageStart?: number;
  pageEnd?: number;
  snippet?: string;
  url?: string;
};

type GameContext = {
  id: string;
  name: string;
  edition: string;
  coverImage?: string;
};

type AnswerState = {
  text: string;
  citations: Citation[];
  gameContext: GameContext;
};

type NotFoundState = {
  type: "unidentifiable" | "not-in-db";
  gameName?: string;
};

function WebMVPShell() {
  const addToWaitlist = useMutation(api.waitlist.addToWaitlist);

  // UI state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Answer state
  const [answer, setAnswer] = useState<AnswerState | null>(null);
  const [notFound, setNotFound] = useState<NotFoundState | null>(null);

  // Current game context (for header display) - starts as null (neutral)
  const [currentGame, setCurrentGame] = useState<GameContext | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  // Background image state - starts as undefined (no image)
  const [backgroundImage, setBackgroundImage] = useState<string | undefined>();

  // Update background when game changes
  useEffect(() => {
    setBackgroundImage(currentGame?.coverImage ?? undefined);
  }, [currentGame?.coverImage]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isLoading) return;

    const question = inputValue.trim();

    // Mark that user has submitted (moves input to bottom)
    setHasSubmitted(true);

    // Clear previous answer and notFound state immediately
    setAnswer(null);
    setNotFound(null);
    setError(null);
    setIsLoading(true);

    try {
      const response = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: question }),
      });

      let payload: AskApiSuccess | AskApiError | null = null;
      try {
        payload = (await response.json()) as AskApiSuccess | AskApiError;
      } catch {
        payload = null;
      }

      if (response.status === 200 && payload && isAskSuccess(payload)) {
        const { game } = payload;
        const citations: Citation[] = (payload.citations ?? []).map(
          (citation, index) => ({
            id: `citation-${index + 1}`,
            documentTitle: citation.documentTitle,
            pageStart: citation.pageStart,
            pageEnd: citation.pageEnd,
            snippet: citation.sectionPath ?? "",
            url: citation.url,
          })
        );
        // Debug: verify citation URLs coming from backend
        // eslint-disable-next-line no-console
        console.info("[web] ask response citations", citations);

        setCurrentGame({
          id: game.id,
          name: game.title,
          edition: game.editionLabel,
          coverImage: game.coverImage,
        });

        setAnswer({
          text: payload.answer,
          citations,
          gameContext: {
            id: game.id,
            name: game.title,
            edition: game.editionLabel,
            coverImage: game.coverImage,
          },
        });
        setInputValue("");
        return;
      }

      if (
        response.status === 404 &&
        payload &&
        isAskError(payload) &&
        payload.code === "game_not_in_db"
      ) {
        setNotFound({
          type: "not-in-db",
          gameName: payload.gameName,
        });
        setInputValue("");
        return;
      }

      if (
        response.status === 400 &&
        payload &&
        isAskError(payload) &&
        payload.code === "unidentifiable"
      ) {
        setNotFound({
          type: "unidentifiable",
        });
        setInputValue("");
        return;
      }
      setError("Something went wrong. Please try again.");
    } catch (err) {
      console.error("Failed to get answer:", err);
      setError("Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailSubmit = async (email: string) => {
    if (!notFound?.gameName) return;

    await addToWaitlist({
      email,
      gameName: notFound.gameName,
    });
  };

  return (
    <div
      className={`viewport-height relative flex flex-col overflow-hidden bg-slate-950 text-white ${
        !isDrawerOpen ? "no-scroll" : ""
      }`}
    >
      {/* Background with crossfade */}
      <div
        className="pointer-events-none absolute inset-0 transition-all duration-700"
        style={{
          backgroundImage: backgroundImage ? `url(${backgroundImage})` : "none",
          backgroundSize: "cover",
          backgroundPosition: "center",
          filter: backgroundImage ? "blur(4px) brightness(0.8)" : "none",
          opacity: backgroundImage ? 0.7 : 0,
          transform: backgroundImage ? "scale(1.05)" : "scale(1)",
        }}
      />

      {/* Gradient overlay for legibility */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/40 via-slate-950/30 to-slate-950/50" />

      {/* Header */}
      <AlphaHeader
        onMenuClick={() => setIsDrawerOpen(true)}
        gameName={currentGame?.name}
        gameEdition={currentGame?.edition}
      />

      {/* Drawer */}
      <Drawer isOpen={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} />

      {/* Main content */}
      <main className="relative z-10 flex flex-1 flex-col px-4 pt-16 pb-8 overflow-hidden">
        <div
          className={`flex flex-1 flex-col items-center ${
            answer || notFound || isLoading || hasSubmitted
              ? "justify-start gap-6"
              : "justify-center"
          } overflow-y-auto pr-1 pt-6 pb-6`}
        >
          {/* Answer card (top-middle when present) */}
          {answer && !isLoading && (
            <div className="w-full max-w-5xl">
              <AnswerCard answer={answer.text} citations={answer.citations} />
            </div>
          )}

          {/* Not found card (when game not detected or not in DB) */}
          {notFound && !isLoading && (
            <div className="mb-auto mt-8 w-full max-w-5xl">
              <NotFoundCard
                type={notFound.type}
                gameName={notFound.gameName}
                onSubmitEmail={
                  notFound.type === "not-in-db" ? handleEmailSubmit : undefined
                }
              />
            </div>
          )}

          {/* Empty state (centered when no answer and no submission yet) */}
          {!answer && !isLoading && !hasSubmitted && (
            <div className="mb-auto mt-auto text-center">
              <h1 className="text-4xl font-bold text-white sm:text-5xl">
                Ask about board game rules
              </h1>
              <p className="mt-4 text-lg text-slate-300">
                Get instant answers with citations
              </p>
            </div>
          )}
        </div>

        {/* Input container */}
        <div className="mt-6 w-full max-w-2xl mx-auto transition-all duration-300 px-2 sm:px-0">
          <form onSubmit={handleSubmit} className="relative">
            <Input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ask about any board game..."
              disabled={isLoading}
              className="w-full rounded-2xl border-white/20 bg-slate-900/80 px-6 py-6 pr-24 text-lg text-white placeholder:text-slate-500 backdrop-blur-sm focus:border-cyan-400 focus:ring-cyan-400/50 disabled:opacity-60"
            />
            <Button
              type="submit"
              disabled={!inputValue.trim() || isLoading}
              className="absolute right-2 top-1/2 -translate-y-1/2 h-11 rounded-xl bg-cyan-500 px-5 font-semibold text-slate-950 hover:bg-cyan-400 focus:bg-cyan-400 disabled:bg-slate-700 disabled:text-slate-400"
            >
              {isLoading ? "Sending..." : "Ask"}
            </Button>
          </form>

          {/* Loading state */}
          {isLoading && (
            <div className="mt-4 flex items-center justify-center gap-2 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
              <span>Thinking</span>
              <span className="flex gap-1">
                <span className="thinking-dot">.</span>
                <span className="thinking-dot">.</span>
                <span className="thinking-dot">.</span>
              </span>
            </div>
          )}

          {/* Loading state when no answer yet */}
          {isLoading && !answer && hasSubmitted && (
            <div className="mb-auto mt-8 text-center text-slate-400">
              <p className="text-sm">Analyzing your question...</p>
            </div>
          )}

          {/* Error state */}
          {error && (
            <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function isAskSuccess(
  payload: AskApiSuccess | AskApiError
): payload is AskApiSuccess {
  return (payload as AskApiSuccess).game !== undefined;
}

function isAskError(
  payload: AskApiSuccess | AskApiError
): payload is AskApiError {
  return (payload as AskApiError).code !== undefined;
}
