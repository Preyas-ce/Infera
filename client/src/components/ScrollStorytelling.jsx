import { useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  CircleSlash,
  FileText,
  Quote,
  Sparkles,
} from 'lucide-react';
import { SPRINGS, usePointerCapability } from '../utils/motion.js';

const STAGE_DETAILS = {
  '01': {
    summary: 'Raw client wording is locked verbatim—nothing rewritten or lost before review.',
    extra:
      'Every space, line break, and vague phrase is preserved so you can always audit the AI output against what the client actually wrote.',
  },
  '02': {
    summary:
      'Every confirmed point links back to an exact quote; vague terms and gaps split out clearly.',
    extra:
      'Quote matches confirm the wording exists in the source—they never guarantee an AI interpretation is right without your review.',
  },
  '03': {
    summary: 'Adjust deliverables, reorder questions, and copy or export a clear brief when ready.',
    extra:
      'Your edits stay distinct from the original AI baseline, and unresolved fields remain clearly marked until the client confirms them.',
  },
};

/**
 * ScrollStorytelling — Compact 3-stage scroll-linked visual narrative.
 *
 * Root-cause fix: Scroll-driven transforms (useScroll/useTransform) live on the outer
 * motion.div wrapper, while hover/focus/tap lift, scale, border contrast, shadow depth,
 * badge highlights, and micro-interactions live on the inner interactive card.
 * This eliminates the Motion `y` transform conflict that prevented Stage 01 & 02 hover states.
 */
