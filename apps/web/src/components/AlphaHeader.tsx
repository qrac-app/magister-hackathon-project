export default function AlphaHeader() {
  return (
    <header className="w-full border-b border-white/10 bg-slate-950/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 to-indigo-500 font-semibold">
            M
          </div>
          <div>
            <p className="text-sm uppercase tracking-[0.3em] text-slate-400">
              Magister
            </p>
            <h1 className="text-lg font-semibold leading-tight">
              Web Alpha Preview
            </h1>
          </div>
        </div>
        <span className="rounded-full border border-amber-400/50 bg-amber-400/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-amber-200">
          Experimental
        </span>
      </div>
    </header>
  )
}

