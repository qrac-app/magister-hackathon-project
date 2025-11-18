type Citation = {
  id: string
  documentTitle: string
  pageStart: number
  pageEnd?: number
  snippet: string
}

export function CitationPanel({ citations }: { citations: Citation[] }) {
  if (!citations?.length) return null

  return (
    <div className="mt-3 space-y-2 rounded-2xl border border-white/10 bg-slate-950/50 px-4 py-3 text-xs text-slate-300">
      <p className="text-slate-200">Sources</p>
      {citations.map((citation) => (
        <div key={citation.id}>
          <p className="font-medium text-slate-100">{citation.documentTitle}</p>
          <p className="text-slate-400">
            pp. {citation.pageStart}
            {citation.pageEnd ? `–${citation.pageEnd}` : ''}
          </p>
          <p className="text-slate-500">“{citation.snippet}”</p>
        </div>
      ))}
    </div>
  )
}

