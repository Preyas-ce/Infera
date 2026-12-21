import { RotateCcw } from 'lucide-react';

export default function Header({ showReset = false, onReset }) {
  return (
    <header className="border-b border-border bg-paper">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-3 min-w-0">
          <span className="inline-flex items-center gap-1.5 font-semibold tracking-tight text-xl text-ink leading-none">
            Infera
            <span
              className="inline-block w-1.5 h-1.5 rounded-full bg-terracotta translate-y-[-1px]"
              aria-hidden="true"
            />
          </span>
          <span className="hidden sm:inline text-sm text-muted border-l border-border pl-3 leading-none truncate">
            Clarify before you commit
          </span>
        </div>

        {showReset && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-ink bg-canvas border border-border rounded-md hover:border-ink/40 transition-colors shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            New Request
          </button>
        )}
      </div>
    </header>
  );
}
