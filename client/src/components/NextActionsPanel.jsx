import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Files } from 'lucide-react';
import {
  copyToClipboard,
  formatBriefAndQuestions,
  formatQuestionsMessage,
  sortQuestionsByPriority,
} from '../utils/formatters.js';

export default function NextActionsPanel({
  brief,
  checklist = [],
  clientQuestions = [],
  onSelectEvidence,
}) {
  const [checkedIds, setCheckedIds] = useState({});
  const [copiedTarget, setCopiedTarget] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => {
    setCheckedIds({});
  }, [checklist]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const sortedQuestions = useMemo(
    () => sortQuestionsByPriority(clientQuestions),
    [clientQuestions]
  );

  const completedCount = checklist.filter((item) => Boolean(checkedIds[item.id])).length;

  const toggleItem = (id) => {
    setCheckedIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const triggerCopy = async (target, text) => {
    try {
      await copyToClipboard(text);
      setCopiedTarget(target);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopiedTarget(null), 2000);
    } catch {
      setCopiedTarget(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Deliverables Checklist */}
      <section className="bg-paper border border-border rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border bg-canvas/40 flex items-center justify-between gap-3">
          <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-forest">
            Deliverables Checklist
          </span>
          <span className="font-mono text-[11px] text-muted">
            {completedCount} / {checklist.length} done
          </span>
        </div>

        {checklist.length === 0 ? (
          <p className="px-5 py-5 text-sm text-muted">No checklist items generated.</p>
        ) : (
          <ul className="divide-y divide-border">
            {checklist.map((item) => {
              const isChecked = Boolean(checkedIds[item.id]);
              const isConfirmed = item.status === 'confirmed';
              const isDowngraded = item.provenanceStatus === 'unverified_downgraded';
              const linkedConfirmedId = item.linkedConfirmedIds?.[0] || null;

              return (
                <li key={item.id}>
                  <div className="flex items-start gap-3 px-5 py-3.5 hover:bg-canvas/40 transition-colors">
                    <input
                      id={`chk-${item.id}`}
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleItem(item.id)}
                      className="mt-1 h-4 w-4 rounded border-border accent-forest shrink-0 cursor-pointer"
                    />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                        <label
                          htmlFor={`chk-${item.id}`}
                          className={`text-sm leading-relaxed cursor-pointer transition-colors ${
                            isChecked ? 'line-through text-muted' : 'text-ink'
                          }`}
                        >
                          {item.task}
                        </label>
                        <span
                          className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded shrink-0 self-start ${
                            isConfirmed
                              ? 'bg-confirmed-bg text-confirmed-text'
                              : isDowngraded
                              ? 'bg-missing-bg text-missing-text'
                              : 'bg-unclear-bg text-unclear-text'
                          }`}
                        >
                          {isConfirmed
                            ? 'Confirmed · quote-backed'
                            : isDowngraded
                            ? 'Needs clarification · unverified'
                            : 'Needs clarification'}
                        </span>
                      </div>

                      {isConfirmed && linkedConfirmedId && onSelectEvidence && (
                        <button
                          type="button"
                          onClick={() => onSelectEvidence(linkedConfirmedId)}
                          className="font-mono text-[11px] text-confirmed-text underline underline-offset-2 hover:brightness-90 focus:outline-none focus:ring-2 focus:ring-forest rounded"
                        >
                          View supporting quote
                        </button>
                      )}

                      {isDowngraded && (
                        <p className="text-xs text-muted leading-relaxed">
                          AI marked this confirmed, but supporting evidence could not be verified
                          verbatim. Review before committing.
                        </p>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Prioritised Client Questions */}
      <section className="bg-paper border border-border rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border bg-canvas/40 flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-forest">
            Prioritised Client Questions
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => triggerCopy('questions', formatQuestionsMessage(sortedQuestions))}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                copiedTarget === 'questions'
                  ? 'bg-confirmed-bg text-confirmed-text border-confirmed-text/30'
                  : 'bg-paper text-ink border-border hover:border-forest/60'
              }`}
            >
              {copiedTarget === 'questions' ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy Questions
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                triggerCopy('all', formatBriefAndQuestions(brief, sortedQuestions))
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                copiedTarget === 'all'
                  ? 'bg-confirmed-bg text-confirmed-text border-confirmed-text/30'
                  : 'bg-forest text-paper border-forest hover:bg-forest/90'
              }`}
            >
              {copiedTarget === 'all' ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Copied!
                </>
              ) : (
                <>
                  <Files className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy All
                </>
              )}
            </button>
          </div>
        </div>

        {sortedQuestions.length === 0 ? (
          <p className="px-5 py-5 text-sm text-muted">No clarification questions generated.</p>
        ) : (
          <ol className="divide-y divide-border">
            {sortedQuestions.map((item, index) => (
              <li
                key={`${item.priority}-${index}`}
                className="px-5 py-4 flex items-start gap-4"
              >
                <span className="font-mono text-xs font-medium text-terracotta pt-0.5 shrink-0">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <p className="text-sm text-ink leading-relaxed">{item.question}</p>
                  <span className="inline-block font-mono text-[10px] uppercase tracking-wider text-muted bg-canvas border border-border rounded px-2 py-0.5">
                    {item.category}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
