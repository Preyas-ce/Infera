import { motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, CircleSlash, Compass } from 'lucide-react';
import { sortQuestionsByPriority } from '../utils/formatters.js';
import { SPRINGS } from '../utils/motion.js';

/**
 * ClarifyFirstPanel — Surfaces the most important unresolved decisions right at the top
 * of the clarification workspace using only existing analysis data.
 * Avoids arbitrary readiness scores and never invents requirements.
 */
export default function ClarifyFirstPanel({
  missing = [],
  unclear = [],
  questions = [],
  onSelectEvidence,
}) {
  const prefersReduced = useReducedMotion();

  const items = [];

  for (const m of missing) {
    if (items.length >= 3) break;
    items.push({
      id: `missing-${m.category}-${items.length}`,
      kind: 'missing',
      title: m.category || 'Missing project decision',
      reason: m.reason || 'Not specified in the original request.',
      evidenceId: null,
    });
  }

  for (const u of unclear) {
    if (items.length >= 4) break;
    items.push({
      id: `unclear-${u.id || u.term}`,
      kind: 'unclear',
      title: `Clarify “${u.term}”`,
      reason: u.reason || 'Term is open to interpretation.',
      evidenceId: u.id || null,
    });
  }

  const totalOpenDecisions = missing.length + unclear.length;

  // Fallback to top-priority unanswered questions if neither missing nor unclear were returned
  if (items.length === 0 && questions.length > 0) {
    const topQs = sortQuestionsByPriority(questions).slice(0, 3);
    for (const q of topQs) {
      items.push({
        id: `q-${q.id}`,
        kind: 'question',
        title: q.category || 'Open question',
        reason: q.question,
        evidenceId: null,
      });
    }
  }

  if (items.length === 0) return null;

  const headingCount = totalOpenDecisions > 0 ? totalOpenDecisions : items.length;
  const countLabel =
    headingCount === 1
      ? '1 important decision still needs clarification'
      : `${headingCount} important decisions still need clarification`;

  return (
    <motion.section
      aria-labelledby="clarify-first-heading"
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRINGS.tactile}
      className="bg-paper border border-iris/25 rounded-2xl p-5 shadow-card space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-citrus/80 text-plum flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <h2
              id="clarify-first-heading"
              className="text-sm sm:text-base font-semibold text-plum"
            >
              What should I clarify first?
            </h2>
            <p className="text-xs text-muted">{countLabel}</p>
          </div>
        </div>

        <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-canvas border border-border text-muted">
          Based on analysis
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {items.map((item) => {
          const isMissing = item.kind === 'missing';
          const isUnclear = item.kind === 'unclear';
          const Icon = isMissing ? CircleSlash : AlertTriangle;

          return (
            <div
              key={item.id}
              className={`rounded-xl border p-3.5 space-y-1.5 ${
                isMissing
                  ? 'border-missing-text/20 bg-missing-bg/45'
                  : 'border-unclear-text/20 bg-unclear-bg/45'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <p
                  className={`text-xs font-semibold flex items-center gap-1.5 ${
                    isMissing ? 'text-missing-text' : 'text-unclear-text'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{item.title}</span>
                </p>
                <span className="font-mono text-[10px] uppercase tracking-wider text-muted shrink-0">
                  {isMissing ? 'Missing' : isUnclear ? 'Unclear' : 'Open'}
                </span>
              </div>
              <p className="text-xs text-plum/85 leading-relaxed">{item.reason}</p>
              {item.evidenceId && onSelectEvidence && (
                <button
                  type="button"
                  onClick={() => onSelectEvidence(item.evidenceId)}
                  className="font-mono text-[11px] text-iris-deep underline underline-offset-2 hover:text-iris focus:outline-none focus:ring-2 focus:ring-iris rounded"
                >
                  Inspect source quote
                </button>
              )}
            </div>
          );
        })}
      </div>
    </motion.section>
  );
}
