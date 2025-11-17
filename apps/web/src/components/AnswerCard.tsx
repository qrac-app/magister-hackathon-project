import { ExternalLink } from 'lucide-react'

type Citation = {
  id: string
  documentTitle: string
  pageStart: number
  pageEnd?: number
  snippet: string
  url?: string
}

type AnswerCardProps = {
  gameName: string
  gameEdition: string
  gameImage?: string
  answer: string
  citations: Citation[]
}

/**
 * Top-middle answer card displaying game context, answer, and inline citation.
 * F005 T01 S4 — Citations readability and affordance
 */
export function AnswerCard({
  gameName,
  gameEdition,
  gameImage,
  answer,
  citations,
}: AnswerCardProps) {
  return (
    <div
      className="mx-auto w-full max-w-3xl rounded-2xl border border-white/20 bg-slate-900/95 p-6 shadow-2xl backdrop-blur-sm"
      style={{ zIndex: 'var(--z-answer-card)' }}
    >
      {/* Game context header */}
      <div className="mb-4 flex items-center gap-4 border-b border-white/10 pb-4">
        {gameImage && (
          <img
            src={gameImage}
            alt={`${gameName} cover`}
            className="h-16 w-16 rounded-lg object-cover shadow"
          />
        )}
        <div className="flex-1">
          <h3 className="text-lg font-semibold text-white">{gameName}</h3>
          <p className="text-sm text-slate-400">{gameEdition}</p>
        </div>
      </div>

      {/* Answer text */}
      <div className="prose prose-invert prose-sm max-w-none">
        <p className="text-slate-100 leading-relaxed whitespace-pre-wrap">
          {answer}
        </p>
      </div>

      {/* Citations */}
      {citations.length > 0 && (
        <div className="mt-6 space-y-3 rounded-xl border border-white/10 bg-slate-950/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Sources
          </p>
          {citations.map((citation) => (
            <div
              key={citation.id}
              className="group rounded-lg border border-white/5 bg-slate-900/40 p-3 transition hover:border-cyan-400/30 hover:bg-slate-800/60"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1">
                  <p className="font-medium text-slate-200">
                    {citation.documentTitle}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Page{' '}
                    {citation.pageStart}
                    {citation.pageEnd && citation.pageEnd !== citation.pageStart
                      ? `–${citation.pageEnd}`
                      : ''}
                  </p>
                  {citation.snippet && (
                    <p className="mt-2 text-sm italic text-slate-500">
                      "{citation.snippet}"
                    </p>
                  )}
                </div>
                {citation.url && (
                  <a
                    href={citation.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-shrink-0 rounded-lg p-2 text-slate-400 transition hover:bg-cyan-500/10 hover:text-cyan-300 focus:bg-cyan-500/10 focus:text-cyan-300"
                    aria-label={`View ${citation.documentTitle} page ${citation.pageStart}`}
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

