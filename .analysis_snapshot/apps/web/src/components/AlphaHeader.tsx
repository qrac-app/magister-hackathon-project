import { Menu } from 'lucide-react'
import { Button } from '@/components/ui/button'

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
      className="fixed left-0 right-0 top-0"
      style={{ zIndex: 'var(--z-header)' }}
    >
      <div className="relative flex items-center justify-center px-4 py-4">
        {/* Hamburger button (absolute left) */}
        <Button
          type="button"
          onClick={onMenuClick}
          variant="ghost"
          size="icon"
          className="absolute left-4 text-white/90 backdrop-blur-sm bg-slate-900/30 hover:bg-slate-800/60 hover:text-white shadow-lg"
          aria-label="Open menu"
          style={{ textShadow: '0 2px 8px rgba(0,0,0,0.5)' }}
        >
          <Menu className="h-6 w-6" />
        </Button>

        {/* Game context (centered, prominent) */}
        {gameName ? (
          <div className="text-center">
            <h1 
              className="text-xl font-bold text-white leading-tight"
              style={{ textShadow: '0 2px 12px rgba(0,0,0,0.8), 0 4px 24px rgba(0,0,0,0.4)' }}
            >
              {gameName}
            </h1>
            {gameEdition && (
              <p 
                className="text-sm text-slate-200 mt-1"
                style={{ textShadow: '0 2px 8px rgba(0,0,0,0.6)' }}
              >
                {gameEdition}
              </p>
            )}
          </div>
        ) : (
          <div className="text-center">
            <h1 
              className="text-xl font-semibold text-slate-400"
              style={{ textShadow: '0 2px 8px rgba(0,0,0,0.6)' }}
            >
              Magister
            </h1>
          </div>
        )}
      </div>
    </header>
  )
}

