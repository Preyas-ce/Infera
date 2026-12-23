import { useEffect, useRef } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import { Sparkles, X } from 'lucide-react';
import { PANEL_COLLAPSE_VARIANTS, SPRINGS, usePointerCapability } from '../utils/motion.js';

/**
 * ClarityCompanion — "Clari", Infera's friendly futuristic 3D floating robot guide.
 * Built with CSS 3D lighting, translucent violet shell, dark plum visor, glowing eyes,
 * citrus accents, and Motion spring physics (zero WebGL, zero external assets).
 *
 * Props:
 * - variant: 'hero' | 'compact' | 'workspace'
 * - message: contextual guidance copy (must remain truthful about AI limits)
 * - title: short header label inside speech bubble
 * - visible: controls whether the guide card is open
 * - onDismiss: called when the user dismisses the guide
 * - onReopen: called when the user clicks the compact reopen pill
 * - className: optional extra layout classes
 */
export default function ClarityCompanion({
  variant = 'compact',
  message = '',
  title = 'Clari',
  visible = true,
  onDismiss,
  onReopen,
  className = '',
}) {
  const mascotRef = useRef(null);
  const prefersReduced = useReducedMotion();
  const { canTilt } = usePointerCapability();
  const reducedMotion = Boolean(prefersReduced);
  const allowPointerLook = canTilt && !reducedMotion;

  // Zero-rerender pointer tracking for subtle head tilt & glowing eye direction
  const lookX = useMotionValue(0);
  const lookY = useMotionValue(0);
  const smoothLookX = useSpring(lookX, SPRINGS.tilt);
  const smoothLookY = useSpring(lookY, SPRINGS.tilt);

  const headRotateY = useTransform(smoothLookX, [-1, 1], [-10, 10]);
  const headRotateX = useTransform(smoothLookY, [-1, 1], [7, -7]);
  const eyeOffsetX = useTransform(smoothLookX, [-1, 1], [-3, 3]);
  const eyeOffsetY = useTransform(smoothLookY, [-1, 1], [-2, 2]);

  useEffect(() => {
    if (!allowPointerLook) {
      lookX.set(0);
      lookY.set(0);
      return undefined;
    }

    const handleWindowPointerMove = (event) => {
      if (event.pointerType === 'touch' || !mascotRef.current) return;
      const rect = mascotRef.current.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const dx = Math.max(-1, Math.min(1, (event.clientX - centerX) / 280));
      const dy = Math.max(-1, Math.min(1, (event.clientY - centerY) / 240));
      lookX.set(dx);
      lookY.set(dy);
    };

    window.addEventListener('pointermove', handleWindowPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', handleWindowPointerMove);
  }, [allowPointerLook, lookX, lookY]);

  const sizeClass =
    variant === 'hero'
      ? 'clari-size-hero'
      : variant === 'workspace'
      ? 'clari-size-workspace'
      : 'clari-size-compact';

  const isHero = variant === 'hero';
  const isWorkspace = variant === 'workspace';

  return (
    <div className={className}>
      <AnimatePresence mode="wait" initial={false}>
        {visible ? (
          <motion.aside
            key={`clari-open-${variant}`}
            role="note"
            aria-label={`${title} guidance`}
            variants={reducedMotion ? undefined : PANEL_COLLAPSE_VARIANTS}
            initial={reducedMotion ? { opacity: 0 } : 'hidden'}
            animate={reducedMotion ? { opacity: 1 } : 'visible'}
            exit={reducedMotion ? { opacity: 0 } : 'exit'}
            className={
              isHero
                ? 'flex items-center gap-3.5 sm:gap-4 max-w-md'
                : 'flex items-center gap-3 rounded-2xl border border-iris/20 bg-paper/90 px-3.5 py-2.5 shadow-card backdrop-blur-sm'
            }
          >
            {/* 3D Floating Robot Avatar */}
            <div
              ref={mascotRef}
              aria-hidden="true"
              data-idle={!reducedMotion ? 'true' : 'false'}
              className={`clari-root shrink-0 ${sizeClass}`}
            >
              <div className="clari-float-wrap">
                {/* Tiny Citrus antenna beacon */}
                <span className="clari-antenna-stem">
                  <span className="clari-antenna-tip" />
                </span>

                {/* Sculpted translucent head shell */}
                <motion.div
                  style={
                    allowPointerLook
                      ? {
                          rotateX: headRotateX,
                          rotateY: headRotateY,
                          transformStyle: 'preserve-3d',
                        }
                      : undefined
                  }
                  className="clari-head"
                >
                  {/* Side ear pods */}
                  <span className="clari-pod clari-pod-left" />
                  <span className="clari-pod clari-pod-right" />

                  {/* Specular rim highlight */}
                  <span className="clari-shell-highlight" />

                  {/* Dark plum curved visor panel */}
                  <div className="clari-visor">
                    <span className="clari-visor-sheen" />

                    {/* Expressive glowing eyes */}
                    <motion.div
                      style={
                        allowPointerLook
                          ? { x: eyeOffsetX, y: eyeOffsetY }
                          : undefined
                      }
                      className="clari-eyes"
                    >
                      <span className="clari-eye" />
                      <span className="clari-eye" />
                    </motion.div>

                    {/* Subtle welcoming smile arc */}
                    <span className="clari-smile" />
                  </div>
                </motion.div>

                {/* Minimal welcoming floating hand (hero + workspace) */}
                {(isHero || isWorkspace) && (
                  <span className={`clari-hand ${isHero ? 'clari-hand-wave' : ''}`} />
                )}
              </div>

              {/* Grounded soft ambient shadow */}
              <span className="clari-shadow" />
            </div>

            {/* Speech bubble / contextual guidance copy */}
            <div
              className={
                isHero
                  ? 'relative flex-1 min-w-0 rounded-2xl border border-iris/20 bg-paper/95 px-4 py-3 shadow-card backdrop-blur-sm'
                  : 'flex-1 min-w-0 flex items-start justify-between gap-2'
              }
            >
              {isHero && (
                <span
                  aria-hidden="true"
                  className="hidden sm:block absolute -left-[7px] top-1/2 -translate-y-1/2 w-3 h-3 rotate-45 border-l border-b border-iris/20 bg-paper/95"
                />
              )}

              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-medium uppercase tracking-wider text-iris-deep">
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-citrus border border-plum/25"
                      aria-hidden="true"
                    />
                    {title}
                  </span>

                  {isHero && onDismiss && (
                    <button
                      type="button"
                      onClick={onDismiss}
                      aria-label={`Dismiss ${title} guide`}
                      className="p-0.5 -mr-1 rounded-md text-muted hover:text-plum hover:bg-canvas transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <p className="text-xs sm:text-[13px] text-plum/90 leading-snug">
                  {message}
                </p>
              </div>

              {!isHero && onDismiss && (
                <button
                  type="button"
                  onClick={onDismiss}
                  aria-label={`Dismiss ${title} guide`}
                  className="p-1 rounded-md text-muted hover:text-plum hover:bg-canvas transition-colors shrink-0 focus:outline-none focus:ring-2 focus:ring-iris"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </motion.aside>
        ) : onReopen ? (
          <motion.button
            key={`clari-closed-${variant}`}
            type="button"
            onClick={onReopen}
            aria-label={`Show ${title} guide`}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
            transition={SPRINGS.snappy}
            className="inline-flex items-center gap-2 rounded-full border border-iris/25 bg-paper/90 px-3 py-1.5 text-xs font-medium text-plum shadow-card hover:border-iris/50 hover:bg-iris-soft/60 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
          >
            <span className="w-4 h-4 rounded-full bg-plum flex items-center justify-center shrink-0" aria-hidden="true">
              <span className="w-1.5 h-1.5 rounded-full bg-citrus" />
            </span>
            <Sparkles className="w-3 h-3 text-iris" aria-hidden="true" />
            <span>Show Clari guide</span>
          </motion.button>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
