import { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  CircleSlash,
  FileText,
  Quote,
  Sparkles,
} from 'lucide-react';
import ClarityPrismCore from './ClarityPrismCore.jsx';
import { EASE_CLARITY, SPRINGS, usePointerCapability } from '../utils/motion.js';

const STRUCTURED_CARDS = [
  {
    id: 'confirmed',
    label: 'Confirmed',
    value: '5-page bakery site',
    detail: 'Quote-verified',
    icon: CheckCircle2,
    border: 'border-confirmed-text/25',
    bg: 'bg-confirmed-bg/75',
    text: 'text-confirmed-text',
  },
  {
    id: 'unclear',
    label: 'Unclear',
    value: '“modern”, “soon”',
    detail: 'Needs definition',
    icon: AlertTriangle,
    border: 'border-unclear-text/25',
    bg: 'bg-unclear-bg/80',
    text: 'text-unclear-text',
  },
  {
    id: 'missing',
    label: 'Missing',
    value: 'Budget & deadline',
    detail: 'Ask client',
    icon: CircleSlash,
    border: 'border-missing-text/25',
    bg: 'bg-missing-bg/80',
    text: 'text-missing-text',
  },
];

/**
 * The Clarity Engine — Infera's signature interactive 3D hero experience.
 * Concept: FROM CHAOS TO CLARITY.
 *
 * Uses Motion's useMotionValue + useSpring + useTransform for zero-rerender pointer tilt,
 * AnimatePresence for the coordinated Raw Request -> Structured Brief sequence,
 * and CSS 3D depth planes with a central translucent violet prism core.
 *
 * Strictly uses static illustrative sample data (never touches analysis state).
 */
