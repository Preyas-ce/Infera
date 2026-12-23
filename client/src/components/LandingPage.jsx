import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ChevronDown,
  ClipboardList,
  FileSearch,
  MessageSquareText,
} from 'lucide-react';
import ClarityEngine3D from './ClarityEngine3D.jsx';
import ScrollStorytelling from './ScrollStorytelling.jsx';
import ClarityCompanion from './ClarityCompanion.jsx';
import {
  HERO_CONTAINER_VARIANTS,
  HERO_ITEM_VARIANTS,
  SPRINGS,
  VIEWPORT_ONCE,
  usePointerCapability,
} from '../utils/motion.js';

const STEPS = [
  {
    number: '01',
    icon: MessageSquareText,
    title: 'Paste the request',
    description:
      'Drop in a raw email, Slack thread, or discovery note. Infera preserves every character verbatim.',
    extra:
      'No formatting or rewriting needed. Original whitespace stays intact so exact quotes always map cleanly back to the source.',
  },
  {
    number: '02',
    icon: FileSearch,
    title: 'Review evidence and gaps',
    description:
      'See confirmed facts tied to exact source quotes, vague wording flagged, and missing decisions surfaced.',
    extra:
      'Infera separates what the client literally said from AI interpretation—so you spot assumptions before quoting or building.',
  },
  {
    number: '03',
    icon: ClipboardList,
    title: 'Prepare your project brief',
    description:
      'Edit the brief, adjust the checklist, refine prioritised client questions, and copy or export when ready.',
    extra:
      'Download a complete Markdown brief or print a clean PDF straight from your browser before committing to scope.',
  },
];

