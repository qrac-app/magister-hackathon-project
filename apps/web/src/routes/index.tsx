import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { AlertTriangle, MessageSquare } from 'lucide-react'

import { useReadyGamesStub } from '@/data/readyGames'

export const Route = createFileRoute('/')({ component: WebAlphaShell })

function WebAlphaShell() {
  const { games, defaultGame } = useReadyGamesStub()
  const [selectedGameId, setSelectedGameId] = useState(defaultGame.id)
  const selectedGame = useMemo(
    () => games.find((game) => game.id === selectedGameId) ?? defaultGame,
    [games, selectedGameId, defaultGame],
  )

  return (
    <div className="min-h-[calc(100vh-72px)] bg-slate-950 text-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-10">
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
                noted below. Switching games will reset the chat history.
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
            <div className="flex h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-slate-950/40 text-center text-slate-400">
              <p className="max-w-xs text-base text-slate-200">
                Chat UI placeholder
              </p>
              <p className="mt-2 text-sm text-slate-400">
                T02–T04 will introduce game selection, message bubbles, and
                streaming responses powered by mocked APIs.
              </p>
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
