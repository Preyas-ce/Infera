import { motion, useReducedMotion } from 'motion/react';
import { useAnimatedCount } from '../hooks/useAnimatedCount.js';
import { SPRINGS } from '../utils/motion.js';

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
  const prefersReduced = useReducedMotion();

  const metrics = [
    {
      label: 'Confirmed',
      value: animConfirmed,
      border: 'border-confirmed-text/20',
      bg: 'bg-confirmed-bg/50',
      text: 'text-confirmed-text',
    },
    {
      label: 'Unclear',
      value: animUnclear,
      border: 'border-unclear-text/20',
      bg: 'bg-unclear-bg/55',
      text: 'text-unclear-text',
    },
    {
      label: 'Missing',
      value: animMissing,
      border: 'border-missing-text/20',
      bg: 'bg-missing-bg/55',
      text: 'text-missing-text',
    },
    {
      label: 'Questions',
      value: animQuestions,
      border: 'border-border',
      bg: 'bg-iris-soft/60',
      text: 'text-iris-deep',
    },
  ];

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
        {metrics.map((metric, index) => (
          <motion.div
            key={metric.label}
            initial={prefersReduced ? false : { opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={
              prefersReduced
                ? { duration: 0.1 }
                : { ...SPRINGS.tactile, delay: index * 0.04 }
            }
            className={`rounded-xl border ${metric.border} ${metric.bg} px-3.5 py-2`}
          >
            <dt className={`font-mono text-[10px] uppercase tracking-wider ${metric.text}`}>
              {metric.label}
            </dt>
            <dd className="text-lg font-semibold text-plum tabular-nums">
              {metric.value}
            </dd>
          </motion.div>
        ))}
      </dl>
    </div>
  );
}
