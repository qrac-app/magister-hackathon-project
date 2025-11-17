import { Menu } from 'lucide-react'

type AlphaHeaderProps = {
  onMenuClick: () => void
  gameName?: string
  gameEdition?: string
}

/**
 * Top bar with hamburger menu (left) and game context (centered, prominent).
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
      <div className="relative flex items-center justify-center px-4 py-3">
        {/* Hamburger button (absolute left) */}
        <button
          type="button"
          onClick={onMenuClick}
          className="absolute left-4 rounded-lg p-2 text-slate-300 transition hover:bg-slate-800 hover:text-white focus:bg-slate-800 focus:text-white"
          aria-label="Open menu"
        >
          <Menu className="h-6 w-6" />
        </button>

        {/* Game context (centered, prominent) */}
        {gameName ? (
          <div className="text-center">
            <h1 className="text-lg font-bold text-white leading-tight">
              {gameName}
            </h1>
            {gameEdition && (
              <p className="text-xs text-slate-400 mt-0.5">{gameEdition}</p>
            )}
          </div>
        ) : (
          <div className="text-center">
            <h1 className="text-lg font-semibold text-slate-500">
              Magister
            </h1>
          </div>
        )}
      </div>
    </header>
  )
}

