import { useId, useState } from 'react'
import { AlertCircle, Clock, Mail } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

type NotFoundCardProps = {
  type: 'unidentifiable' | 'not-in-db'
  gameName?: string
  onSubmitEmail?: (email: string) => Promise<void>
}

/**
 * Card shown when game is not found - either unidentifiable or not in our DB.
 * Reuses AnswerCard styling for consistency.
 * F005 - Handle unknown games with email notification.
 */
export function NotFoundCard({ type, gameName, onSubmitEmail }: NotFoundCardProps) {
  const emailInputId = useId()
  const [email, setEmail] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !onSubmitEmail) return

    setIsSubmitting(true)
    setError(null)

    try {
      await onSubmitEmail(email.trim())
      setSubmitted(true)
    } catch (err) {
      setError('Something went wrong. Please try again.')
      console.error('Failed to submit email:', err)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="mx-auto w-full max-w-3xl rounded-2xl border border-white/20 bg-slate-900/95 p-6 shadow-2xl backdrop-blur-sm"
      style={{ zIndex: 'var(--z-answer-card)' }}
    >
      {type === 'unidentifiable' ? (
        <>
          {/* Unidentifiable game */}
          <div className="flex items-start gap-4">
            <div className="rounded-full bg-amber-500/20 p-3">
              <AlertCircle className="h-6 w-6 text-amber-400" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-white">
                Couldn't identify the game
              </h3>
              <p className="mt-2 text-slate-300 leading-relaxed">
                We couldn't determine which board game you're asking about. Try
                mentioning the game name explicitly in your question, like "How do I
                score in Carcassonne?" or "What's the setup for Wingspan?"
              </p>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Game detected but not in DB */}
          <div className="flex items-start gap-4">
            <div className="rounded-full bg-cyan-500/20 p-3">
              <Clock className="h-6 w-6 text-cyan-400" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-white">
                {gameName ? `${gameName} is coming soon` : 'Game not available yet'}
              </h3>
              <p className="mt-2 text-slate-300 leading-relaxed">
                We've detected your game, but we don't have the rules for it yet.
                However, we've started processing the rulebook and it should be ready
                within an hour.
              </p>

              {!submitted ? (
                <form onSubmit={handleSubmit} className="mt-4">
                  <label
                    className="block text-sm font-medium text-slate-200 mb-2"
                    htmlFor={emailInputId}
                  >
                    Get notified when {gameName || 'this game'} is ready
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 z-10" />
                      <Input
                        id={emailInputId}
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="your@email.com"
                        required
                        disabled={isSubmitting}
                        className="w-full rounded-lg border-white/20 bg-slate-800/60 py-2 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:ring-cyan-400/50 disabled:opacity-50"
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={!email.trim() || isSubmitting}
                      className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400 focus:bg-cyan-400 disabled:bg-slate-700 disabled:text-slate-400"
                    >
                      {isSubmitting ? 'Saving...' : 'Notify me'}
                    </Button>
                  </div>
                  {error && (
                    <p className="mt-2 text-sm text-rose-400">{error}</p>
                  )}
                </form>
              ) : (
                <div className="mt-4 rounded-lg border border-cyan-400/30 bg-cyan-500/10 p-3 text-sm text-cyan-200">
                  ✓ Thanks! We'll email you at <strong>{email}</strong> when{' '}
                  {gameName || 'this game'} is ready.
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
