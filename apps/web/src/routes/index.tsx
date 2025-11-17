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
  const [hasSubmitted, setHasSubmitted] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  // Answer state
  const [answer, setAnswer] = useState<AnswerState | null>(null)
  
  // Current game context (for header display) - starts as null (neutral)
  const [currentGame, setCurrentGame] = useState<GameContext | null>(null)
  
  const inputRef = useRef<HTMLInputElement>(null)
  
  // Background image state - starts as undefined (no image)
  const [backgroundImage, setBackgroundImage] = useState<string | undefined>(undefined)

  // Update background when game changes
  useEffect(() => {
    console.log('currentGame changed:', currentGame)
    if (currentGame?.coverImage) {
      console.log('Setting background image:', currentGame.coverImage)
      setBackgroundImage(currentGame.coverImage)
    }
  }, [currentGame?.coverImage])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inputValue.trim() || isLoading) return

    const question = inputValue.trim()
    
    // Mark that user has submitted (moves input to bottom)
    setHasSubmitted(true)
    
    // Clear previous answer immediately
    setAnswer(null)
    setError(null)
    setIsLoading(true)
    
    try {
      // TODO(convex): Replace with real backend call once F001 is complete
      // For now, stub the response with mock data
      // Use defaultGame.id as fallback when no game is detected yet
      const response = await askGameQuestion({
        data: {
          gameId: currentGame?.id || defaultGame.id,
          text: question,
        },
      })

      // Simulate streaming delay
      await new Promise((resolve) => setTimeout(resolve, 800))

      // Mock game detection: if question mentions a game, set context
      const detectedGame = detectGameFromQuestion(question, games)
      console.log('Detected game:', detectedGame)
      const gameChanged = detectedGame && (!currentGame || detectedGame.id !== currentGame.id)

      if (detectedGame && gameChanged) {
        console.log('Game changed, updating currentGame to:', detectedGame.title)
        // Update game context when game is detected or changes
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
        gameContext: detectedGame
          ? {
              id: detectedGame.id,
              name: detectedGame.title,
              edition: detectedGame.editionLabel,
              coverImage: detectedGame.coverImage,
            }
          : currentGame || {
              id: 'unknown',
              name: 'Unknown Game',
              edition: '',
            },
      })
      
      setInputValue('')
    } catch (err) {
      console.error('Failed to get answer:', err)
      setError('Something went wrong. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div
      className={`viewport-height relative flex flex-col overflow-hidden bg-slate-950 text-white ${
        !isDrawerOpen ? 'no-scroll' : ''
      }`}
    >
      {/* Background with crossfade - TESTING: Very visible */}
      <div
        className="pointer-events-none absolute inset-0 transition-all duration-700"
        style={{
          backgroundImage: backgroundImage ? `url(${backgroundImage})` : 'none',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          filter: backgroundImage ? 'blur(20px)' : 'none',
          opacity: backgroundImage ? 0.8 : 0,
          transform: backgroundImage ? 'scale(1.1)' : 'scale(1)',
        }}
      />
      
      {/* Gradient overlay for legibility - TESTING: Lighter */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/30 via-slate-950/20 to-slate-950/40" />

      {/* Header */}
      <AlphaHeader
        onMenuClick={() => setIsDrawerOpen(true)}
        gameName={currentGame?.name}
        gameEdition={currentGame?.edition}
      />

      {/* Drawer */}
      <Drawer isOpen={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} />

      {/* Main content */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 pt-16">
        {/* Answer card (top-middle when present) */}
        {answer && !isLoading && (
          <div className="mb-auto mt-8 w-full">
            <AnswerCard
              answer={answer.text}
              citations={answer.citations}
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

        {/* Input container */}
        <div
          className={`w-full max-w-2xl transition-all duration-300 ${
            hasSubmitted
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
              placeholder="Ask about any board game..."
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
