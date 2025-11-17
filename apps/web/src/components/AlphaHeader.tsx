import { Menu } from 'lucide-react'

type AlphaHeaderProps = {
  onMenuClick: () => void
  gameName?: string
  gameEdition?: string
}

/**
 * Top bar with hamburger menu (left) and game context (right).
 * F005 T01 S2 — Header/nav layout and states polished
 */
export default function AlphaHeader({
  onMenuClick,
  gameName,
  gameEdition,
}: AlphaHeaderProps) {
  return (
    <header
      className="fixed left-0 right-0 top-0 border-b border-white/10 bg-slate-950/90 backdrop-blur-md"
      style={{ zIndex: 'var(--z-header)' }}
    >
      <div className="flex items-center justify-between px-4 py-3">
        {/* Hamburger button */}
        <button
          type="button"
          onClick={onMenuClick}
          className="rounded-lg p-2 text-slate-300 transition hover:bg-slate-800 hover:text-white focus:bg-slate-800 focus:text-white"
          aria-label="Open menu"
        >
          <Menu className="h-6 w-6" />
        </button>

        {/* Game context (right side) */}
        {gameName && (
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-sm font-semibold text-white leading-tight">
                {gameName}
              </p>
              {gameEdition && (
                <p className="text-xs text-slate-400">{gameEdition}</p>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  )
}

