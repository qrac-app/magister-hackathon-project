import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'

type DrawerProps = {
  isOpen: boolean
  onClose: () => void
}

/**
 * Accessible left-side drawer overlay using shadcn Sheet.
 * Closes on ESC, overlay click, or close button.
 * F005 T01 S8 — Drawer content (app name + support email)
 */
export function Drawer({ isOpen, onClose }: DrawerProps) {
  return (
    <Sheet open={isOpen} onOpenChange={onClose}>
      <SheetContent
        side="left"
        className="w-80 max-w-[85vw] bg-slate-900 text-white border-slate-700 px-6 py-6"
      >
        <SheetHeader className="px-0">
          <SheetTitle className="text-2xl font-bold text-white">Magister</SheetTitle>
        </SheetHeader>
        
        <div className="flex h-full flex-col mt-8 space-y-6">
          {/* Content */}
          <nav className="flex-1 space-y-6">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Support
              </h3>
              <a
                href="mailto:support@askmagister.com"
                className="block rounded-lg px-3 py-2 text-slate-200 transition hover:bg-slate-800 hover:text-white focus:bg-slate-800 focus:text-white"
              >
                support@askmagister.com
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
      </SheetContent>
    </Sheet>
  )
}
