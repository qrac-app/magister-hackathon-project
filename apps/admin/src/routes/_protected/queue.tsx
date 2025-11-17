/**
 * F006-T02-S6: Queue view route
 * Shows sortable list of games with pipeline state, scores, and counts
 */

import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { convexQuery } from '@convex-dev/react-query'
import { api } from '#convex/_generated/api'
import { getSessionToken } from '@/lib/auth'
import { useId, useState } from 'react'
import { ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react'

type SortKey = 'popularityScore' | 'lastUpdated' | 'state' | 'name'
type SortOrder = 'asc' | 'desc'
type StateFilter =
  | 'idle'
  | 'queued'
  | 'discovering'
  | 'waiting_admin'
  | 'ingesting'
  | 'ready'
  | 'error'
  | 'skipped'
  | null

export const Route = createFileRoute('/_protected/queue')({
  component: QueuePage,
})

function QueuePage() {
  const token = getSessionToken() || ''
  const filterSelectId = useId()
  const [sortBy, setSortBy] = useState<SortKey>('popularityScore')
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc')
  const [filterByState, setFilterByState] = useState<StateFilter>(null)

  const { data: queueItems, isLoading, error } = useQuery(
    convexQuery(api.adminQueue.adminGetQueue, {
      token,
      sortBy,
      sortOrder,
      filterByState: filterByState || undefined,
    })
  )

  const handleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(key)
      setSortOrder('desc')
    }
  }

  const getSortIcon = (key: SortKey) => {
    if (sortBy !== key) return <ArrowUpDown className="w-4 h-4" />
    return sortOrder === 'asc' ? (
      <ArrowUp className="w-4 h-4" />
    ) : (
      <ArrowDown className="w-4 h-4" />
    )
  }

  const getStateColor = (state: string) => {
    switch (state) {
      case 'ready':
        return 'bg-green-900/30 text-green-400 border-green-700'
      case 'ingesting':
      case 'discovering':
      case 'queued':
        return 'bg-blue-900/30 text-blue-400 border-blue-700'
      case 'waiting_admin':
        return 'bg-yellow-900/30 text-yellow-400 border-yellow-700'
      case 'error':
        return 'bg-red-900/30 text-red-400 border-red-700'
      case 'skipped':
        return 'bg-gray-900/30 text-gray-400 border-gray-700'
      default:
        return 'bg-slate-900/30 text-slate-400 border-slate-700'
    }
  }

  const formatTimestamp = (ts: number) => {
    const date = new Date(ts)
    const now = Date.now()
    const diffMs = now - ts
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffMins < 60) return `${diffMins}m ago`
    if (diffHours < 24) return `${diffHours}h ago`
    if (diffDays < 7) return `${diffDays}d ago`
    return date.toLocaleDateString()
  }

  if (isLoading) {
    return (
      <div className="text-center py-12">
        <div className="text-white text-lg">Loading queue...</div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <div className="text-red-400 text-lg">Error loading queue: {error.message}</div>
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold text-white">Game Queue</h1>
        <div className="flex items-center gap-4">
          <label className="text-gray-400 text-sm" htmlFor={filterSelectId}>
            Filter by state:
          </label>
          <select
            id={filterSelectId}
            value={filterByState || 'all'}
            onChange={(e) =>
              setFilterByState(
                e.target.value === 'all' ? null : (e.target.value as StateFilter)
              )
            }
            className="px-3 py-1 bg-slate-700 border border-slate-600 rounded text-white text-sm focus:outline-none focus:border-cyan-500"
          >
            <option value="all">All</option>
            <option value="idle">Idle</option>
            <option value="queued">Queued</option>
            <option value="discovering">Discovering</option>
            <option value="waiting_admin">Waiting Admin</option>
            <option value="ingesting">Ingesting</option>
            <option value="ready">Ready</option>
            <option value="error">Error</option>
            <option value="skipped">Skipped</option>
          </select>
        </div>
      </div>

      <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-900/50">
              <tr className="text-left text-gray-400 text-sm">
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('name')}
                    className="flex items-center gap-2 hover:text-cyan-400 transition-colors"
                  >
                    Game / Edition
                    {getSortIcon('name')}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('popularityScore')}
                    className="flex items-center gap-2 hover:text-cyan-400 transition-colors"
                  >
                    Score
                    {getSortIcon('popularityScore')}
                  </button>
                </th>
                <th className="px-4 py-3">Submissions</th>
                <th className="px-4 py-3">Queries (7d)</th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('state')}
                    className="flex items-center gap-2 hover:text-cyan-400 transition-colors"
                  >
                    State
                    {getSortIcon('state')}
                  </button>
                </th>
                <th className="px-4 py-3">Progress</th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleSort('lastUpdated')}
                    className="flex items-center gap-2 hover:text-cyan-400 transition-colors"
                  >
                    Updated
                    {getSortIcon('lastUpdated')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700">
              {queueItems && queueItems.length > 0 ? (
                queueItems.map((item) => (
                  <tr
                    key={item.editionId}
                    className="hover:bg-slate-700/30 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <Link
                        to="/games/$gameId"
                        params={{ gameId: item.editionId }}
                        className="text-cyan-400 hover:text-cyan-300 transition-colors"
                      >
                        <div className="font-medium">{item.gameName}</div>
                        <div className="text-sm text-gray-400">
                          {item.editionName}
                          {item.year && ` (${item.year})`}
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-white font-medium">
                        {item.popularityScore}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-gray-300">{item.submissionCount}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-gray-300">{item.recentQueryCount}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium border ${getStateColor(
                          item.state
                        )}`}
                      >
                        {item.state.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-slate-700 rounded-full h-2 overflow-hidden">
                          <div
                            className="bg-cyan-500 h-full transition-all"
                            style={{ width: `${item.progressPct}%` }}
                          />
                        </div>
                        <span className="text-gray-300 text-sm w-10">
                          {item.progressPct}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-gray-400 text-sm">
                        {formatTimestamp(item.lastUpdated)}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-400">
                    No games in queue
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-4 text-gray-400 text-sm">
        Showing {queueItems?.length || 0} game{queueItems?.length !== 1 ? 's' : ''}
      </div>
    </div>
  )
}
