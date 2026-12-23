import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Files,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  formatBriefAndQuestions,
  formatQuestionsMessage,
} from '../utils/formatters.js';
import {
  createUserQuestion,
  moveQuestionItem,
  updateQuestionField,
} from '../utils/editingState.js';
import { useCopyFeedback } from '../hooks/useCopyFeedback.js';
import { LIST_ITEM_VARIANTS, SPRINGS } from '../utils/motion.js';

const SUGGESTED_CATEGORIES = [
  'Scope/Pages',
  'Deadline',
  'Features',
  'Design',
  'Target Audience',
  'Content Ownership',
  'Budget',
  'Definition of Done',
  'General',
];

export default function QuestionsPanel({
  brief,
  checklist = [],
  questions = [],
  onChange,
  onResetToBaseline,
  hasBaselineChanges = false,
}) {
  const [editingId, setEditingId] = useState(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const prefersReduced = useReducedMotion();
  const { copiedTarget, copyError, triggerCopy } = useCopyFeedback();

  const handleFieldChange = (id, field, value) => {
    onChange(
      questions.map((q) => (q.id === id ? updateQuestionField(q, field, value) : q))
    );
  };

  const handlePriorityChange = (id, rawValue) => {
    const parsed = parseInt(rawValue, 10);
    const priority = Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
    onChange(
      questions.map((q) => (q.id === id ? updateQuestionField(q, 'priority', priority) : q))
    );
  };

  const handleMove = (index, direction) => {
    onChange(moveQuestionItem(questions, index, direction));
  };

  const handleAddQuestion = () => {
    const nextPriority = questions.length + 1;
    const newQ = createUserQuestion(nextPriority, 'Scope/Pages');
    onChange([...questions, newQ]);
    setEditingId(newQ.id);
  };

  const handleDeleteQuestion = (id) => {
    onChange(questions.filter((q) => q.id !== id));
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

  return (
    <section className="bg-paper border border-border rounded-2xl shadow-card overflow-hidden">
      <div className="px-5 py-3.5 border-b border-border bg-canvas/55 flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-plum">
          Prioritised Client Questions
        </span>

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
            onClick={handleAddQuestion}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border bg-paper text-plum border-border hover:border-iris/50 hover:bg-iris-soft/50 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
          >
            <Plus className="w-3.5 h-3.5 text-iris" aria-hidden="true" />
            Add question
          </button>

          <button
            type="button"
            onClick={() => triggerCopy('questions', formatQuestionsMessage(questions))}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors focus:outline-none focus:ring-2 focus:ring-iris ${
              copiedTarget === 'questions'
                ? 'bg-confirmed-bg text-confirmed-text border-confirmed-text/30'
                : 'bg-paper text-plum border-border hover:border-iris/60'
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
              triggerCopy('all', formatBriefAndQuestions(brief, questions, checklist))
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors focus:outline-none focus:ring-2 focus:ring-iris ${
              copiedTarget === 'all'
                ? 'bg-confirmed-bg text-confirmed-text border-confirmed-text/30'
                : 'bg-iris text-paper border-iris hover:bg-iris-deep'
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
          <span>Restore the original AI questions? Your edits and ordering will be replaced.</span>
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
              Restore Questions
            </button>
          </div>
        </div>
      )}

      {questions.length === 0 ? (
        <div className="px-5 py-6 space-y-2 text-center">
          <p className="text-sm text-muted">No clarification questions generated.</p>
          <button
            type="button"
            onClick={handleAddQuestion}
            className="inline-flex items-center gap-1 text-xs font-medium text-iris hover:text-iris-deep"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add a question for your client
          </button>
        </div>
      ) : (
        <>
          <div className="px-5 py-2.5 border-b border-border/70 bg-canvas/35 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
            <div className="flex flex-wrap items-center gap-1.5">
              {Array.from(
                new Set(questions.map((q) => q.category || 'General'))
              ).map((cat) => (
                <span
                  key={cat}
                  className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-paper border border-border text-plum/85"
                >
                  {cat}
                </span>
              ))}
            </div>
            <span>Top-priority questions (P1) help prevent scope rework.</span>
          </div>
          <ol className="divide-y divide-border">
          <AnimatePresence initial={false}>
            {questions.map((item, index) => {
              const isEditingItem = editingId === item.id;
              const isTopPriority = item.priority === 1 || index === 0;

              return (
                <motion.li
                  key={item.id}
                  layout={!prefersReduced}
                  variants={prefersReduced ? undefined : LIST_ITEM_VARIANTS}
                  initial={prefersReduced ? { opacity: 0 } : 'hidden'}
                  animate={prefersReduced ? { opacity: 1 } : 'visible'}
                  exit={prefersReduced ? { opacity: 0 } : 'exit'}
                  transition={SPRINGS.layout}
                  className="px-5 py-4 flex items-start gap-3"
                >
                  <motion.span
                    layout={!prefersReduced}
                    transition={SPRINGS.snappy}
                    className={`font-mono text-xs font-medium shrink-0 w-7 h-7 rounded-lg flex items-center justify-center tabular-nums transition-colors ${
                      isTopPriority
                        ? 'bg-citrus/80 text-plum'
                        : 'bg-canvas text-muted border border-border'
                    }`}
                  >
                    {String(index + 1).padStart(2, '0')}
                  </motion.span>

                <div className="flex-1 min-w-0 space-y-2">
                  {isEditingItem ? (
                    <div className="space-y-2.5">
                      <textarea
                        rows={2}
                        value={item.question}
                        onChange={(event) =>
                          handleFieldChange(item.id, 'question', event.target.value)
                        }
                        placeholder="Write a concise clarification question..."
                        aria-label={`Edit question ${index + 1}`}
                        className="w-full px-3 py-2 rounded-lg border border-border bg-canvas/45 text-sm text-plum focus:outline-none focus:border-iris focus:ring-2 focus:ring-iris/15 resize-y"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="flex items-center gap-1.5 text-xs text-muted">
                            <span>Category</span>
                            <input
                              type="text"
                              list={`q-cat-list-${item.id}`}
                              value={item.category}
                              onChange={(event) =>
                                handleFieldChange(item.id, 'category', event.target.value)
                              }
                              className="w-36 px-2 py-1 rounded-md border border-border bg-paper text-xs text-plum focus:outline-none focus:border-iris"
                            />
                            <datalist id={`q-cat-list-${item.id}`}>
                              {SUGGESTED_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat} />
                              ))}
                            </datalist>
                          </label>

                          <label className="flex items-center gap-1.5 text-xs text-muted">
                            <span>Priority</span>
                            <input
                              type="number"
                              min={1}
                              value={item.priority}
                              onChange={(event) =>
                                handlePriorityChange(item.id, event.target.value)
                              }
                              className="w-16 px-2 py-1 rounded-md border border-border bg-paper text-xs text-plum focus:outline-none focus:border-iris"
                            />
                          </label>
                        </div>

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
                      <p className="text-sm text-plum leading-relaxed">
                        {item.question || (
                          <span className="italic text-muted">Untitled question</span>
                        )}
                      </p>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-block font-mono text-[10px] uppercase tracking-wider text-muted bg-canvas border border-border rounded-md px-2 py-0.5">
                          {item.category || 'General'}
                        </span>
                        <span
                          className={`inline-block font-mono text-[10px] uppercase tracking-wider rounded-md px-2 py-0.5 ${
                            isTopPriority
                              ? 'bg-citrus/60 text-plum font-medium'
                              : 'text-muted bg-canvas border border-border'
                          }`}
                        >
                          P{item.priority}
                        </span>
                        {item.sourceType === 'user_added' && (
                          <span className="inline-block font-mono text-[10px] uppercase tracking-wider text-iris-deep bg-iris-soft border border-iris/20 rounded-md px-2 py-0.5">
                            User-added
                          </span>
                        )}
                        {item.sourceType === 'user_edited' && (
                          <span className="inline-block font-mono text-[10px] uppercase tracking-wider text-unclear-text bg-unclear-bg border border-unclear-text/20 rounded-md px-2 py-0.5">
                            User-edited
                          </span>
                        )}

                        <div className="flex items-center gap-1 ml-auto">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => handleMove(index, -1)}
                            aria-label={`Move question ${index + 1} up`}
                            className="p-1.5 rounded-md text-muted hover:text-plum hover:bg-canvas transition-colors disabled:opacity-30 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-iris"
                          >
                            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={index === questions.length - 1}
                            onClick={() => handleMove(index, 1)}
                            aria-label={`Move question ${index + 1} down`}
                            className="p-1.5 rounded-md text-muted hover:text-plum hover:bg-canvas transition-colors disabled:opacity-30 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-iris"
                          >
                            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(item.id)}
                            aria-label={`Edit question ${index + 1}`}
                            className="p-1.5 rounded-md text-muted hover:text-plum hover:bg-canvas transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteQuestion(item.id)}
                            aria-label={`Delete question ${index + 1}`}
                            className="p-1.5 rounded-md text-muted hover:text-missing-text hover:bg-missing-bg/60 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ol>
        </>
      )}
    </section>
  );
}
