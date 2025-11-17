import { ExternalLink } from 'lucide-react'

type Citation = {
  id: string
  documentTitle: string
  pageStart?: number
  pageEnd?: number
  snippet?: string
  url?: string
}

type AnswerCardProps = {
  answer: string
  citations: Citation[]
}

/**
 * Top-middle answer card displaying answer text and inline citations.
 * F005 T01 S4 — Citations readability and affordance
 */
export function AnswerCard({
  answer,
  citations,
}: AnswerCardProps) {
  return (
    <div
      className="mx-auto w-full max-w-3xl rounded-2xl border border-white/20 bg-slate-900/95 p-6 shadow-2xl backdrop-blur-sm"
      style={{ zIndex: 'var(--z-answer-card)' }}
    >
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
                    {citation.url ? (
                      <a
                        href={citation.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-cyan-200 underline-offset-4 hover:underline"
                      >
                        {citation.documentTitle}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : (
                      citation.documentTitle
                    )}
                  </p>
                  {citation.pageStart !== undefined && (
                    <p className="mt-1 text-xs text-slate-400">
                      Page{' '}
                      {citation.pageStart}
                      {citation.pageEnd &&
                      citation.pageEnd !== citation.pageStart
                        ? `–${citation.pageEnd}`
                        : ''}
                    </p>
                  )}
                  {citation.snippet && (
                    <p className="mt-2 text-sm italic text-slate-500">
                      "{citation.snippet}"
                    </p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
