import { useAnimatedCount } from '../hooks/useAnimatedCount.js';

export default function WorkspaceSummaryBar({
  confirmedCount = 0,
  unclearCount = 0,
  missingCount = 0,
  questionCount = 0,
  verifiedConfirmedCount = 0,
}) {
  const needsClarification = unclearCount > 0 || missingCount > 0 || verifiedConfirmedCount === 0;
  const animConfirmed = useAnimatedCount(confirmedCount);
  const animUnclear = useAnimatedCount(unclearCount);
  const animMissing = useAnimatedCount(missingCount);
  const animQuestions = useAnimatedCount(questionCount);

  return (
    <div className="bg-paper border border-border rounded-2xl px-5 py-4 shadow-card flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-plum">
            Clarification Workspace
          </h1>
          <span
            className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-medium px-2.5 py-0.5 rounded-full ${
              needsClarification
                ? 'bg-citrus/70 text-plum'
                : 'bg-confirmed-bg text-confirmed-text'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                needsClarification ? 'bg-coral' : 'bg-confirmed-text'
              }`}
              aria-hidden="true"
            />
            {needsClarification ? 'Draft · pending clarification' : 'Draft · ready for review'}
          </span>
        </div>
        <p className="text-xs text-muted">
          AI suggests. Evidence supports. Humans decide what moves into the final brief.
        </p>
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
        <div className="rounded-xl border border-confirmed-text/20 bg-confirmed-bg/50 px-3.5 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-confirmed-text">
            Confirmed
          </dt>
          <dd className="text-lg font-semibold text-plum tabular-nums">
            {animConfirmed}
          </dd>
        </div>

        <div className="rounded-xl border border-unclear-text/20 bg-unclear-bg/55 px-3.5 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-unclear-text">
            Unclear
          </dt>
          <dd className="text-lg font-semibold text-plum tabular-nums">
            {animUnclear}
          </dd>
        </div>

        <div className="rounded-xl border border-missing-text/20 bg-missing-bg/55 px-3.5 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-missing-text">
            Missing
          </dt>
          <dd className="text-lg font-semibold text-plum tabular-nums">
            {animMissing}
          </dd>
        </div>

        <div className="rounded-xl border border-border bg-iris-soft/60 px-3.5 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-iris-deep">
            Questions
          </dt>
          <dd className="text-lg font-semibold text-plum tabular-nums">
            {animQuestions}
          </dd>
        </div>
      </dl>
    </div>
  );
}
