import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import {
  AlertTriangle,
  MessageSquare,
  Loader2,
  Info,
  Sparkles,
  AlertCircle,
} from 'lucide-react'

import { useReadyGamesStub } from '@/data/readyGames'
import { askGameQuestion } from '@/routes/api.ask'
import { CitationPanel } from '@/components/chat/CitationPanel'

export const Route = createFileRoute('/')({ component: WebAlphaShell })

type Citation = {
  id: string
  documentTitle: string
  pageStart: number
  pageEnd?: number
  snippet: string
}

type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  text: string
  status?: 'streaming' | 'done' | 'error'
  citations?: Citation[]
  gameId: string
}

const makeId = () =>
  globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : Math.random().toString(36).slice(2)

function WebAlphaShell() {
  const { games, defaultGame } = useReadyGamesStub()
  const [selectedGameId, setSelectedGameId] = useState(defaultGame.id)
  const selectedGame = useMemo(
    () => games.find((game) => game.id === selectedGameId) ?? defaultGame,
    [games, selectedGameId, defaultGame],
  )
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [isStreaming, setIsStreaming] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const chatInputId = useId()
  const latestMessageId = messages.length
  const [errorBanner, setErrorBanner] = useState<string | null>(null)

  useEffect(() => {
    if (!latestMessageId) return
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [latestMessageId])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!input.trim() || isStreaming) return

    const text = input.trim()
    const userMessage: ChatMessage = {
      id: makeId(),
      role: 'user',
      text,
      gameId: selectedGame.id,
    }

    const assistantId = makeId()
    const assistantPlaceholder: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      text: '',
      status: 'streaming',
      citations: [],
      gameId: selectedGame.id,
    }

    setMessages((prev) => [...prev, userMessage, assistantPlaceholder])
    setInput('')
    setIsStreaming(true)

    try {
      // TODO(metrics): capture ask events + latency once telemetry hooks exist.
      const response = await askGameQuestion({
        data: {
          gameId: selectedGame.id,
          text,
        },
      })

      for (const chunk of response.chunks) {
        await new Promise((resolve) => setTimeout(resolve, 180))
        setMessages((prev) =>
          prev.map((message) =>
            message.id === assistantId
              ? {
                  ...message,
                  text: `${message.text}${chunk}`,
                }
              : message,
          ),
        )
      }

      setMessages((prev) =>
        prev.map((message) =>
          message.id === assistantId
            ? {
                ...message,
                status: 'done',
                citations: response.citations,
              }
            : message,
        ),
      )
      setErrorBanner(null)
    } catch (error) {
      console.error(error)
      setMessages((prev) =>
        prev.map((message) =>
          message.id === assistantId
            ? {
                ...message,
                status: 'error',
                text:
                  'Something went wrong while fetching this answer. Please try again in a moment.',
              }
            : message,
        ),
      )
      setErrorBanner(
        'The mocked alpha endpoint hiccuped. Please try again in a few seconds.',
      )
    } finally {
      setIsStreaming(false)
    }
  }

  return (
    <div className="min-h-[calc(100vh-72px)] bg-slate-950 text-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-10">
        {errorBanner && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 flex-shrink-0 text-rose-300" />
              <div className="flex-1">
                <p className="font-semibold text-rose-50">Alpha limitation</p>
                <p>{errorBanner}</p>
              </div>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="text-xs uppercase tracking-[0.2em] text-rose-200"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
        <section className="rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900 via-slate-900/70 to-indigo-900/40 p-8 shadow-2xl">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-4 py-1 text-xs font-semibold uppercase tracking-widest text-amber-200">
            <AlertTriangle className="h-4 w-4" />
            Early Alpha
          </p>
          <div className="space-y-4">
            <h1 className="text-4xl font-semibold leading-tight sm:text-5xl">
              Ask board-game rules questions with citations
            </h1>
            <p className="text-lg text-slate-200">
              This UI focuses exclusively on the experience. All rule answers,
              citations, and game data are currently stubbed out until the
              backend Convex pipeline (F001–F003) is ready.
            </p>
            <div className="rounded-2xl border border-white/15 bg-white/5 p-4 text-sm text-slate-200">
              <p className="font-medium text-white">
                Single-game support only
              </p>
              <p className="text-slate-300">
                For this alpha we only surface one “ready” game at a time. Once
                Convex exposes real editions we will replace the stubbed data
                noted below. Switching games keeps your previous questions, and
                we badge older entries when they were asked under another game.
              </p>
            </div>
          </div>
        </section>

        <section className="grid gap-6 md:grid-cols-[320px,1fr]">
          <div className="space-y-6">
            <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5">
              <h2 className="text-xl font-semibold">How this alpha works</h2>
              <ol className="mt-4 space-y-3 text-sm text-slate-300">
                <li>1. Choose a ready game below.</li>
                <li>2. Ask a short rules question in the chat.</li>
                <li>
                  3. Watch the answer stream in with citation chips so you can
                  verify every ruling.
                </li>
              </ol>
              <p className="mt-4 text-xs text-slate-400">
                All data is mocked locally. Look for the{' '}
                <code className="rounded bg-slate-800 px-1">TODO(convex)</code>{' '}
                markers before integrating backend calls.
              </p>
              <div className="mt-4 text-xs text-slate-400">
                <p className="font-semibold text-slate-200">Helpful prompts</p>
                <ul className="list-inside list-disc space-y-1">
                  <li>“When does the game end?”</li>
                  <li>“Explain how cathedrals change scoring.”</li>
                  <li>“What’s the tie-breaker in Wingspan?”</li>
                </ul>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 text-sm text-slate-300">
              <p className="font-semibold text-white">Ready games</p>
              <p className="text-slate-400">
                Stubbed data before Convex integrations land. These entries map
                to `gameTitles` + `gameEditions` records.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {games.map((game) => (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => setSelectedGameId(game.id)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      selectedGameId === game.id
                        ? 'border-cyan-400 bg-cyan-400/10 text-cyan-200'
                        : 'border-white/20 text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200'
                    }`}
                  >
                    {game.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 text-sm text-slate-300">
              <p className="font-semibold text-white">Safety disclaimer</p>
              <p>
                Answers may be incorrect, incomplete, or inconsistent with the
                actual rulebook. Always double-check citations before using them
                in real games.
              </p>
            </div>
          </div>

          <div className="rounded-3xl border border-cyan-400/20 bg-slate-900/70 p-6 shadow-xl">
            <div className="mb-4 flex items-center gap-3 text-cyan-200">
              <div className="rounded-2xl bg-cyan-500/20 p-2">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.3em] text-cyan-300">
                  Chat Sandbox
                </p>
                <p className="text-sm text-cyan-100">
                  Real-time citations arriving soon
                </p>
              </div>
            </div>
            <div className="mb-6 flex flex-col gap-4 rounded-2xl border border-white/10 bg-slate-900/60 p-4 sm:flex-row">
              <img
                src={selectedGame.coverImage}
                alt={`${selectedGame.title} cover`}
                className="h-28 w-full rounded-xl object-cover sm:w-32"
              />
              <div className="flex-1">
                <p className="text-xs uppercase tracking-[0.4em] text-slate-400">
                  Currently exploring
                </p>
                <h3 className="text-xl font-semibold text-white">
                  {selectedGame.title}
                </h3>
                <p className="text-sm text-slate-300">
                  {selectedGame.editionLabel} · {selectedGame.publisher}
                </p>
                <p className="mt-2 text-sm text-slate-400">
                  {selectedGame.synopsis}
                </p>
              </div>
            </div>
            <div className="flex h-[420px] flex-col rounded-2xl border border-white/10 bg-slate-950/60">
              <div className="flex-1 space-y-4 overflow-y-auto p-4 pr-2">
                {messages.length === 0 ? (
                  <EmptyState selectedGameName={selectedGame.title} />
                ) : (
                  messages.map((message) => (
                    <MessageBubble
                      key={message.id}
                      message={message}
                      selectedGameId={selectedGame.id}
                    />
                  ))
                )}
                {isStreaming && (
                  <div className="flex items-center gap-2 text-sm text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin text-cyan-300" />
                    Magister is referencing {selectedGame.title}…
                  </div>
                )}
                <div ref={scrollRef} />
              </div>
              <form
                onSubmit={handleSubmit}
                className="border-t border-white/10 p-4"
              >
                <label className="sr-only" htmlFor={chatInputId}>
                  Ask a rules question
                </label>
                <div className="relative">
                  <textarea
                    id={chatInputId}
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    placeholder={`Ask ${selectedGame.title} something…`}
                    rows={1}
                    className="w-full resize-none rounded-xl border border-white/15 bg-slate-900/80 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                  />
                  <button
                    type="submit"
                    disabled={!input.trim() || isStreaming}
                    className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-3 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                  >
                    <Sparkles className="h-4 w-4" />
                    Send
                  </button>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  TODO(convex): this will stream results from the Convex RAG
                  pipeline + Workers AI once available.
                </p>
              </form>
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Need help? Email{' '}
              <a className="underline" href="mailto:hello@magister.app">
                hello@magister.app
              </a>{' '}
              — but remember this build is UI-only for now.
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}

function EmptyState({ selectedGameName }: { selectedGameName: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-slate-900/60 p-6 text-center text-slate-400">
      <p className="text-base text-slate-200">
        Ask the rules for {selectedGameName}
      </p>
      <p className="mt-2 text-sm text-slate-400">
        Try “How many tiles score a completed city?” or “Explain the end-of-game
        trigger.”
      </p>
    </div>
  )
}

function MessageBubble({
  message,
  selectedGameId,
}: {
  message: ChatMessage
  selectedGameId: string
}) {
  const isUser = message.role === 'user'
  const alignment = isUser ? 'items-end' : 'items-start'
  const bubbleColor = isUser
    ? 'bg-cyan-500 text-slate-950'
    : 'bg-slate-900/80 text-slate-100'

  return (
    <div className={`flex flex-col ${alignment} gap-1`}>
      <div
        className={`max-w-full rounded-2xl px-4 py-3 text-sm shadow ${bubbleColor}`}
      >
        <p className="whitespace-pre-wrap">{message.text || '…'}</p>
        {message.status === 'error' && (
          <p className="mt-2 text-xs text-rose-200">
            Stuck on the stubbed API — please try again.
          </p>
        )}
        {message.citations && message.citations.length > 0 && (
          <CitationPanel citations={message.citations} />
        )}
      </div>
      {message.gameId !== selectedGameId && (
        <div className="flex items-center gap-1 text-xs text-slate-500">
          <Info className="h-3 w-3" />
          Asked while viewing {getGameLabel(message.gameId)}
        </div>
      )}
    </div>
  )
}

function getGameLabel(gameId: string) {
  switch (gameId) {
    case 'carcassonne-base':
      return 'Carcassonne'
    case 'wingspan-base':
      return 'Wingspan'
    default:
      return 'another game'
  }
}
