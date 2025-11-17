import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

type DrawerProps = {
  isOpen: boolean
  onClose: () => void
}

/**
 * Accessible left-side drawer overlay.
 * Closes on ESC, overlay click, or close button.
 * F005 T01 S8 — Drawer content (app name + support email)
 */
export function Drawer({ isOpen, onClose }: DrawerProps) {
  const drawerRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  // Focus trap and ESC handler
  useEffect(() => {
    if (!isOpen) return

    // Focus close button when drawer opens
    closeButtonRef.current?.focus()

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }

    const handleTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      
      const focusableElements = drawerRef.current?.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
      if (!focusableElements || focusableElements.length === 0) return

      const firstElement = focusableElements[0] as HTMLElement
      const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement

      if (e.shiftKey && document.activeElement === firstElement) {
        e.preventDefault()
        lastElement.focus()
      } else if (!e.shiftKey && document.activeElement === lastElement) {
        e.preventDefault()
        firstElement.focus()
      }
    }

    document.addEventListener('keydown', handleEsc)
    document.addEventListener('keydown', handleTab)

    return () => {
      document.removeEventListener('keydown', handleEsc)
      document.removeEventListener('keydown', handleTab)
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm"
        style={{ zIndex: 'var(--z-overlay)' }}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer panel */}
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation menu"
        className="fixed left-0 top-0 h-full w-80 max-w-[85vw] bg-slate-900 shadow-2xl"
        style={{ zIndex: 'var(--z-drawer)' }}
      >
        <div className="flex h-full flex-col p-6">
          {/* Header with close button */}
          <div className="mb-8 flex items-center justify-between">
            <h2 className="text-2xl font-bold text-white">Magister</h2>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white focus:bg-slate-800 focus:text-white"
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Content */}
          <nav className="flex-1 space-y-6">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Support
              </h3>
              <a
                href="mailto:hello@magister.app"
                className="block rounded-lg px-3 py-2 text-slate-200 transition hover:bg-slate-800 hover:text-white focus:bg-slate-800 focus:text-white"
              >
                hello@magister.app
              </a>
            </div>

            <div className="rounded-lg border border-slate-700 bg-slate-800/50 p-4 text-sm text-slate-300">
              <p className="font-semibold text-slate-100">Early Alpha</p>
              <p className="mt-1 text-slate-400">
                This is an experimental preview. Features and data are limited while we build the backend pipeline.
              </p>
            </div>
          </nav>

          {/* Footer */}
          <div className="mt-auto border-t border-slate-700 pt-4 text-xs text-slate-500">
            <p>© 2025 Magister</p>
          </div>
        </div>
      </div>
    </>
  )
}