export default function ClarityEngine3D() {
  const [mode, setMode] = useState('structured'); // 'raw' | 'structured'
  const [inView, setInView] = useState(true);
  const [pulseKey, setPulseKey] = useState(0);
  const containerRef = useRef(null);

  const { isTouch, canTilt } = usePointerCapability();
  const prefersReduced = useReducedMotion();
  const reducedMotion = Boolean(prefersReduced);
  const allowTilt = canTilt && !reducedMotion;

  // Zero-rerender pointer tilt via MotionValues + Springs
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothX = useSpring(pointerX, SPRINGS.tilt);
  const smoothY = useSpring(pointerY, SPRINGS.tilt);

  const stageRotateY = useTransform(smoothX, [-0.5, 0.5], [-8, 8]);
  const stageRotateX = useTransform(smoothY, [-0.5, 0.5], [6, -6]);

  // Subtle counter-parallax for deep background layer and foreground floating markers
  const backShiftX = useTransform(smoothX, [-0.5, 0.5], [8, -8]);
  const backShiftY = useTransform(smoothY, [-0.5, 0.5], [6, -6]);
  const chipShiftX = useTransform(smoothX, [-0.5, 0.5], [-10, 10]);
  const chipShiftY = useTransform(smoothY, [-0.5, 0.5], [-8, 8]);

  // Reset tilt immediately if device switches to touch or reduced-motion
  useEffect(() => {
    if (!allowTilt) {
      pointerX.set(0);
      pointerY.set(0);
    }
  }, [allowTilt, pointerX, pointerY]);

  // Pause decorative idle loops when hero leaves viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setInView(entry.isIntersecting);
      },
      { threshold: 0.1 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handlePointerMove = (event) => {
    if (!allowTilt || event.pointerType === 'touch' || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const relX = Math.max(-0.5, Math.min(0.5, (event.clientX - rect.left) / rect.width - 0.5));
    const relY = Math.max(-0.5, Math.min(0.5, (event.clientY - rect.top) / rect.height - 0.5));
    pointerX.set(relX);
    pointerY.set(relY);
  };

  const handlePointerLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  const handleModeChange = (nextMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setPulseKey((k) => k + 1);
  };

  const isStructured = mode === 'structured';

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Clarity Engine preview mode"
          className="relative inline-flex items-center gap-1 rounded-xl border border-border bg-paper p-1 shadow-card"
        >
          {[
            { id: 'raw', label: 'Raw Request' },
            { id: 'structured', label: 'Structured Brief' },
          ].map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleModeChange(tab.id)}
                className={`relative px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-iris ${
                  active ? 'text-paper' : 'text-muted hover:text-plum'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="clarity-mode-pill"
                    transition={SPRINGS.snappy}
                    className="absolute inset-0 rounded-lg bg-iris shadow-sm"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <span className="font-mono text-[11px] text-muted">
          {isTouch ? 'Tap to transform · sample data' : 'Illustrative preview · sample data'}
        </span>
      </div>

      {/* 3D Perspective Stage */}
      <div
        ref={containerRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="clarity-perspective relative py-6 sm:py-8"
      >
        <motion.div
          style={
            allowTilt
              ? {
                  rotateX: stageRotateX,
                  rotateY: stageRotateY,
                  transformStyle: 'preserve-3d',
                }
              : { transformStyle: 'preserve-3d' }
          }
          data-in-view={inView ? 'true' : 'false'}
          className="clarity-stage-motion relative mx-auto max-w-xl"
        >
          {/* Back depth plane 1: Rear blueprint document layer */}
          <motion.div
            aria-hidden="true"
            style={
              allowTilt
                ? { x: backShiftX, y: backShiftY, z: -44 }
                : { z: -44 }
            }
            animate={
              reducedMotion
                ? { rotateZ: isStructured ? 0 : -4, opacity: 0.7 }
                : {
                    rotateZ: isStructured ? 1 : -5,
                    x: isStructured ? 6 : -10,
                    y: isStructured ? 8 : 14,
                    opacity: isStructured ? 0.8 : 0.65,
                  }
            }
            transition={SPRINGS.depth}
            className="pointer-events-none hidden sm:block absolute -inset-x-4 -bottom-4 top-6 rounded-2xl border border-iris/20 bg-iris-soft/55"
          />

          {/* Back depth plane 2: Secondary violet wireframe sheet */}
          <motion.div
            aria-hidden="true"
            style={{ z: -22 }}
            animate={
              reducedMotion
                ? { rotateZ: isStructured ? 0 : 3, opacity: 0.85 }
                : {
                    rotateZ: isStructured ? -0.8 : 3.5,
                    y: isStructured ? 4 : 8,
                    opacity: isStructured ? 0.9 : 0.75,
                  }
            }
            transition={SPRINGS.depth}
            className="pointer-events-none hidden sm:block absolute -inset-x-2 -bottom-2 top-3 rounded-2xl border border-border bg-paper/70 shadow-card"
          />

          {/* Signature Central Dimensional Violet Prism Core */}
          <div className="hidden sm:flex justify-center pointer-events-none absolute -top-11 right-8 z-30">
            <ClarityPrismCore
              isStructured={isStructured}
              inView={inView}
              reducedMotion={reducedMotion}
            />
          </div>

          {/* Refraction pulse ring triggered on mode switch */}
          {!reducedMotion && pulseKey > 0 && (
            <motion.div
              key={`pulse-${pulseKey}`}
              aria-hidden="true"
              initial={{ scale: 0.82, opacity: 0.5 }}
              animate={{ scale: 1.08, opacity: 0 }}
              transition={{ duration: 0.55, ease: EASE_CLARITY }}
              style={{ z: 12 }}
              className="pointer-events-none hidden sm:block absolute inset-0 rounded-2xl border-2 border-citrus"
            />
          )}

          {/* Floating Evidence Marker (top-left depth plane) */}
          <motion.div
            aria-hidden="true"
            style={
              allowTilt
                ? { x: chipShiftX, y: chipShiftY, z: 42 }
                : { z: 42 }
            }
            animate={
              reducedMotion
                ? { opacity: 1, y: 0, rotateZ: 0 }
                : isStructured
                ? { opacity: 1, x: -6, y: -14, rotateZ: -1 }
                : { opacity: 0.78, x: 14, y: -4, rotateZ: 5 }
            }
            transition={SPRINGS.depth}
            className="pointer-events-none hidden sm:inline-flex items-center gap-1.5 absolute top-3 -left-4 z-30 rounded-full border border-border bg-paper/95 px-3 py-1.5 shadow-card text-[11px] font-mono text-plum"
          >
            <Quote className="w-3 h-3 text-iris" />
            <span>{isStructured ? 'Evidence · 1 match' : 'Raw quote'}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-citrus border border-plum/20" />
          </motion.div>

          {/* Floating Status Marker (bottom-right depth plane) */}
          <motion.div
            aria-hidden="true"
            style={
              allowTilt
                ? { x: chipShiftX, y: chipShiftY, z: 50 }
                : { z: 50 }
            }
            animate={
              reducedMotion
                ? { opacity: 1, y: 0, rotateZ: 0 }
                : isStructured
                ? { opacity: 1, x: 4, y: 12, rotateZ: 1 }
                : { opacity: 0.85, x: -12, y: 6, rotateZ: -4 }
            }
            transition={SPRINGS.depth}
            className="pointer-events-none hidden sm:inline-flex items-center gap-1.5 absolute -bottom-3 right-5 z-30 rounded-full border border-border bg-paper/95 px-3 py-1.5 shadow-elevated text-[11px] font-mono text-plum"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isStructured ? 'bg-confirmed-text' : 'bg-coral'
              }`}
            />
            {isStructured ? 'Brief assembled' : 'Missing decisions'}
          </motion.div>

          {/* Central Interactive Document Surface */}
          <motion.div
            aria-label="Illustrative example of Infera transforming a raw request into a structured brief"
            style={{ z: 10 }}
            animate={
              reducedMotion
                ? { rotateZ: 0, scale: 1 }
                : {
                    rotateZ: isStructured ? 0 : -1.2,
                    scale: isStructured ? 1 : 0.985,
                  }
            }
            transition={SPRINGS.depth}
            className="relative z-10 bg-paper border border-border rounded-2xl shadow-elevated overflow-hidden"
          >
            {/* Card header */}
            <div className="px-5 py-3 border-b border-border bg-canvas/75 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-plum">
                <FileText className="w-3.5 h-3.5 text-iris" aria-hidden="true" />
                {isStructured ? 'Structured Brief' : 'Raw Client Note'}
              </span>
              <span
                className={`inline-flex items-center gap-1 font-mono text-[11px] px-2 py-0.5 rounded-md border transition-colors ${
                  isStructured
                    ? 'text-iris-deep bg-iris-soft border-iris/20'
                    : 'text-unclear-text bg-unclear-bg border-unclear-text/20'
                }`}
              >
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                {isStructured ? 'Quote-verified' : 'Unstructured'}
              </span>
            </div>

            {/* Animated content transformation */}
            <div className="p-5 sm:p-6 min-h-[250px] flex flex-col justify-between gap-4">
              <AnimatePresence mode="wait" initial={false}>
                {!isStructured ? (
                  <motion.div
                    key="raw-view"
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={
                      reducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: -12, scale: 0.94, filter: 'blur(2px)' }
                    }
                    transition={reducedMotion ? { duration: 0.15 } : SPRINGS.tactile}
                    className="space-y-4"
                  >
                    <div className="rounded-xl border border-dashed border-iris/35 bg-canvas/35 p-4 sm:p-5 text-sm sm:text-[15px] leading-relaxed text-plum">
                      &ldquo;We need a modern 5-page bakery website with online ordering soon.
                      Let&rsquo;s keep it simple and clean.&rdquo;
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="rounded-xl border border-border bg-canvas/60 px-3.5 py-2.5 flex items-center gap-2 text-xs text-muted">
                        <span className="w-1.5 h-1.5 rounded-full bg-coral shrink-0" />
                        No budget, deadline, or target launch defined
                      </div>
                      <div className="rounded-xl border border-border bg-canvas/60 px-3.5 py-2.5 flex items-center gap-2 text-xs text-muted">
                        <span className="w-1.5 h-1.5 rounded-full bg-unclear-text shrink-0" />
                        Subjective terms unflagged (&ldquo;modern&rdquo;, &ldquo;soon&rdquo;)
                      </div>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="structured-view"
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
                    transition={reducedMotion ? { duration: 0.15 } : SPRINGS.tactile}
                    className="space-y-3.5"
                  >
                    {/* Source sentence with extracted quote markers */}
                    <div className="rounded-xl border border-border bg-canvas/45 p-3.5 text-sm leading-relaxed text-plum">
                      &ldquo;We need a{' '}
                      <span className="rounded-sm px-1 bg-unclear-bg text-unclear-text border-b-2 border-unclear-text/60 font-medium">
                        modern
                      </span>{' '}
                      <span className="rounded-sm px-1 bg-confirmed-bg text-confirmed-text border-b-2 border-confirmed-text/60 font-medium">
                        5-page bakery website
                      </span>{' '}
                      with online ordering{' '}
                      <span className="rounded-sm px-1 bg-unclear-bg text-unclear-text border-b-2 border-unclear-text/60 font-medium">
                        soon
                      </span>
                      .&rdquo;
                    </div>

                    {/* Staggered structured cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {STRUCTURED_CARDS.map((card, index) => {
                        const Icon = card.icon;
                        return (
                          <motion.div
                            key={card.id}
                            initial={
                              reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.95 }
                            }
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={
                              reducedMotion
                                ? { duration: 0.12 }
                                : { ...SPRINGS.tactile, delay: index * 0.055 }
                            }
                            className={`rounded-xl border ${card.border} ${card.bg} p-3 space-y-1`}
                          >
                            <p
                              className={`font-mono text-[10px] uppercase tracking-wider font-medium flex items-center gap-1 ${card.text}`}
                            >
                              <Icon className="w-3 h-3" aria-hidden="true" />
                              {card.label}
                            </p>
                            <p className="text-xs font-semibold text-plum">{card.value}</p>
                            <p className="text-[11px] text-muted">{card.detail}</p>
                          </motion.div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Footer note */}
              <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span>
                  {isStructured
                    ? 'Exact quote markers · editable brief · client questions'
                    : 'Switch to “Structured Brief” to watch the prism extract evidence.'}
                </span>
                <span className="font-mono text-[11px] text-iris font-medium">Example only</span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
}