export default function ScrollStorytelling() {
  const sectionRef = useRef(null);
  const { isTouch } = usePointerCapability();
  const prefersReduced = useReducedMotion();
  const enableScrollMotion = !prefersReduced && !isTouch;

  const [hoveredStage, setHoveredStage] = useState(null);
  const [focusedStage, setFocusedStage] = useState(null);
  const [expandedStages, setExpandedStages] = useState({});

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 85%', 'end 25%'],
  });

  // Progress line synced to scroll
  const progressScaleX = useTransform(scrollYProgress, [0.05, 0.92], [0.08, 1]);

  // Outer scroll wrappers own ONLY scroll-linked transforms
  const stage1Y = useTransform(scrollYProgress, [0, 0.45], [22, 0]);
  const stage1Rotate = useTransform(scrollYProgress, [0, 0.45], [-2.2, 0]);
  const stage2Y = useTransform(scrollYProgress, [0.15, 0.6], [28, 0]);
  const stage3Y = useTransform(scrollYProgress, [0.3, 0.78], [32, 0]);
  const stage3Scale = useTransform(scrollYProgress, [0.3, 0.78], [0.96, 1]);

  const isStageActive = (id) =>
    hoveredStage === id || focusedStage === id || Boolean(expandedStages[id]);

  const toggleStage = (id) => {
    setExpandedStages((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const getCardInteractionProps = (id) => ({
    onMouseEnter: () => setHoveredStage(id),
    onMouseLeave: () => setHoveredStage((prev) => (prev === id ? null : prev)),
    onFocus: () => setFocusedStage(id),
    onBlur: () => setFocusedStage((prev) => (prev === id ? null : prev)),
  });

  const getCardClassName = (active, accentBorder = 'border-border') =>
    `story-card group relative w-full h-full text-left bg-paper rounded-2xl p-5 flex flex-col justify-between gap-5 cursor-pointer border transition-[border-color,box-shadow] duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-iris focus-visible:ring-offset-2 ${
      active
        ? 'border-iris/60 shadow-elevated z-20'
        : `${accentBorder} shadow-card`
    }`;

  return (
    <section
      ref={sectionRef}
      aria-labelledby="storytelling-heading"
      className="space-y-8 scroll-mt-24"
    >
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-xs uppercase tracking-wider text-iris font-medium">
            From chaos to clarity
          </p>
          <h2
            id="storytelling-heading"
            className="text-2xl sm:text-3xl font-semibold tracking-tight text-plum"
          >
            Watch every note untangle into a reviewable brief.
          </h2>
        </div>

        <span className="font-mono text-[11px] text-muted shrink-0">
          {isTouch
            ? 'Tap any stage for details'
            : enableScrollMotion
            ? 'Scroll or hover each stage'
            : '3-stage visual overview'}
        </span>
      </div>

      {/* Connected progress rail */}
      <div className="relative h-1 rounded-full bg-border overflow-hidden" aria-hidden="true">
        {enableScrollMotion ? (
          <motion.div
            style={{ scaleX: progressScaleX, transformOrigin: '0% 50%' }}
            className="h-full w-full rounded-full bg-gradient-to-r from-iris via-iris-deep to-citrus"
          />
        ) : (
          <div className="h-full w-full rounded-full bg-gradient-to-r from-iris via-iris-deep to-citrus" />
        )}
      </div>

      {/* 3 Connected Dimensional Stages — generous padding prevents hover clipping */}
      <div className="clarity-perspective grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch py-2">
        {/* Stage 01: Unstructured request */}
        <motion.div
          style={enableScrollMotion ? { y: stage1Y, rotateZ: stage1Rotate } : undefined}
          className={`relative ${isStageActive('01') ? 'z-20' : 'z-0'}`}
        >
          <motion.div
            animate={
              prefersReduced
                ? undefined
                : {
                    y: isStageActive('01') ? -7 : 0,
                    scale: isStageActive('01') ? 1.015 : 1,
                  }
            }
            transition={SPRINGS.snappy}
            className="h-full"
            {...getCardInteractionProps('01')}
          >
            <button
              type="button"
              aria-expanded={Boolean(expandedStages['01'])}
              onClick={() => toggleStage('01')}
              className={getCardClassName(isStageActive('01'))}
            >
              <div className="space-y-3 w-full">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-wider text-muted">
                    <span
                      className={`w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-semibold border transition-colors ${
                        isStageActive('01')
                          ? 'bg-iris text-paper border-iris'
                          : 'bg-canvas border-border text-plum'
                      }`}
                    >
                      01
                    </span>
                    <span className={isStageActive('01') ? 'text-plum' : ''}>
                      Unstructured request
                    </span>
                  </span>
                  <FileText
                    className={`w-4 h-4 transition-colors ${
                      isStageActive('01') ? 'text-iris' : 'text-iris/65'
                    }`}
                    aria-hidden="true"
                  />
                </div>

                {/* Micro-interaction 01: highlights appear smoothly on the raw quote */}
                <div className="relative rounded-xl border border-dashed border-iris/35 bg-canvas/55 p-4 text-xs sm:text-[13px] leading-relaxed text-plum">
                  &ldquo;Need a{' '}
                  <span
                    className={`rounded-sm px-0.5 transition-colors duration-200 ${
                      isStageActive('01')
                        ? 'bg-unclear-bg text-unclear-text border-b border-unclear-text/60'
                        : ''
                    }`}
                  >
                    fresh
                  </span>{' '}
                  website with{' '}
                  <span
                    className={`rounded-sm px-0.5 transition-colors duration-200 ${
                      isStageActive('01')
                        ? 'bg-confirmed-bg text-confirmed-text border-b border-confirmed-text/60'
                        : ''
                    }`}
                  >
                    booking
                  </span>{' '}
                  <span
                    className={`rounded-sm px-0.5 transition-colors duration-200 ${
                      isStageActive('01')
                        ? 'bg-unclear-bg text-unclear-text border-b border-unclear-text/60'
                        : ''
                    }`}
                  >
                    soon
                  </span>
                  —simple and clean, maybe a blog too if it fits.&rdquo;
                </div>
              </div>

              <div className="space-y-2 w-full">
                <p className="text-xs text-muted leading-relaxed">{STAGE_DETAILS['01'].summary}</p>
                <AnimatePresence initial={false}>
                  {isStageActive('01') && (
                    <motion.p
                      key="extra-01"
                      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden pt-2 border-t border-border text-[11px] text-iris-deep leading-relaxed"
                    >
                      {STAGE_DETAILS['01'].extra}
                    </motion.p>
                  )}
                </AnimatePresence>
                <span className="inline-flex sm:hidden items-center gap-1 font-mono text-[10px] text-iris">
                  {expandedStages['01'] ? 'Hide detail' : 'Tap for detail'}
                  <ChevronDown
                    className={`w-3 h-3 transition-transform ${
                      expandedStages['01'] ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </span>
              </div>
            </button>
          </motion.div>
        </motion.div>

        {/* Stage 02: Evidence extraction */}
        <motion.div
          style={enableScrollMotion ? { y: stage2Y } : undefined}
          className={`relative ${isStageActive('02') ? 'z-20' : 'z-0'}`}
        >
          <motion.div
            animate={
              prefersReduced
                ? undefined
                : {
                    y: isStageActive('02') ? -7 : 0,
                    scale: isStageActive('02') ? 1.015 : 1,
                  }
            }
            transition={SPRINGS.snappy}
            className="h-full"
            {...getCardInteractionProps('02')}
          >
            <button
              type="button"
              aria-expanded={Boolean(expandedStages['02'])}
              onClick={() => toggleStage('02')}
              className={getCardClassName(isStageActive('02'), 'border-iris/25')}
            >
              <div className="space-y-3 w-full">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-wider text-iris-deep">
                    <span
                      className={`w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-semibold border transition-colors ${
                        isStageActive('02')
                          ? 'bg-iris text-paper border-iris'
                          : 'bg-iris-soft text-iris-deep border-iris/20'
                      }`}
                    >
                      02
                    </span>
                    Evidence extraction
                  </span>
                  <Quote
                    className={`w-4 h-4 transition-transform duration-200 ${
                      isStageActive('02') ? 'text-iris scale-110' : 'text-iris/80'
                    }`}
                    aria-hidden="true"
                  />
                </div>

                {/* Micro-interaction 02: evidence chips gently separate and sharpen */}
                <div className="space-y-2">
                  <motion.div
                    animate={
                      prefersReduced
                        ? undefined
                        : { x: isStageActive('02') ? 4 : 0 }
                    }
                    transition={SPRINGS.snappy}
                    className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors ${
                      isStageActive('02')
                        ? 'border-confirmed-text/45 bg-confirmed-bg'
                        : 'border-confirmed-text/20 bg-confirmed-bg/75'
                    }`}
                  >
                    <span className="font-medium text-confirmed-text inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      &ldquo;booking&rdquo;
                    </span>
                    <span className="font-mono text-[10px] text-confirmed-text">Verified</span>
                  </motion.div>

                  <motion.div
                    animate={
                      prefersReduced
                        ? undefined
                        : { x: isStageActive('02') ? -3 : 0 }
                    }
                    transition={{ ...SPRINGS.snappy, delay: 0.03 }}
                    className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors ${
                      isStageActive('02')
                        ? 'border-unclear-text/45 bg-unclear-bg'
                        : 'border-unclear-text/20 bg-unclear-bg/80'
                    }`}
                  >
                    <span className="font-medium text-unclear-text inline-flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      &ldquo;fresh&rdquo;, &ldquo;soon&rdquo;
                    </span>
                    <span className="font-mono text-[10px] text-unclear-text">Vague</span>
                  </motion.div>

                  <motion.div
                    animate={
                      prefersReduced
                        ? undefined
                        : { x: isStageActive('02') ? 4 : 0 }
                    }
                    transition={{ ...SPRINGS.snappy, delay: 0.06 }}
                    className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors ${
                      isStageActive('02')
                        ? 'border-missing-text/45 bg-missing-bg'
                        : 'border-missing-text/20 bg-missing-bg/80'
                    }`}
                  >
                    <span className="font-medium text-missing-text inline-flex items-center gap-1.5">
                      <CircleSlash className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Budget &amp; timeline
                    </span>
                    <span className="font-mono text-[10px] text-missing-text">Missing</span>
                  </motion.div>
                </div>
              </div>

              <div className="space-y-2 w-full">
                <p className="text-xs text-muted leading-relaxed">{STAGE_DETAILS['02'].summary}</p>
                <AnimatePresence initial={false}>
                  {isStageActive('02') && (
                    <motion.p
                      key="extra-02"
                      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden pt-2 border-t border-border text-[11px] text-iris-deep leading-relaxed"
                    >
                      {STAGE_DETAILS['02'].extra}
                    </motion.p>
                  )}
                </AnimatePresence>
                <span className="inline-flex sm:hidden items-center gap-1 font-mono text-[10px] text-iris">
                  {expandedStages['02'] ? 'Hide detail' : 'Tap for detail'}
                  <ChevronDown
                    className={`w-3 h-3 transition-transform ${
                      expandedStages['02'] ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </span>
              </div>
            </button>
          </motion.div>
        </motion.div>

        {/* Stage 03: Structured brief */}
        <motion.div
          style={enableScrollMotion ? { y: stage3Y, scale: stage3Scale } : undefined}
          className={`relative ${isStageActive('03') ? 'z-20' : 'z-0'}`}
        >
          <motion.div
            animate={
              prefersReduced
                ? undefined
                : {
                    y: isStageActive('03') ? -7 : 0,
                    scale: isStageActive('03') ? 1.015 : 1,
                  }
            }
            transition={SPRINGS.snappy}
            className="h-full"
            {...getCardInteractionProps('03')}
          >
            <button
              type="button"
              aria-expanded={Boolean(expandedStages['03'])}
              onClick={() => toggleStage('03')}
              className={getCardClassName(isStageActive('03'))}
            >
              <div
                aria-hidden="true"
                className={`absolute inset-x-0 top-0 h-1 rounded-t-2xl bg-gradient-to-r from-iris to-citrus transition-opacity duration-200 ${
                  isStageActive('03') ? 'opacity-100' : 'opacity-70'
                }`}
              />
              <div className="space-y-3 w-full">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-wider text-plum">
                    <span
                      className={`w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-semibold border transition-colors ${
                        isStageActive('03')
                          ? 'bg-iris text-paper border-iris'
                          : 'bg-citrus/80 text-plum border-plum/10'
                      }`}
                    >
                      03
                    </span>
                    Structured brief
                  </span>
                  <Sparkles
                    className={`w-4 h-4 transition-transform duration-200 ${
                      isStageActive('03') ? 'text-iris scale-110' : 'text-iris/80'
                    }`}
                    aria-hidden="true"
                  />
                </div>

                {/* Micro-interaction 03: brief preview brightens and status dots pulse */}
                <div
                  className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                    isStageActive('03')
                      ? 'border-iris/35 bg-iris-soft/45'
                      : 'border-border bg-canvas/45'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-plum">Project Brief Draft</span>
                    <span
                      className={`font-mono text-[10px] px-1.5 py-0.5 rounded transition-colors ${
                        isStageActive('03')
                          ? 'bg-iris text-paper'
                          : 'text-iris-deep bg-iris-soft'
                      }`}
                    >
                      Editable
                    </span>
                  </div>
                  <div className="space-y-1.5 text-xs text-plum/90">
                    <p className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full bg-confirmed-text transition-transform ${
                          isStageActive('03') ? 'scale-125' : ''
                        }`}
                        aria-hidden="true"
                      />
                      Confirmed scope &amp; deliverables
                    </p>
                    <p className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full bg-unclear-text transition-transform ${
                          isStageActive('03') ? 'scale-125' : ''
                        }`}
                        aria-hidden="true"
                      />
                      Checklist marked for clarification
                    </p>
                    <p className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full bg-coral transition-transform ${
                          isStageActive('03') ? 'scale-125' : ''
                        }`}
                        aria-hidden="true"
                      />
                      Prioritised client questions ready
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2 w-full">
                <p className="text-xs text-muted leading-relaxed">{STAGE_DETAILS['03'].summary}</p>
                <AnimatePresence initial={false}>
                  {isStageActive('03') && (
                    <motion.p
                      key="extra-03"
                      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden pt-2 border-t border-border text-[11px] text-iris-deep leading-relaxed"
                    >
                      {STAGE_DETAILS['03'].extra}
                    </motion.p>
                  )}
                </AnimatePresence>
                <span className="inline-flex sm:hidden items-center gap-1 font-mono text-[10px] text-iris">
                  {expandedStages['03'] ? 'Hide detail' : 'Tap for detail'}
                  <ChevronDown
                    className={`w-3 h-3 transition-transform ${
                      expandedStages['03'] ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </span>
              </div>
            </button>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
