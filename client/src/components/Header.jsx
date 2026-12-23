import { ArrowRight, RotateCcw } from 'lucide-react';

export default function Header({
  view = 'landing',
  onGoHome,
  onStartReview,
  onReset,
}) {
  return (
    <header className="no-print sticky top-0 z-40 border-b border-border/90 bg-paper/90 backdrop-blur-sm">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onGoHome}
          className="flex items-center gap-3 min-w-0 text-left rounded-md focus:outline-none focus:ring-2 focus:ring-iris focus:ring-offset-2"
        >
          <span className="inline-flex items-center gap-2 font-semibold tracking-tight text-xl text-plum leading-none">
            <span
              className="w-6 h-6 rounded-md bg-plum flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <span className="w-2.5 h-2.5 rounded-sm bg-citrus rotate-12" />
            </span>
            Infera
          </span>
          <span className="hidden md:inline text-sm text-muted border-l border-border pl-3 leading-none truncate">
            Clarify before you commit
          </span>
        </button>

        <nav aria-label="Primary navigation" className="flex items-center gap-2 sm:gap-3 shrink-0">
          {view === 'landing' && (
            <>
              <a
                href="#how-it-works"
                className="hidden sm:inline-flex px-3 py-1.5 text-sm text-muted hover:text-plum transition-colors rounded-md focus:outline-none focus:ring-2 focus:ring-iris"
              >
                How it works
              </a>
              <button
                type="button"
                onClick={onStartReview}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-iris text-paper text-sm font-medium hover:bg-iris-deep transition-colors focus:outline-none focus:ring-2 focus:ring-iris focus:ring-offset-2"
              >
                Review a request
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </>
          )}

          {view === 'input' && (
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center px-3 py-1.5 text-sm font-medium text-muted hover:text-plum transition-colors rounded-md focus:outline-none focus:ring-2 focus:ring-iris"
            >
              Overview
            </button>
          )}

          {view === 'workspace' && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-plum bg-canvas border border-border rounded-lg hover:border-iris/50 hover:bg-iris-soft/60 transition-colors focus:outline-none focus:ring-2 focus:ring-iris focus:ring-offset-2"
            >
              <RotateCcw className="w-3.5 h-3.5 text-iris" aria-hidden="true" />
              New Request
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}
