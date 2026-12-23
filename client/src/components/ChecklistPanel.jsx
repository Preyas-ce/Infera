import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Copy, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { formatChecklistMarkdown } from '../utils/formatters.js';
import {
  createUserChecklistItem,
  updateChecklistStatus,
  updateChecklistTaskText,
} from '../utils/editingState.js';
import { useCopyFeedback } from '../hooks/useCopyFeedback.js';
import { LIST_ITEM_VARIANTS, SPRINGS } from '../utils/motion.js';

export default function ChecklistPanel({
  checklist = [],
  onChange,
  onResetToBaseline,
  onSelectEvidence,
  hasBaselineChanges = false,
}) {
  const [editingId, setEditingId] = useState(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const prefersReduced = useReducedMotion();
  const { copiedTarget, copyError, triggerCopy } = useCopyFeedback();

  const completedCount = checklist.filter((item) => Boolean(item.completed)).length;

  const handleToggleCompleted = (id) => {
    onChange(
      checklist.map((item) =>
        item.id === id ? { ...item, completed: !item.completed } : item
      )
    );
  };

  const handleTaskChange = (id, nextTask) => {
    onChange(
      checklist.map((item) =>
        item.id === id ? updateChecklistTaskText(item, nextTask) : item
      )
    );
  };

  const handleStatusChange = (id, nextStatus) => {
    onChange(
      checklist.map((item) =>
        item.id === id ? updateChecklistStatus(item, nextStatus) : item
      )
    );
  };

  const handleAddItem = () => {
    const newItem = createUserChecklistItem('');
    onChange([...checklist, newItem]);
    setEditingId(newItem.id);
  };

  const handleDeleteItem = (id) => {
    onChange(checklist.filter((item) => item.id !== id));
    if (editingId === id) setEditingId(null);
  };

  const handleRequestReset = () => {
    if (hasBaselineChanges) {
      setConfirmingReset(true);
    } else {
      onResetToBaseline?.();
    }
  };

  const handleConfirmReset = () => {
    setEditingId(null);
    setConfirmingReset(false);
    onResetToBaseline?.();
  };

  const getStatusBadgeClasses = (item) => {
    if (item.status === 'confirmed') {
      return item.provenanceStatus === 'evidence_backed'
        ? 'bg-confirmed-bg text-confirmed-text border-confirmed-text/20'
        : 'bg-iris-soft text-iris-deep border-iris/20';
    }
    if (item.provenanceStatus === 'unverified_downgraded') {
      return 'bg-missing-bg text-missing-text border-missing-text/20';
    }
    return 'bg-unclear-bg text-unclear-text border-unclear-text/20';
  };

  const getStatusLabel = (item) => {
    if (item.status === 'confirmed') {
      if (item.provenanceStatus === 'evidence_backed') return 'Confirmed · quote-backed';
      if (item.provenanceStatus === 'user_edited') return 'Confirmed · user-edited';
      return 'Confirmed · user-reviewed';
    }
    if (item.provenanceStatus === 'unverified_downgraded') {
      return 'Needs clarification · unverified';
    }
    if (item.sourceType === 'user_added') return 'Needs clarification · user-added';
    if (item.sourceType === 'user_edited') return 'Needs clarification · user-edited';
    return 'Needs clarification';
  };

  return (
    <section className="bg-paper border border-border rounded-2xl shadow-card overflow-hidden">
      <div className="px-5 py-3.5 border-b border-border bg-canvas/55 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-plum">
            Deliverables Checklist
          </span>
          <span className="font-mono text-[11px] text-muted tabular-nums">
            {completedCount} / {checklist.length} done
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasBaselineChanges && (
            <button
              type="button"
              onClick={handleRequestReset}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border bg-paper text-muted border-border hover:text-plum hover:border-iris/50 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset
            </button>
          )}

          <button
            type="button"
            onClick={handleAddItem}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border bg-paper text-plum border-border hover:border-iris/50 hover:bg-iris-soft/50 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
          >
            <Plus className="w-3.5 h-3.5 text-iris" aria-hidden="true" />
            Add task
          </button>

          <button
            type="button"
            onClick={() => triggerCopy('checklist', formatChecklistMarkdown(checklist))}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors focus:outline-none focus:ring-2 focus:ring-iris ${
              copiedTarget === 'checklist'
                ? 'bg-confirmed-bg text-confirmed-text border-confirmed-text/30'
                : 'bg-paper text-plum border-border hover:border-iris/60'
            }`}
          >
            {copiedTarget === 'checklist' ? (
              <>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                Copy
              </>
            )}
          </button>
        </div>
      </div>

      {copyError && (
        <div
          role="alert"
          className="px-5 py-2.5 bg-missing-bg border-b border-missing-text/20 text-xs text-missing-text"
        >
          {copyError}
        </div>
      )}

      {confirmingReset && (
        <div
          role="alert"
          className="px-5 py-3 bg-unclear-bg/70 border-b border-unclear-text/25 flex flex-wrap items-center justify-between gap-3 text-xs text-plum"
        >
          <span>Restore the original AI checklist? Your task edits and checkmarks will be reset.</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmingReset(false)}
              className="px-2.5 py-1 rounded-md border border-border bg-paper text-plum hover:border-iris/50"
            >
              Keep Edits
            </button>
            <button
              type="button"
              onClick={handleConfirmReset}
              className="px-2.5 py-1 rounded-md border border-missing-text/40 bg-missing-bg text-missing-text font-medium hover:brightness-95"
            >
              Restore Checklist
            </button>
          </div>
        </div>
      )}

      {checklist.length === 0 ? (
        <div className="px-5 py-6 space-y-2 text-center">
          <p className="text-sm text-muted">No checklist tasks yet.</p>
          <button
            type="button"
            onClick={handleAddItem}
            className="inline-flex items-center gap-1 text-xs font-medium text-iris hover:text-iris-deep"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add your first task
          </button>
        </div>
      ) : (
        <>
          <div className="px-5 py-2 border-b border-border/70 bg-canvas/35 text-[11px] text-muted">
            Checking a task complete tracks your workflow—it does not verify the underlying requirement.
          </div>
          <ul className="divide-y divide-border">
          <AnimatePresence initial={false}>
            {checklist.map((item) => {
              const isEditingItem = editingId === item.id;
              const linkedConfirmedId = item.linkedConfirmedIds?.[0] || null;
              const isDowngraded = item.provenanceStatus === 'unverified_downgraded';

              return (
                <motion.li
                  key={item.id}
                  layout={!prefersReduced}
                  variants={prefersReduced ? undefined : LIST_ITEM_VARIANTS}
                  initial={prefersReduced ? { opacity: 0 } : 'hidden'}
                  animate={prefersReduced ? { opacity: 1 } : 'visible'}
                  exit={prefersReduced ? { opacity: 0 } : 'exit'}
                  transition={SPRINGS.layout}
                  className="px-5 py-3.5 hover:bg-canvas/35 transition-colors"
                >
                <div className="flex items-start gap-3">
                  <input
                    id={`chk-${item.id}`}
                    type="checkbox"
                    checked={Boolean(item.completed)}
                    onChange={() => handleToggleCompleted(item.id)}
                    aria-label={`Mark "${item.task || 'task'}" complete`}
                    className="check-pop mt-1 h-4 w-4 rounded border-border accent-iris shrink-0 cursor-pointer"
                  />

                  <div className="flex-1 min-w-0 space-y-2">
                    {isEditingItem ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={item.task}
                          onChange={(event) => handleTaskChange(item.id, event.target.value)}
                          placeholder="Describe the task..."
                          aria-label="Edit checklist task"
                          className="w-full px-3 py-1.5 rounded-lg border border-border bg-canvas/45 text-sm text-plum focus:outline-none focus:border-iris focus:ring-2 focus:ring-iris/15"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-xs text-muted">
                            <span>Requirement status:</span>
                            <select
                              value={item.status}
                              onChange={(event) => handleStatusChange(item.id, event.target.value)}
                              className="px-2 py-1 rounded-md border border-border bg-paper text-xs text-plum focus:outline-none focus:border-iris"
                            >
                              <option value="needs_clarification">Needs clarification</option>
                              <option value="confirmed">Confirmed (user-reviewed)</option>
                            </select>
                          </label>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-iris text-paper text-xs font-medium hover:bg-iris-deep"
                          >
                            <Check className="w-3 h-3" aria-hidden="true" />
                            Done
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                          <label
                            htmlFor={`chk-${item.id}`}
                            className={`text-sm leading-relaxed cursor-pointer transition-colors ${
                              item.completed ? 'line-through text-muted' : 'text-plum'
                            }`}
                          >
                            {item.task || <span className="italic text-muted">Untitled task</span>}
                          </label>
                          <span
                            className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md border shrink-0 self-start ${getStatusBadgeClasses(
                              item
                            )}`}
                          >
                            {getStatusLabel(item)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          {item.status === 'confirmed' &&
                            item.provenanceStatus === 'evidence_backed' &&
                            linkedConfirmedId &&
                            onSelectEvidence && (
                              <button
                                type="button"
                                onClick={() => onSelectEvidence(linkedConfirmedId)}
                                className="font-mono text-[11px] text-confirmed-text underline underline-offset-2 hover:brightness-90 focus:outline-none focus:ring-2 focus:ring-iris rounded"
                              >
                                View supporting quote
                              </button>
                            )}

                          {isDowngraded && (
                            <span className="text-xs text-muted">
                              Downgraded: supporting quote could not be verified verbatim.
                            </span>
                          )}

                          <div className="flex items-center gap-1.5 ml-auto">
                            <button
                              type="button"
                              onClick={() => setEditingId(item.id)}
                              aria-label={`Edit task "${item.task}"`}
                              className="p-1.5 rounded-md text-muted hover:text-plum hover:bg-canvas transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item.id)}
                              aria-label={`Delete task "${item.task}"`}
                              className="p-1.5 rounded-md text-muted hover:text-missing-text hover:bg-missing-bg/60 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
        </>
      )}
    </section>
  );
}
