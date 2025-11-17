import { useState, useEffect, useRef } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'

import { useReadyGamesStub } from '@/data/readyGames'
import { askGameQuestion } from '@/routes/api.ask'
import AlphaHeader from '@/components/AlphaHeader'
import { Drawer } from '@/components/Drawer'
import { AnswerCard } from '@/components/AnswerCard'

export const Route = createFileRoute('/')({ component: WebMVPShell })

type Citation = {
  id: string
  documentTitle: string
  pageStart: number
  pageEnd?: number
  snippet: string
  url?: string
}

type GameContext = {
  id: string
  name: string
  edition: string
  coverImage?: string
}

type AnswerState = {
  text: string
  citations: Citation[]
  gameContext: GameContext
}

/**
 * F005 T01 — Single-page UI polish with centered input, drawer, and answer card.
 * All backend calls are stubbed until Convex pipeline is ready.
 */
function WebMVPShell() {
  const { games, defaultGame } = useReadyGamesStub()
  
  // UI state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [inputValue, setInputValue] = useState('')
  const [isInputFocused, setIsInputFocused] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  // Answer state
  const [answer, setAnswer] = useState<AnswerState | null>(null)
  
  // Current game context (for header display)
  const [currentGame, setCurrentGame] = useState<GameContext>({
    id: defaultGame.id,
    name: defaultGame.title,
    edition: defaultGame.editionLabel,
    coverImage: defaultGame.coverImage,
  })
  
  const inputRef = useRef<HTMLInputElement>(null)
  
  // Background image state
  const [backgroundImage, setBackgroundImage] = useState<string | undefined>(
    defaultGame.coverImage
  )

  // Update background when game changes
  useEffect(() => {
    if (currentGame.coverImage) {
      setBackgroundImage(currentGame.coverImage)
    }
  }, [currentGame.coverImage])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inputValue.trim() || isLoading) return

    const question = inputValue.trim()
    
    // Clear previous answer immediately
    setAnswer(null)
    setError(null)
    setIsLoading(true)
    
    try {
      // TODO(convex): Replace with real backend call once F001 is complete
      // For now, stub the response with mock data
      const response = await askGameQuestion({
        data: {
          gameId: currentGame.id,
          text: question,
        },
      })

      // Simulate streaming delay
      await new Promise((resolve) => setTimeout(resolve, 800))

      // Mock game detection: if question mentions a different game, switch context
      const detectedGame = detectGameFromQuestion(question, games)
      const gameChanged = detectedGame && detectedGame.id !== currentGame.id

      if (gameChanged && detectedGame) {
        // Update game context when game changes
        setCurrentGame({
          id: detectedGame.id,
          name: detectedGame.title,
          edition: detectedGame.editionLabel,
          coverImage: detectedGame.coverImage,
        })
      }

      // Set answer with appropriate game context
      setAnswer({
        text: response.chunks.join(''),
        citations: response.citations.map((c) => ({
          ...c,
          url: `https://example.com/rulebook/${c.id}`, // Stub URL
        })),
        gameContext: gameChanged && detectedGame
          ? {
              id: detectedGame.id,
              name: detectedGame.title,
              edition: detectedGame.editionLabel,
              coverImage: detectedGame.coverImage,
            }
          : currentGame,
      })
      
      setInputValue('')
    } catch (err) {
      console.error('Failed to get answer:', err)
      setError('Something went wrong. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleInputFocus = () => {
    setIsInputFocused(true)
  }

  const handleInputBlur = () => {
    if (!inputValue) {
      setIsInputFocused(false)
    }
  }

  return (
    <div
      className={`viewport-height relative flex flex-col overflow-hidden bg-slate-950 text-white ${
        !isDrawerOpen ? 'no-scroll' : ''
      }`}
    >
      {/* Background with crossfade */}
      {backgroundImage && (
        <div
          className="bg-crossfade pointer-events-none absolute inset-0 opacity-20 blur-3xl"
          style={{
            backgroundImage: `url(${backgroundImage})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
      )}
      
      {/* Gradient overlay for legibility */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/80 via-slate-950/60 to-slate-950/90" />

      {/* Header */}
      <AlphaHeader
        onMenuClick={() => setIsDrawerOpen(true)}
        gameName={currentGame.name}
        gameEdition={currentGame.edition}
      />

      {/* Drawer */}
      <Drawer isOpen={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} />

      {/* Main content */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 pt-16">
        {/* Answer card (top-middle when present) */}
        {answer && !isLoading && (
          <div className="mb-auto mt-8 w-full">
            <AnswerCard
              gameName={answer.gameContext.name}
              gameEdition={answer.gameContext.edition}
              gameImage={answer.gameContext.coverImage}
              answer={answer.text}
              citations={answer.citations}
            />
          </div>
        )}

        {/* Empty state (centered when no answer) */}
        {!answer && !isLoading && !isInputFocused && (
          <div className="mb-auto mt-auto text-center">
            <h1 className="text-4xl font-bold text-white sm:text-5xl">
              Ask about {currentGame.name}
            </h1>
            <p className="mt-4 text-lg text-slate-300">
              Get instant rules answers with citations
            </p>
          </div>
        )}

        {/* Input container */}
        <div
          className={`w-full max-w-2xl transition-all duration-300 ${
            isInputFocused || answer || isLoading
              ? 'mb-6 mt-auto'
              : 'mb-auto mt-auto'
          }`}
        >
          <form onSubmit={handleSubmit} className="relative">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onFocus={handleInputFocus}
              onBlur={handleInputBlur}
              placeholder={`Ask about ${currentGame.name}...`}
              disabled={isLoading}
              className="w-full rounded-2xl border border-white/20 bg-slate-900/80 px-6 py-4 text-lg text-white placeholder:text-slate-500 backdrop-blur-sm transition focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/50 disabled:cursor-not-allowed disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!inputValue.trim() || isLoading}
              className="absolute bottom-3 right-3 rounded-xl bg-cyan-500 px-6 py-2 font-semibold text-slate-950 transition hover:bg-cyan-400 focus:bg-cyan-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
            >
              {isLoading ? 'Sending...' : 'Ask'}
            </button>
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

          {/* Error state */}
          {error && (
            <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

/**
 * Stub function to detect game from question text.
 * TODO(convex): Replace with backend LLM-based game detection.
 */
function detectGameFromQuestion(
  question: string,
  games: Array<{ id: string; title: string; editionLabel: string; coverImage: string }>
): typeof games[0] | null {
  const lowerQuestion = question.toLowerCase()
  
  for (const game of games) {
    if (lowerQuestion.includes(game.title.toLowerCase())) {
      return game
    }
  }
  
  return null
}