export default function LandingPage({
  onStartReview,
  clariVisible = true,
  onDismissClari,
  onReopenClari,
}) {
  const prefersReduced = useReducedMotion();
  const { isTouch } = usePointerCapability();
  const allowHoverLift = !prefersReduced && !isTouch;

  const [hoveredStep, setHoveredStep] = useState(null);
  const [focusedStep, setFocusedStep] = useState(null);
  const [expandedSteps, setExpandedSteps] = useState({});

  const isStepActive = (num) =>
    hoveredStep === num || focusedStep === num || Boolean(expandedSteps[num]);

  const toggleStep = (num) => {
    setExpandedSteps((prev) => ({ ...prev, [num]: !prev[num] }));
  };

  return (
    <div className="py-10 sm:py-16 lg:py-20 space-y-20 sm:space-y-24">
      {/* Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        <motion.div
          variants={prefersReduced ? undefined : HERO_CONTAINER_VARIANTS}
          initial={prefersReduced ? false : 'hidden'}
          animate="visible"
          className="lg:col-span-6 space-y-6"
        >
          <motion.p
            variants={prefersReduced ? undefined : HERO_ITEM_VARIANTS}
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-paper border border-border text-xs font-medium text-plum shadow-card"
          >
            <span className="w-2 h-2 rounded-full bg-citrus border border-plum/20" aria-hidden="true" />
            AI suggests. Evidence supports. Humans decide.
          </motion.p>

          <motion.h1
            variants={prefersReduced ? undefined : HERO_ITEM_VARIANTS}
            className="text-4xl sm:text-5xl font-semibold tracking-tight text-plum leading-[1.08]"
          >
            Make every project request{' '}
            <span className="relative inline-block">
              <span className="relative z-10">make sense.</span>
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-1 h-3 bg-citrus/75 -z-0 rounded-sm"
              />
            </span>
          </motion.h1>

          <motion.p
            variants={prefersReduced ? undefined : HERO_ITEM_VARIANTS}
            className="text-base sm:text-lg text-muted leading-relaxed max-w-xl"
          >
            Built for freelancers, independent developers, and small teams. Paste a rough client
            note and receive a quote-linked brief, a deliverables checklist, and prioritised
            questions before you commit.
          </motion.p>

          <motion.div
            variants={prefersReduced ? undefined : HERO_ITEM_VARIANTS}
            className="flex flex-wrap items-center gap-3 pt-2"
          >
            <motion.button
              type="button"
              onClick={onStartReview}
              whileHover={allowHoverLift ? { y: -1 } : undefined}
              whileTap={prefersReduced ? undefined : { scale: 0.985 }}
              transition={SPRINGS.snappy}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-iris text-paper text-sm sm:text-base font-medium hover:bg-iris-deep transition-colors shadow-card focus:outline-none focus:ring-2 focus:ring-iris focus:ring-offset-2"
            >
              Review a project request
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </motion.button>
            <a
              href="#how-it-works"
              className="inline-flex items-center justify-center px-4 py-3 rounded-lg text-sm font-medium text-plum hover:bg-iris-soft/70 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
            >
              See how it works
            </a>
          </motion.div>

          {/* Clari — friendly 3D companion below primary CTA so headline/CTA stay the focus */}
          <motion.div
            variants={prefersReduced ? undefined : HERO_ITEM_VARIANTS}
            className="pt-2"
          >
            <ClarityCompanion
              variant="hero"
              title="Clari"
              visible={clariVisible}
              onDismiss={onDismissClari}
              onReopen={onReopenClari}
              message="Hi, I’m Clari. Infera helps you turn informal client notes into reviewable briefs—keeping exact quotes separate from AI suggestions."
            />
          </motion.div>
        </motion.div>

        {/* The Clarity Engine — interactive 3D preview (strictly static sample content) */}
        <div className="lg:col-span-6">
          <ClarityEngine3D />
        </div>
      </section>

      {/* Scroll-driven 3D Storytelling */}
      <ScrollStorytelling />

      {/* How it works */}
      <section id="how-it-works" className="space-y-8 scroll-mt-24">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <p className="font-mono text-xs uppercase tracking-wider text-iris font-medium">
              How it works
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-plum">
              From informal message to reviewable plan in three steps.
            </h2>
          </div>
          <span className="font-mono text-[11px] text-muted shrink-0">
            Raw request → Evidence extraction → Structured brief
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 py-2">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            const active = isStepActive(step.number);
            return (
              <motion.div
                key={step.number}
                initial={prefersReduced ? false : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={VIEWPORT_ONCE}
                transition={
                  prefersReduced
                    ? { duration: 0.1 }
                    : { ...SPRINGS.tactile, delay: index * 0.06 }
                }
                className={`relative ${active ? 'z-20' : 'z-0'}`}
              >
                <motion.div
                  animate={
                    prefersReduced
                      ? undefined
                      : {
                          y: active ? -7 : 0,
                          scale: active ? 1.015 : 1,
                        }
                  }
                  transition={SPRINGS.snappy}
                  className="h-full"
                  onMouseEnter={() => setHoveredStep(step.number)}
                  onMouseLeave={() =>
                    setHoveredStep((prev) => (prev === step.number ? null : prev))
                  }
                  onFocus={() => setFocusedStep(step.number)}
                  onBlur={() =>
                    setFocusedStep((prev) => (prev === step.number ? null : prev))
                  }
                >
                  <button
                    type="button"
                    aria-expanded={Boolean(expandedSteps[step.number])}
                    onClick={() => toggleStep(step.number)}
                    className={`w-full h-full text-left bg-paper rounded-2xl p-6 flex flex-col justify-between gap-4 cursor-pointer border transition-[border-color,box-shadow] duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-iris focus-visible:ring-offset-2 ${
                      active
                        ? 'border-iris/60 shadow-elevated'
                        : 'border-border shadow-card'
                    }`}
                  >
                    <div className="space-y-4 w-full">
                      <div className="flex items-center justify-between">
                        <span
                          className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                            active
                              ? 'bg-iris text-paper'
                              : 'bg-iris-soft text-iris'
                          }`}
                        >
                          <Icon className="w-5 h-5" aria-hidden="true" />
                        </span>
                        <span
                          className={`font-mono text-xs font-semibold px-2 py-0.5 rounded-md border transition-colors ${
                            active
                              ? 'bg-citrus/80 text-plum border-plum/10'
                              : 'bg-canvas text-muted border-border'
                          }`}
                        >
                          {step.number}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <h3 className="text-base font-semibold text-plum">{step.title}</h3>
                        <p className="text-sm text-muted leading-relaxed">{step.description}</p>
                      </div>
                    </div>

                    <div className="w-full space-y-2">
                      <AnimatePresence initial={false}>
                        {active && (
                          <motion.p
                            key={`step-extra-${step.number}`}
                            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden pt-2 border-t border-border text-xs text-iris-deep leading-relaxed"
                          >
                            {step.extra}
                          </motion.p>
                        )}
                      </AnimatePresence>

                      <span className="inline-flex sm:hidden items-center gap-1 font-mono text-[10px] text-iris">
                        {expandedSteps[step.number] ? 'Hide detail' : 'Tap for detail'}
                        <ChevronDown
                          className={`w-3 h-3 transition-transform ${
                            expandedSteps[step.number] ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </span>
                    </div>
                  </button>
                </motion.div>
              </motion.div>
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
