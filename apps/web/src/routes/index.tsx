import { useState, useEffect, useRef } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { useMutation } from 'convex/react'
import { api } from '../../convex/_generated/api'

import { useReadyGamesStub } from '@/data/readyGames'
import { askGameQuestion } from '@/routes/api.ask'
import AlphaHeader from '@/components/AlphaHeader'
import { Drawer } from '@/components/Drawer'
import { AnswerCard } from '@/components/AnswerCard'
import { NotFoundCard } from '@/components/NotFoundCard'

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

type NotFoundState = {
  type: 'unidentifiable' | 'not-in-db'
  gameName?: string
}

/**
 * F005 T01 — Single-page UI polish with centered input, drawer, and answer card.
 * All backend calls are stubbed until Convex pipeline is ready.
 */
function WebMVPShell() {
  const { games, defaultGame } = useReadyGamesStub()
  const addToWaitlist = useMutation(api.waitlist.addToWaitlist)
  
  // UI state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [inputValue, setInputValue] = useState('')
  const [hasSubmitted, setHasSubmitted] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  // Answer state
  const [answer, setAnswer] = useState<AnswerState | null>(null)
  const [notFound, setNotFound] = useState<NotFoundState | null>(null)
  
  // Current game context (for header display) - starts as null (neutral)
  const [currentGame, setCurrentGame] = useState<GameContext | null>(null)
  
  const inputRef = useRef<HTMLInputElement>(null)
  
  // Background image state - starts as undefined (no image)
  const [backgroundImage, setBackgroundImage] = useState<string | undefined>(undefined)

  // Update background when game changes
  useEffect(() => {
    if (currentGame?.coverImage) {
      setBackgroundImage(currentGame.coverImage)
    }
  }, [currentGame?.coverImage])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inputValue.trim() || isLoading) return

    const question = inputValue.trim()
    
    // Mark that user has submitted (moves input to bottom)
    setHasSubmitted(true)
    
    // Clear previous answer and notFound state immediately
    setAnswer(null)
    setNotFound(null)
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
      
      // Check if a game name was mentioned but not in our DB
      const mentionedGameName = detectGameNameFromQuestion(question)
      
      if (!detectedGame && mentionedGameName) {
        // Scenario 2: Game detected but not in our DB
        setNotFound({
          type: 'not-in-db',
          gameName: mentionedGameName,
        })
        setInputValue('')
        return
      }
      
      if (!detectedGame && !mentionedGameName) {
        // Scenario 1: Unidentifiable - no game name detected at all
        setNotFound({
          type: 'unidentifiable',
        })
        setInputValue('')
        return
      }
      
      // Game found in our DB - proceed normally
      const gameChanged = detectedGame && (!currentGame || detectedGame.id !== currentGame.id)

      if (detectedGame && gameChanged) {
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

  const handleEmailSubmit = async (email: string) => {
    if (!notFound?.gameName) return
    
    await addToWaitlist({
      email,
      gameName: notFound.gameName,
    })
  }

  return (
    <div
      className={`viewport-height relative flex flex-col overflow-hidden bg-slate-950 text-white ${
        !isDrawerOpen ? 'no-scroll' : ''
      }`}
    >
      {/* Background with crossfade */}
      <div
        className="pointer-events-none absolute inset-0 transition-all duration-700"
        style={{
          backgroundImage: backgroundImage ? `url(${backgroundImage})` : 'none',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          filter: backgroundImage ? 'blur(4px) brightness(0.8)' : 'none',
          opacity: backgroundImage ? 0.7 : 0,
          transform: backgroundImage ? 'scale(1.05)' : 'scale(1)',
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
        
        {/* Not found card (when game not detected or not in DB) */}
        {notFound && !isLoading && (
          <div className="mb-auto mt-8 w-full">
            <NotFoundCard
              type={notFound.type}
              gameName={notFound.gameName}
              onSubmitEmail={notFound.type === 'not-in-db' ? handleEmailSubmit : undefined}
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

/**
 * Stub function to detect if a game name is mentioned (even if not in our DB).
 * Returns the game name if detected, null otherwise.
 * TODO(convex): Replace with backend LLM-based game name extraction.
 */
function detectGameNameFromQuestion(question: string): string | null {
  // Simple heuristic: look for capitalized words that might be game names
  // This is a very basic stub - real implementation would use LLM
  const words = question.split(/\s+/)
  const capitalizedSequence: string[] = []
  
  for (const word of words) {
    // Check if word starts with capital letter
    if (word.length > 0 && word[0] === word[0].toUpperCase() && word[0] !== word[0].toLowerCase()) {
      capitalizedSequence.push(word)
    } else if (capitalizedSequence.length > 0) {
      // End of sequence
      break
    }
  }
  
  // If we found 1-3 capitalized words in sequence, assume it's a game name
  if (capitalizedSequence.length >= 1 && capitalizedSequence.length <= 3) {
    return capitalizedSequence.join(' ')
  }
  
  return null
}
