import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Loader2, Save, X } from 'lucide-react';
import { PANEL_COLLAPSE_VARIANTS } from '../utils/motion.js';

export default function SaveProjectModal({
  isOpen,
  defaultTitle = '',
  isSaving = false,
  error = null,
  onClose,
  onSave,
}) {
  const prefersReduced = useReducedMotion();
  const [title, setTitle] = useState(defaultTitle);
  const [validationError, setValidationError] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setTitle(defaultTitle);
      setValidationError(null);
    }
  }, [isOpen, defaultTitle]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKey = (event) => {
      if (event.key === 'Escape' && !isSaving) onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isSaving, onClose]);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (isSaving) return;
    const trimmed = title.trim();
    if (!trimmed) {
      setValidationError('Please enter a project title.');
      return;
    }
    if (trimmed.length > 160) {
      setValidationError('Project title must be 160 characters or fewer.');
      return;
    }
    setValidationError(null);
    onSave?.(trimmed);
  };

  const displayError = validationError || error;

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-project-title"
        >
          <motion.button
            type="button"
            aria-label="Close save project dialog"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !isSaving && onClose?.()}
            className="fixed inset-0 bg-plum/40 backdrop-blur-[2px] cursor-default"
          />

          <motion.div
            variants={prefersReduced ? undefined : PANEL_COLLAPSE_VARIANTS}
            initial={prefersReduced ? { opacity: 0 } : 'hidden'}
            animate={prefersReduced ? { opacity: 1 } : 'visible'}
            exit={prefersReduced ? { opacity: 0 } : 'exit'}
            className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-paper shadow-elevated overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-border bg-canvas/60 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-iris-soft text-iris flex items-center justify-center">
                  <Save className="w-4 h-4" aria-hidden="true" />
                </span>
                <h2 id="save-project-title" className="text-base font-semibold text-plum">
                  Save project workspace
                </h2>
              </div>
              <button
                type="button"
                disabled={isSaving}
                onClick={onClose}
                aria-label="Close dialog"
                className="p-1.5 rounded-lg text-muted hover:text-plum hover:bg-canvas transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-iris"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <p className="text-xs text-muted leading-relaxed">
                Saves the verbatim request, verified AI analysis baseline, and your current brief,
                checklist, and questions as version <span className="font-mono text-plum">v1</span>.
              </p>

              <div className="space-y-1.5">
                <label
                  htmlFor="project-title-input"
                  className="block text-xs font-medium text-plum"
                >
                  Project title
                </label>
                <input
                  id="project-title-input"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  maxLength={160}
                  disabled={isSaving}
                  placeholder="e.g. Bakery Website Redesign"
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-canvas/40 text-sm text-plum placeholder:text-muted/75 focus:outline-none focus:border-iris focus:ring-2 focus:ring-iris/15 disabled:opacity-60"
                />
              </div>

              {displayError && (
                <div
                  role="alert"
                  className="rounded-xl border border-missing-text/25 bg-missing-bg px-3.5 py-2.5 text-xs text-missing-text leading-relaxed"
                >
                  {displayError}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-border bg-paper text-xs font-medium text-plum hover:border-iris/50 transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-iris"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-iris text-paper text-xs font-medium hover:bg-iris-deep transition-colors shadow-card disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-iris focus:ring-offset-2"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" aria-hidden="true" />
                      Save Project
                    </>
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
