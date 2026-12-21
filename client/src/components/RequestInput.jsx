import { ArrowRight, Loader2, ShieldAlert } from 'lucide-react';

const SAMPLE_PRESETS = [
  'Build a modern website quickly.',
  'We need a simple mobile app for our gym members by next month, nothing too fancy.',
  'Redesign our old dashboard so it looks fresh and loads faster.',
];

export default function RequestInput({
  value,
  onChange,
  onSubmit,
  isLoading = false,
  error = null,
}) {
  const trimmedLength = value.trim().length;
  const canSubmit = trimmedLength >= 5 && trimmedLength <= 5000 && !isLoading;

  const handleSubmit = (event) => {
    event.preventDefault();
    if (canSubmit) {
      onSubmit();
    }
  };

  return (
    <section className="max-w-3xl mx-auto py-10 sm:py-16">
      <div className="mb-8">
        <p className="font-mono text-xs uppercase tracking-widest text-terracotta mb-3">
          Project Brief Extractor
        </p>
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-ink leading-[1.15]">
          Turn a vague client message into a clear project brief.
        </h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="bg-paper border border-border rounded-lg overflow-hidden focus-within:border-forest transition-colors">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-canvas/50">
            <label
              htmlFor="client-request-input"
              className="font-mono text-[11px] uppercase tracking-wider text-muted"
            >
              Raw Client Request
            </label>
            <span
              className={`font-mono text-[11px] ${
                trimmedLength > 5000 ? 'text-missing-text' : 'text-muted'
              }`}
            >
              {value.length} / 5000
            </span>
          </div>
          <textarea
            id="client-request-input"
            rows={7}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            disabled={isLoading}
            placeholder="Paste an email, Slack message, or discovery note from your client..."
            className="w-full p-5 bg-paper text-ink text-base leading-relaxed placeholder:text-muted/60 focus:outline-none resize-y min-h-[180px] disabled:opacity-60"
          />
        </div>

        <div className="space-y-2.5">
          <p className="font-mono text-[11px] uppercase tracking-wider text-muted">
            Try a sample request
          </p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={isLoading}
                onClick={() => onChange(preset)}
                className="text-left text-xs sm:text-[13px] leading-snug text-ink bg-paper border border-border rounded-md px-3 py-2 hover:border-forest/50 hover:bg-canvas transition-colors disabled:opacity-50"
              >
                &ldquo;{preset}&rdquo;
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="bg-missing-bg border border-missing-text/25 text-missing-text rounded-md px-4 py-3 text-sm leading-relaxed"
          >
            {error}
          </div>
        )}

        <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-border">
          <p className="flex items-start gap-2 text-xs text-muted leading-relaxed">
            <ShieldAlert className="w-3.5 h-3.5 text-terracotta shrink-0 mt-0.5" aria-hidden="true" />
            <span>Do not paste confidential client passwords or sensitive personal data.</span>
          </p>

          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-md bg-forest text-paper text-sm font-medium tracking-tight hover:bg-forest/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Analysing Request...
              </>
            ) : (
              <>
                Analyse Request
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
