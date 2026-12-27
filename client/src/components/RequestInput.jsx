import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ClipboardPaste,
  Languages,
  Loader2,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { PANEL_COLLAPSE_VARIANTS, SPRINGS, usePointerCapability } from '../utils/motion.js';
import {
  INPUT_LANGUAGE_OPTIONS,
  OUTPUT_LANGUAGE_OPTIONS,
} from '../utils/languageLabels.js';
import ClarityCompanion from './ClarityCompanion.jsx';

const SAMPLE_PRESETS = [
  'Build a modern website quickly.',
  'We need a simple mobile app for our gym members by next month, nothing too fancy.',
  'Redesign our old dashboard so it looks fresh and loads faster.',
];

const MINI_STEPS = [
  { num: '1', label: 'Paste request' },
  { num: '2', label: 'Verify evidence & gaps' },
  { num: '3', label: 'Edit & export brief' },
];

const PROCESSING_STEPS = [
  'Preserving the original request verbatim',
  'Analysing wording and requirements',
  'Matching relevant source quotations',
  'Preparing the reviewable brief',
];

export default function RequestInput({
  value,
  onChange,
  sourceLanguage = 'auto',
  onSourceLanguageChange,
  outputLanguage = 'en',
  onOutputLanguageChange,
  onSubmit,
  isLoading = false,
  error = null,
  clariVisible = true,
  onDismissClari,
  onReopenClari,
}) {
  const [pasteNotice, setPasteNotice] = useState(null);
  const [isFocused, setIsFocused] = useState(false);
  const prefersReduced = useReducedMotion();
  const { isTouch } = usePointerCapability();
  const trimmedLength = value.trim().length;
  const tooShort = value.length > 0 && trimmedLength < 5;
  const tooLong = value.length > 5000;
  const canSubmit = trimmedLength >= 5 && !tooLong && !isLoading;

  const handleSubmit = (event) => {
    event.preventDefault();
    if (canSubmit) {
      onSubmit();
    }
  };

  const handlePaste = async () => {
    setPasteNotice(null);
    if (!navigator?.clipboard?.readText) {
      setPasteNotice('Paste directly into the box using Ctrl+V or Cmd+V.');
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        onChange(text);
      } else {
        setPasteNotice('Your clipboard is empty.');
      }
    } catch {
      setPasteNotice('Clipboard access blocked. Paste directly using Ctrl+V or Cmd+V.');
    }
  };

  const handleClear = () => {
    setPasteNotice(null);
    onChange('');
  };

  return (
    <section className="max-w-3xl mx-auto py-8 sm:py-14 space-y-8">
      <div className="space-y-4">
        <p className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-iris font-medium">
          <span className="w-2 h-2 rounded-full bg-citrus border border-plum/20" aria-hidden="true" />
          New Request Review
        </p>
        <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-plum leading-[1.12]">
          Paste a client request to clarify before you commit.
        </h1>
        <p className="text-sm sm:text-base text-muted leading-relaxed">
          Infera preserves the exact wording, separates verified facts from vague language, and
          prepares an editable project brief and client questions.
        </p>

        {/* Compact 3-step strip */}
        <ol className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-muted">
          {MINI_STEPS.map((step) => (
            <li key={step.num} className="inline-flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-iris-soft text-iris-deep font-mono text-[11px] font-medium flex items-center justify-center">
                {step.num}
              </span>
              <span>{step.label}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* Contextual tip from Clari — positioned cleanly above the form */}
      <ClarityCompanion
        variant="compact"
        title="Clari · Tip"
        visible={clariVisible}
        onDismiss={onDismissClari}
        onReopen={onReopenClari}
        message="Keep the client’s exact words—even vague ones. Infera only highlights quotes it can verify verbatim, and flags gaps for you to decide."
      />

      <form onSubmit={handleSubmit} className="space-y-5">
        <motion.div
          animate={
            prefersReduced
              ? undefined
              : {
                  y: isFocused ? -2 : 0,
                  scale: isFocused ? 1.003 : 1,
                }
          }
          transition={SPRINGS.tactile}
          className={`bg-paper border rounded-2xl overflow-hidden transition-shadow ${
            isFocused
              ? 'border-iris ring-2 ring-iris/15 shadow-elevated'
              : 'border-border shadow-card'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-b border-border bg-canvas/60">
            <label
              htmlFor="client-request-input"
              className="font-mono text-[11px] uppercase tracking-wider text-plum font-medium"
            >
              Raw Client Request
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isLoading}
                onClick={handlePaste}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-plum bg-paper border border-border hover:border-iris/50 hover:bg-iris-soft/50 transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-iris"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-iris" aria-hidden="true" />
                Paste
              </button>

              {value.length > 0 && (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleClear}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-muted bg-paper border border-border hover:text-missing-text hover:border-missing-text/40 transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-iris"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Clear
                </button>
              )}

              <span
                className={`font-mono text-[11px] tabular-nums ${
                  tooLong ? 'text-missing-text font-medium' : 'text-muted'
                }`}
              >
                {value.length} / 5000
              </span>
            </div>
          </div>

          <textarea
            id="client-request-input"
            rows={8}
            value={value}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            onChange={(event) => {
              if (pasteNotice) setPasteNotice(null);
              onChange(event.target.value);
            }}
            disabled={isLoading}
            placeholder="Paste an email, Slack message, or discovery note from your client..."
            aria-describedby="request-length-hint"
            className="w-full p-5 bg-paper text-plum text-base leading-relaxed placeholder:text-muted/80 focus:outline-none resize-y min-h-[200px] disabled:opacity-60"
          />

          <div
            id="request-length-hint"
            className="px-5 py-2.5 border-t border-border/70 bg-canvas/35 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <span className={tooShort || tooLong ? 'text-missing-text font-medium' : 'text-muted'}>
              {tooLong
                ? 'Please shorten the request to 5,000 characters or fewer.'
                : tooShort
                ? 'Enter at least 5 meaningful characters to analyse.'
                : 'Minimum 5 characters · maximum 5,000 characters. Original whitespace is preserved.'}
            </span>
          </div>
        </motion.div>

        <div className="bg-paper border border-border rounded-2xl px-4 sm:px-5 py-3.5 shadow-card flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium text-plum">
            <Languages className="w-4 h-4 text-iris shrink-0" aria-hidden="true" />
            <span>Language settings</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:w-auto w-full">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
                Input language
              </span>
              <select
                value={sourceLanguage}
                disabled={isLoading}
                onChange={(event) => onSourceLanguageChange?.(event.target.value)}
                aria-label="Input language"
                className="min-w-[150px] px-3 py-1.5 rounded-lg border border-border bg-canvas/45 text-xs font-medium text-plum focus:outline-none focus:border-iris focus:ring-2 focus:ring-iris/15 disabled:opacity-60"
              >
                {INPUT_LANGUAGE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
                Output language
              </span>
              <select
                value={outputLanguage}
                disabled={isLoading}
                onChange={(event) => onOutputLanguageChange?.(event.target.value)}
                aria-label="Output language"
                className="min-w-[150px] px-3 py-1.5 rounded-lg border border-border bg-canvas/45 text-xs font-medium text-plum focus:outline-none focus:border-iris focus:ring-2 focus:ring-iris/15 disabled:opacity-60"
              >
                {OUTPUT_LANGUAGE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {pasteNotice && (
          <p role="status" className="text-xs text-muted px-1">
            {pasteNotice}
          </p>
        )}

        <div className="space-y-2.5">
          <p className="font-mono text-[11px] uppercase tracking-wider text-muted">
            Try a sample request
          </p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_PRESETS.map((preset) => (
              <motion.button
                key={preset}
                type="button"
                disabled={isLoading}
                onClick={() => onChange(preset)}
                whileHover={!prefersReduced && !isTouch ? { y: -1 } : undefined}
                whileTap={prefersReduced ? undefined : { scale: 0.985 }}
                transition={SPRINGS.snappy}
                className="text-left text-xs sm:text-[13px] leading-snug text-plum bg-paper border border-border rounded-lg px-3.5 py-2 hover:border-iris/50 hover:bg-iris-soft/50 transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-iris"
              >
                &ldquo;{preset}&rdquo;
              </motion.button>
            ))}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="bg-missing-bg border border-missing-text/25 text-missing-text rounded-xl px-4 py-3 text-sm leading-relaxed flex flex-wrap items-center justify-between gap-3"
          >
            <span>{error}</span>
            {canSubmit && (
              <button
                type="button"
                onClick={onSubmit}
                className="px-3 py-1.5 rounded-lg border border-missing-text/35 bg-paper text-xs font-medium text-missing-text hover:bg-missing-bg/50 transition-colors shrink-0 focus:outline-none focus:ring-2 focus:ring-iris"
              >
                Try Again
              </button>
            )}
          </div>
        )}

        <AnimatePresence initial={false}>
          {isLoading && (
            <motion.div
              key="loading-status"
              role="status"
              aria-live="polite"
              variants={prefersReduced ? undefined : PANEL_COLLAPSE_VARIANTS}
              initial={prefersReduced ? { opacity: 0 } : 'hidden'}
              animate={prefersReduced ? { opacity: 1 } : 'visible'}
              exit={prefersReduced ? { opacity: 0 } : 'exit'}
              className="bg-paper border border-iris/25 rounded-2xl p-5 shadow-card space-y-3"
            >
              <div className="flex items-center gap-2.5 text-sm font-medium text-plum">
                <Loader2 className="w-4 h-4 text-iris animate-spin shrink-0" aria-hidden="true" />
                <span>Preparing your clarification workspace&hellip;</span>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-muted">
                {PROCESSING_STEPS.map((label) => (
                  <li
                    key={label}
                    className="flex items-center gap-2 rounded-lg bg-canvas/70 border border-border/70 px-3 py-2"
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-iris animate-pulse shrink-0"
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted">
                Your original wording is kept intact. This usually takes a few seconds.
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-t border-border">
          <p className="flex items-start gap-2 text-xs text-muted leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-coral shrink-0 mt-0.5" aria-hidden="true" />
            <span>Do not paste client passwords, API keys, or sensitive personal data.</span>
          </p>

          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-iris text-paper text-sm font-medium hover:bg-iris-deep transition-colors shadow-card disabled:opacity-50 disabled:cursor-not-allowed shrink-0 focus:outline-none focus:ring-2 focus:ring-iris focus:ring-offset-2"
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
