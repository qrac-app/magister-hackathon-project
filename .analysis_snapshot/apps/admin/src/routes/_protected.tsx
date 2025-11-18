/**
 * F006-S4: Protected route layout
 * Enforces authentication for all child routes
 */

import { createFileRoute, Outlet, redirect, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { convexQuery } from '@convex-dev/react-query'
import { api } from '#convex/_generated/api'
import { getSessionToken, clearSessionToken } from '@/lib/auth'
import { useEffect } from 'react'

export const Route = createFileRoute('/_protected')({
  component: ProtectedLayout,
  ssr: false, // Disable SSR - Convex hooks need client-side context
  beforeLoad: async ({ location }) => {
    const token = getSessionToken()
    if (!token) {
      throw redirect({ to: '/login', search: { redirect: location.pathname } })
    }
    return { token }
  },
})

function ProtectedLayout() {
  const navigate = useNavigate()
  const token = getSessionToken()

  // Verify session validity
  const { data: currentUser, error, isLoading } = useQuery({
    ...convexQuery(api.adminAuth.adminGetCurrentUser, { token: token || '' }),
    enabled: !!token,
  })

  // Handle invalid/expired session
  useEffect(() => {
    if (!isLoading && (!currentUser || error)) {
      clearSessionToken()
      navigate({ to: '/login' })
    }
  }, [currentUser, error, isLoading, navigate])

  // Show loading state while verifying session
  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center">
        <div className="text-white text-lg">Verifying session...</div>
      </div>
    )
  }

  // Show error state if session check failed
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center">
        <div className="text-red-400 text-lg">Session expired. Redirecting to login...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900">
      {/* Admin nav header */}
      <nav className="border-b border-slate-700 bg-slate-800/50 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-6">
              <h1 className="text-xl font-bold text-white">Magister Admin</h1>
              <div className="flex gap-4">
                <a
                  href="/queue"
                  className="text-gray-300 hover:text-cyan-400 transition-colors"
                >
                  Queue
                </a>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-gray-400 text-sm">
                {currentUser.email} ({currentUser.role})
              </span>
              <button
                type="button"
                onClick={() => {
                  clearSessionToken()
                  navigate({ to: '/login' })
                }}
                className="px-3 py-1 text-sm text-gray-300 hover:text-white border border-slate-600 hover:border-slate-500 rounded transition-colors"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Protected content */}
      <main className="max-w-7xl mx-auto px-6 py-8">
        <Outlet />
      </main>
    </div>
  )
}
