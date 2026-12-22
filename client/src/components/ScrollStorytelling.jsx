import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  CircleSlash,
  FileText,
  Quote,
  Sparkles,
} from 'lucide-react';
import { SPRINGS, usePointerCapability } from '../utils/motion.js';

/**
 * ScrollStorytelling — Compact 3-stage scroll-linked visual narrative.
 * Uses Motion's useScroll + useTransform on GPU-composited transforms (no scroll hijacking,
 * no sticky traps, and clean static fallback on mobile and prefers-reduced-motion).
 */
export default function ScrollStorytelling() {
  const sectionRef = useRef(null);
  const { isTouch } = usePointerCapability();
  const prefersReduced = useReducedMotion();
  const enableScrollMotion = !prefersReduced && !isTouch;

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 85%', 'end 25%'],
  });

  // Progress line synced to scroll
  const progressScaleX = useTransform(scrollYProgress, [0.05, 0.92], [0.08, 1]);

  // Stage 1: Raw request eases upright from tilted plane
  const stage1Y = useTransform(scrollYProgress, [0, 0.45], [22, 0]);
  const stage1Rotate = useTransform(scrollYProgress, [0, 0.45], [-2.5, 0]);

  // Stage 2: Evidence fragments subtly separate out then settle
  const stage2Y = useTransform(scrollYProgress, [0.15, 0.6], [28, 0]);
  const fragLeftX = useTransform(scrollYProgress, [0.2, 0.55], [-10, 0]);
  const fragRightX = useTransform(scrollYProgress, [0.2, 0.55], [10, 0]);

  // Stage 3: Final brief rises cleanly into focus
  const stage3Y = useTransform(scrollYProgress, [0.3, 0.78], [32, 0]);
  const stage3Scale = useTransform(scrollYProgress, [0.3, 0.78], [0.96, 1]);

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
          {enableScrollMotion ? 'Scroll to explore the 3 stages' : '3-stage visual overview'}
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

      {/* 3 Connected Dimensional Stages */}
      <div className="clarity-perspective grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {/* Stage 1: Unstructured request */}
        <motion.article
          style={
            enableScrollMotion
              ? { y: stage1Y, rotateZ: stage1Rotate }
              : undefined
          }
          className="relative bg-paper border border-border rounded-2xl p-5 shadow-card flex flex-col justify-between gap-5 overflow-hidden"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-muted">
                <span className="w-5 h-5 rounded-md bg-canvas border border-border text-plum flex items-center justify-center text-[10px]">
                  01
                </span>
                Unstructured request
              </span>
              <FileText className="w-4 h-4 text-iris/70" aria-hidden="true" />
            </div>

            <div className="relative rounded-xl border border-dashed border-iris/30 bg-canvas/55 p-4 text-xs sm:text-[13px] leading-relaxed text-plum">
              &ldquo;Need a fresh website with booking soon—simple and clean, maybe a blog too if
              it fits.&rdquo;
            </div>
          </div>

          <p className="text-xs text-muted leading-relaxed">
            Raw client wording is locked verbatim—nothing rewritten or lost before review.
          </p>
        </motion.article>

        {/* Stage 2: Evidence extraction */}
        <motion.article
          style={enableScrollMotion ? { y: stage2Y } : undefined}
          className="relative bg-paper border border-iris/25 rounded-2xl p-5 shadow-elevated flex flex-col justify-between gap-5 overflow-hidden"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-iris-deep">
                <span className="w-5 h-5 rounded-md bg-iris-soft text-iris-deep flex items-center justify-center text-[10px]">
                  02
                </span>
                Evidence extraction
              </span>
              <Quote className="w-4 h-4 text-iris" aria-hidden="true" />
            </div>

            <div className="space-y-2">
              <motion.div
                style={enableScrollMotion ? { x: fragLeftX } : undefined}
                className="rounded-lg border border-confirmed-text/20 bg-confirmed-bg/75 px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <span className="font-medium text-confirmed-text inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  &ldquo;booking&rdquo;
                </span>
                <span className="font-mono text-[10px] text-confirmed-text">Verified</span>
              </motion.div>

              <motion.div
                style={enableScrollMotion ? { x: fragRightX } : undefined}
                className="rounded-lg border border-unclear-text/20 bg-unclear-bg/80 px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <span className="font-medium text-unclear-text inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  &ldquo;fresh&rdquo;, &ldquo;soon&rdquo;
                </span>
                <span className="font-mono text-[10px] text-unclear-text">Vague</span>
              </motion.div>

              <motion.div
                style={enableScrollMotion ? { x: fragLeftX } : undefined}
                className="rounded-lg border border-missing-text/20 bg-missing-bg/80 px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <span className="font-medium text-missing-text inline-flex items-center gap-1.5">
                  <CircleSlash className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Budget &amp; timeline
                </span>
                <span className="font-mono text-[10px] text-missing-text">Missing</span>
              </motion.div>
            </div>
          </div>

          <p className="text-xs text-muted leading-relaxed">
            Every confirmed point links back to an exact quote; vague terms and gaps split out clearly.
          </p>
        </motion.article>

        {/* Stage 3: Structured brief */}
        <motion.article
          style={
            enableScrollMotion
              ? { y: stage3Y, scale: stage3Scale }
              : undefined
          }
          whileHover={
            !prefersReduced && !isTouch ? { y: -3, transition: SPRINGS.snappy } : undefined
          }
          className="relative bg-paper border border-border rounded-2xl p-5 shadow-card flex flex-col justify-between gap-5 overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-iris to-citrus"
          />
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-plum">
                <span className="w-5 h-5 rounded-md bg-citrus/80 text-plum flex items-center justify-center text-[10px] font-semibold">
                  03
                </span>
                Structured brief
              </span>
              <Sparkles className="w-4 h-4 text-iris" aria-hidden="true" />
            </div>

            <div className="rounded-xl border border-border bg-canvas/45 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-plum">Project Brief Draft</span>
                <span className="font-mono text-[10px] text-iris-deep bg-iris-soft px-1.5 py-0.5 rounded">
                  Editable
                </span>
              </div>
              <div className="space-y-1.5 text-xs text-plum/90">
                <p className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-confirmed-text" aria-hidden="true" />
                  Confirmed scope &amp; deliverables
                </p>
                <p className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-unclear-text" aria-hidden="true" />
                  Checklist marked for clarification
                </p>
                <p className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-coral" aria-hidden="true" />
                  Prioritised client questions ready
                </p>
              </div>
            </div>
          </div>

          <p className="text-xs text-muted leading-relaxed">
            Adjust deliverables, reorder questions, and copy a clear brief when you are ready.
          </p>
        </motion.article>
      </div>
    </section>
  );
}
