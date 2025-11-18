/**
 * F006-T03-S8: Game detail/progress view route
 * Shows pipeline state, job timeline, docs, and errors for a specific game
 */

import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { convexQuery } from '@convex-dev/react-query'
import { useMutation } from 'convex/react'
import { api } from '#convex/_generated/api'
import type { Id } from '#convex/_generated/dataModel'
import { getSessionToken } from '@/lib/auth'
import { useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  XCircle,
  Play,
} from 'lucide-react'

export const Route = createFileRoute('/_protected/games/$gameId')({
  component: GameDetailPage,
})

function GameDetailPage() {
  const { gameId } = Route.useParams()
  const token = getSessionToken() || ''
  const editionId = gameId as Id<'gameEditions'>
  
  // State for candidate selection
  const [selectedRulebookUrl, setSelectedRulebookUrl] = useState<string | null>(null)
  const [selectedForumUrls, setSelectedForumUrls] = useState<string[]>([])
  const [customRulebookUrl, setCustomRulebookUrl] = useState('')

  const { data, isLoading, error, refetch } = useQuery(
    convexQuery(api.adminGameDetails.adminGetGameDetails, {
      token,
      editionId,
    })
  )

  const approveEditionSources = useMutation(api.adminCandidates.adminApproveEditionSources)
  const [isApproving, setIsApproving] = useState(false)
  const [approveError, setApproveError] = useState<string | null>(null)

  const handleForumToggle = (url: string) => {
    setSelectedForumUrls((current) => {
      if (current.includes(url)) {
        return current.filter((u) => u !== url)
      } else if (current.length < 2) {
        return [...current, url]
      }
      return current
    })
  }

  const handleApprove = async () => {
    const rulebookUrl = selectedRulebookUrl?.trim()
    if (!rulebookUrl) {
      setApproveError('Select a candidate or enter a rulebook URL.')
      return
    }

    if (!isValidUrl(rulebookUrl)) {
      setApproveError('Enter a valid rulebook URL (http/https).')
      return
    }
    
    setIsApproving(true)
    setApproveError(null)
    
    try {
      await approveEditionSources({
        token,
        editionId,
        rulebookUrl,
        forumUrls: selectedForumUrls.length > 0 ? selectedForumUrls : undefined,
      })
      refetch()
      setSelectedRulebookUrl(null)
      setSelectedForumUrls([])
      setCustomRulebookUrl('')
    } catch (err) {
      setApproveError((err as Error).message || 'Failed to approve sources')
    } finally {
      setIsApproving(false)
    }
  }

  const getStateColor = (state: string) => {
    switch (state) {
      case 'ready':
        return 'text-green-400'
      case 'ingesting':
      case 'discovering':
      case 'queued':
        return 'text-blue-400'
      case 'waiting_admin':
        return 'text-yellow-400'
      case 'error':
        return 'text-red-400'
      case 'skipped':
        return 'text-gray-400'
      default:
        return 'text-slate-400'
    }
  }

  const isValidUrl = (value: string | null) => {
    if (!value) return false
    try {
      new URL(value)
      return true
    } catch (_error) {
      return false
    }
  }

  const getJobStatusIcon = (status: string) => {
    switch (status) {
      case 'done':
        return <CheckCircle2 className="w-5 h-5 text-green-400" />
      case 'running':
        return <Clock className="w-5 h-5 text-blue-400 animate-spin" />
      case 'error':
        return <XCircle className="w-5 h-5 text-red-400" />
      case 'queued':
        return <Clock className="w-5 h-5 text-gray-400" />
      default:
        return null
    }
  }

  const formatDuration = (ms: number | null) => {
    if (!ms) return '-'
    const secs = Math.floor(ms / 1000)
    if (secs < 60) return `${secs}s`
    const mins = Math.floor(secs / 60)
    if (mins < 60) return `${mins}m ${secs % 60}s`
    const hours = Math.floor(mins / 60)
    return `${hours}h ${mins % 60}m`
  }

  const formatTimestamp = (ts: number) => {
    return new Date(ts).toLocaleString()
  }

  if (isLoading) {
    return (
      <div className="text-center py-12">
        <div className="text-white text-lg">Loading game details...</div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="text-center py-12">
        <div className="text-red-400 text-lg">
          Error loading game: {error?.message || 'Not found'}
        </div>
        <Link
          to="/queue"
          className="mt-4 inline-block text-cyan-400 hover:text-cyan-300"
        >
          ← Back to Queue
        </Link>
      </div>
    )
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-6">
        <Link
          to="/queue"
          className="text-cyan-400 hover:text-cyan-300 text-sm mb-2 inline-block"
        >
          ← Back to Queue
        </Link>
        <h1 className="text-3xl font-bold text-white">
          {data.title?.name || 'Unknown Game'}
        </h1>
        <p className="text-gray-400 mt-1">
          {data.edition.name}
          {data.edition.yearPublished && ` (${data.edition.yearPublished})`} •{' '}
          <span className="capitalize">{data.edition.kind.replace('-', ' ')}</span>
        </p>
      </div>

      {/* Pipeline Status */}
      <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-xl p-6 mb-6">
        <h2 className="text-xl font-semibold text-white mb-4">Pipeline Status</h2>
        <div className="grid grid-cols-3 gap-6">
          <div>
            <div className="text-gray-400 text-sm mb-1">State</div>
            <div className={`text-lg font-semibold ${getStateColor(data.pipeline.state)}`}>
              {data.pipeline.state.replace('_', ' ')}
            </div>
          </div>
          <div>
            <div className="text-gray-400 text-sm mb-1">Progress</div>
            <div className="flex items-center gap-3">
              <div className="flex-1 bg-slate-700 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-cyan-500 h-full transition-all"
                  style={{ width: `${data.pipeline.progressPct}%` }}
                />
              </div>
              <span className="text-white font-semibold">{data.pipeline.progressPct}%</span>
            </div>
          </div>
          <div>
            <div className="text-gray-400 text-sm mb-1">Last Updated</div>
            <div className="text-white text-sm">
              {formatTimestamp(data.pipeline.lastUpdated)}
            </div>
          </div>
        </div>
      </div>

      {/* Last Error (if any) */}
      {data.lastError && (
        <div className="bg-red-900/20 border border-red-700 rounded-xl p-6 mb-6">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="text-red-400 font-semibold mb-1">Last Error</h3>
              <p className="text-red-300 mb-2">{data.lastError.message}</p>
              <div className="text-red-400 text-sm">
                {data.lastError.where} • {formatTimestamp(data.lastError.when)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Job Timeline */}
      <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-xl p-6 mb-6">
        <h2 className="text-xl font-semibold text-white mb-4">Job Timeline</h2>
        {data.jobTimeline.length > 0 ? (
          <div className="space-y-3">
            {data.jobTimeline.map((job) => (
              <div
                key={job._id}
                className="flex items-start gap-4 p-4 bg-slate-900/50 rounded-lg border border-slate-700"
              >
                <div className="flex-shrink-0">{getJobStatusIcon(job.status)}</div>
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <div className="font-medium text-white">
                      {job.step.replace(/([A-Z])/g, ' $1').trim()}
                    </div>
                    <div className="text-gray-400 text-sm">
                      {job.durationMs !== null ? formatDuration(job.durationMs) : 'Pending'}
                    </div>
                  </div>
                  <div className="text-gray-400 text-sm">
                    Status: <span className="text-white">{job.status}</span> • Attempt{' '}
                    {job.attempt}
                    {job.startedAt && (
                      <> • Started: {formatTimestamp(job.startedAt)}</>
                    )}
                  </div>
                  {job.errorMessage && (
                    <div className="mt-2 text-red-400 text-sm">{job.errorMessage}</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-gray-400 text-center py-8">No jobs yet</div>
        )}
      </div>

      {/* Source Candidates (waiting_admin state only) */}
      {data.pipeline.state === 'waiting_admin' && data.sourceCandidates.length > 0 && (
        <div className="bg-yellow-900/20 border border-yellow-700 rounded-xl p-6 mb-6">
          <h2 className="text-xl font-semibold text-yellow-400 mb-4">
            Source Approval Required
          </h2>
          <p className="text-yellow-300 mb-6">
            Select a rulebook (or paste a custom URL) and optionally up to 2 forum threads to begin ingestion.
          </p>

          {/* Rulebook Candidates */}
          <div className="mb-6">
            <h3 className="text-lg font-medium text-white mb-3">
              Rulebook Candidates (select one) *
            </h3>
            <div className="space-y-2">
              {data.sourceCandidates
                .filter((c) => c.type === 'rulebook')
                .map((candidate, idx) => (
                  <label
                    key={candidate.url ?? `rulebook-${idx}`}
                    className="flex items-center gap-4 p-4 bg-slate-900/50 rounded-lg border border-slate-700 hover:border-cyan-500 cursor-pointer transition-colors"
                  >
                    <input
                      type="radio"
                      name="rulebook"
                      checked={selectedRulebookUrl === candidate.url}
                      onChange={() => {
                        setSelectedRulebookUrl(candidate.url)
                        setCustomRulebookUrl('')
                      }}
                      className="w-4 h-4 text-cyan-500"
                    />
                    <div className="flex-1">
                      <div className="font-medium text-white mb-1">
                        {candidate.title || 'Untitled'}
                      </div>
                      <div className="text-gray-400 text-sm break-all">{candidate.url}</div>
                      {candidate.confidence !== undefined && (
                        <div className="text-cyan-400 text-sm mt-1">
                          Confidence: {Math.round(candidate.confidence * 100)}%
                        </div>
                      )}
                    </div>
                    <a
                      href={candidate.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-cyan-400 hover:text-cyan-300"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <ExternalLink className="w-5 h-5" />
                    </a>
                  </label>
                ))}
            </div>
          </div>

          {/* Manual override */}
          <div className="mb-6">
            <h3 className="text-lg font-medium text-white mb-3">
              Or enter a custom rulebook URL
            </h3>
            <div className="flex flex-col gap-3">
              <input
                type="url"
                value={customRulebookUrl}
                onChange={(e) => {
                  setCustomRulebookUrl(e.target.value)
                  setSelectedRulebookUrl(e.target.value || null)
                }}
                placeholder="https://example.com/rulebook.pdf"
                className="w-full rounded-md border border-slate-700 bg-slate-900/60 px-3 py-2 text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
              <p className="text-sm text-gray-300">
                Use this if the correct rulebook URL is not listed above. Must be a full http/https URL.
              </p>
            </div>
          </div>

          {/* Forum Candidates */}
          {data.sourceCandidates.some((c) => c.type === 'bgg_forum') && (
            <div className="mb-6">
              <h3 className="text-lg font-medium text-white mb-3">
                Forum Candidates (optional, max 2)
              </h3>
              <div className="space-y-2">
                {data.sourceCandidates
                  .filter((c) => c.type === 'bgg_forum')
                  .map((candidate, idx) => (
                    <label
                      key={candidate.url ?? `forum-${idx}`}
                      className="flex items-center gap-4 p-4 bg-slate-900/50 rounded-lg border border-slate-700 hover:border-cyan-500 cursor-pointer transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={selectedForumUrls.includes(candidate.url)}
                        onChange={() => handleForumToggle(candidate.url)}
                        disabled={
                          !selectedForumUrls.includes(candidate.url) &&
                          selectedForumUrls.length >= 2
                        }
                        className="w-4 h-4 text-cyan-500"
                      />
                      <div className="flex-1">
                        <div className="font-medium text-white mb-1">
                          {candidate.title || 'Untitled Thread'}
                        </div>
                        <div className="text-gray-400 text-sm break-all">{candidate.url}</div>
                      </div>
                      <a
                        href={candidate.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-cyan-400 hover:text-cyan-300"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <ExternalLink className="w-5 h-5" />
                      </a>
                    </label>
                  ))}
              </div>
            </div>
          )}

          {/* Approve Button */}
          <div className="flex items-center justify-between pt-4 border-t border-yellow-700/50">
            <div className="text-yellow-300 text-sm">
              {selectedForumUrls.length > 0 && (
                <>{selectedForumUrls.length} forum thread(s) selected</>
              )}
            </div>
            <button
              type="button"
              onClick={handleApprove}
              disabled={!selectedRulebookUrl || isApproving}
              className="flex items-center gap-2 px-6 py-3 bg-cyan-500 hover:bg-cyan-600 disabled:bg-slate-600 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-colors shadow-lg shadow-cyan-500/20 disabled:shadow-none"
            >
              <Play className="w-5 h-5" />
              {isApproving ? 'Starting...' : 'Approve & Start Ingest'}
            </button>
          </div>

          {approveError && (
            <div className="mt-4 p-3 bg-red-900/20 border border-red-700 rounded-lg text-red-400 text-sm">
              Error: {approveError}
            </div>
          )}
        </div>
      )}

      {/* Discovered Documents */}
      <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-xl p-6">
        <h2 className="text-xl font-semibold text-white mb-4">Discovered Documents</h2>
        {data.documents.length > 0 ? (
          <div className="space-y-2">
            {data.documents.map((doc) => (
              <div
                key={doc._id}
                className="flex items-center gap-4 p-4 bg-slate-900/50 rounded-lg border border-slate-700"
              >
                <FileText className="w-5 h-5 text-cyan-400 flex-shrink-0" />
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium text-white">{doc.title || 'Untitled'}</span>
                    <span className="text-xs px-2 py-0.5 bg-slate-700 text-gray-300 rounded">
                      {doc.type}
                    </span>
                    {doc.isOfficial && (
                      <span className="text-xs px-2 py-0.5 bg-green-900/30 text-green-400 border border-green-700 rounded">
                        Official
                      </span>
                    )}
                  </div>
                  <div className="text-gray-400 text-sm">
                    Language: {doc.language.toUpperCase()}
                    {doc.pages && ` • ${doc.pages} pages`}
                  </div>
                </div>
                <a
                  href={doc.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  <ExternalLink className="w-5 h-5" />
                </a>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-gray-400 text-center py-8">No documents yet</div>
        )}
      </div>
    </div>
  )
}
