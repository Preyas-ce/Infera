import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  FileSearch,
  MessageSquareText,
  Sparkles,
} from 'lucide-react';

const STEPS = [
  {
    number: '01',
    icon: MessageSquareText,
    title: 'Paste the request',
    description:
      'Drop in a raw email, Slack thread, or discovery note. Infera preserves every character verbatim.',
  },
  {
    number: '02',
    icon: FileSearch,
    title: 'Review evidence and gaps',
    description:
      'See confirmed facts tied to exact source quotes, vague wording flagged, and missing decisions surfaced.',
  },
  {
    number: '03',
    icon: ClipboardList,
    title: 'Prepare your project brief',
    description:
      'Edit the brief, adjust the checklist, refine prioritised client questions, and copy when ready.',
  },
];

export default function LandingPage({ onStartReview }) {
  return (
    <div className="py-10 sm:py-16 lg:py-20 space-y-20 sm:space-y-24">
      {/* Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        <div className="lg:col-span-6 space-y-6">
          <p className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-paper border border-border text-xs font-medium text-plum">
            <span className="w-2 h-2 rounded-full bg-citrus border border-plum/20" aria-hidden="true" />
            AI suggests. Evidence supports. Humans decide.
          </p>

          <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-plum leading-[1.08]">
            Make every project request{' '}
            <span className="relative inline-block">
              <span className="relative z-10">make sense.</span>
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-1 h-3 bg-citrus/75 -z-0 rounded-sm"
              />
            </span>
          </h1>

          <p className="text-base sm:text-lg text-muted leading-relaxed max-w-xl">
            Paste a client&rsquo;s request. Find the gaps. Build a clear, reviewable project brief
            before you commit.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onStartReview}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-iris text-paper text-sm sm:text-base font-medium hover:bg-iris-deep transition-colors shadow-card focus:outline-none focus:ring-2 focus:ring-iris focus:ring-offset-2"
            >
              Review a project request
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <a
              href="#how-it-works"
              className="inline-flex items-center justify-center px-4 py-3 rounded-lg text-sm font-medium text-plum hover:bg-iris-soft/70 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
            >
              See how it works
            </a>
          </div>
        </div>

        {/* Illustrative document-annotation preview (strictly static & clearly labelled) */}
        <div className="lg:col-span-6">
          <div
            aria-label="Illustrative example of an Infera annotated project request"
            className="bg-paper border border-border rounded-2xl shadow-elevated overflow-hidden"
          >
            <div className="px-5 py-3 border-b border-border bg-canvas/70 flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-plum">
                Illustrative preview
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-iris-deep bg-iris-soft px-2 py-0.5 rounded">
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                Clarify before you commit
              </span>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {/* Simulated preserved request */}
              <div className="space-y-2">
                <p className="font-mono text-[11px] text-muted">Original client note</p>
                <div className="rounded-xl border border-border bg-canvas/50 p-4 text-sm sm:text-[15px] leading-relaxed text-plum">
                  &ldquo;We need a{' '}
                  <span className="bg-unclear-bg text-unclear-text border-b-2 border-unclear-text/60 px-1 rounded-sm font-medium">
                    modern
                  </span>{' '}
                  <span className="bg-confirmed-bg text-confirmed-text border-b-2 border-confirmed-text/60 px-1 rounded-sm font-medium">
                    5-page bakery website
                  </span>{' '}
                  with online ordering{' '}
                  <span className="bg-unclear-bg text-unclear-text border-b-2 border-unclear-text/60 px-1 rounded-sm font-medium">
                    soon
                  </span>
                  .&rdquo;
                </div>
              </div>

              {/* Simulated structured breakdown */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-confirmed-text/20 bg-confirmed-bg/60 p-3 space-y-1">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-confirmed-text font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    Confirmed
                  </p>
                  <p className="text-xs font-medium text-plum">5-page bakery website</p>
                  <p className="text-[11px] text-confirmed-text">Quote verified</p>
                </div>

                <div className="rounded-xl border border-unclear-text/20 bg-unclear-bg/65 p-3 space-y-1">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-unclear-text font-medium">
                    Unclear
                  </p>
                  <p className="text-xs font-medium text-plum">&ldquo;modern&rdquo;, &ldquo;soon&rdquo;</p>
                  <p className="text-[11px] text-unclear-text">Needs definition</p>
                </div>

                <div className="rounded-xl border border-missing-text/20 bg-missing-bg/65 p-3 space-y-1">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-missing-text font-medium">
                    Missing
                  </p>
                  <p className="text-xs font-medium text-plum">Budget &amp; target date</p>
                  <p className="text-[11px] text-missing-text">To be confirmed</p>
                </div>
              </div>

              {/* Simulated next action bar */}
              <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-muted">
                  <span className="w-2 h-2 rounded-full bg-coral" aria-hidden="true" />
                  Ready-to-send client questions &amp; editable brief
                </span>
                <span className="font-mono text-[11px] text-iris font-medium">Example only</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="space-y-8 scroll-mt-24">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-xs uppercase tracking-wider text-iris font-medium">
            How it works
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-plum">
            From informal message to reviewable plan in three steps.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <article
                key={step.number}
                className="bg-paper border border-border rounded-2xl p-6 shadow-card space-y-4"
              >
                <div className="flex items-center justify-between">
                  <span className="w-10 h-10 rounded-xl bg-iris-soft text-iris flex items-center justify-center">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-xs font-medium text-muted">{step.number}</span>
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-semibold text-plum">{step.title}</h3>
                  <p className="text-sm text-muted leading-relaxed">{step.description}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="pt-8 border-t border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-muted">
        <p>
          <span className="font-semibold text-plum">Infera</span> — Clarify before you commit.
        </p>
        <p>No account required. Original requests stay verbatim for review.</p>
      </footer>
    </div>
  );
}
