import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Sparkles,
  AlertTriangle,
  CircleSlash,
} from 'lucide-react';

/**
 * The Clarity Engine — Infera's signature interactive 3D preview.
 * Built with pure CSS 3D perspective, transform-style: preserve-3d, translateZ layers,
 * and zero-rerender pointer tilt via requestAnimationFrame + CSS custom properties.
 *
 * Strictly uses static, clearly labelled illustrative content (never touches analysis state).
 */
export default function ClarityEngine3D() {
  const [mode, setMode] = useState('structured'); // 'raw' | 'structured'
  const [inView, setInView] = useState(true);
  const containerRef = useRef(null);
  const stageRef = useRef(null);
  const rafRef = useRef(null);
  const tiltEnabledRef = useRef(false);

  // Respect coarse-pointer (touch) devices and prefers-reduced-motion
  useEffect(() => {
    const coarseMedia = window.matchMedia?.('(pointer: coarse)');
    const reducedMedia = window.matchMedia?.('(prefers-reduced-motion: reduce)');

    const updateCapability = () => {
      tiltEnabledRef.current = !coarseMedia?.matches && !reducedMedia?.matches;
      if (!tiltEnabledRef.current && stageRef.current) {
        stageRef.current.style.setProperty('--tilt-x', '0deg');
        stageRef.current.style.setProperty('--tilt-y', '0deg');
      }
    };

    updateCapability();
    coarseMedia?.addEventListener?.('change', updateCapability);
    reducedMedia?.addEventListener?.('change', updateCapability);

    return () => {
      coarseMedia?.removeEventListener?.('change', updateCapability);
      reducedMedia?.removeEventListener?.('change', updateCapability);
    };
  }, []);

  // Pause floating keyframes when the hero preview leaves the viewport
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

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerMove = (event) => {
    if (!tiltEnabledRef.current || !containerRef.current || !stageRef.current) return;
    if (event.pointerType === 'touch') return;

    const rect = containerRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const relX = (event.clientX - rect.left) / rect.width - 0.5;
    const relY = (event.clientY - rect.top) / rect.height - 0.5;

    const targetRotateY = (relX * 14).toFixed(2); // ±7deg max
    const targetRotateX = (-relY * 10).toFixed(2); // ±5deg max

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      if (!stageRef.current) return;
      stageRef.current.style.setProperty('--tilt-x', `${targetRotateX}deg`);
      stageRef.current.style.setProperty('--tilt-y', `${targetRotateY}deg`);
    });
  };

  const handlePointerLeave = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (!stageRef.current) return;
    stageRef.current.style.setProperty('--tilt-x', '0deg');
    stageRef.current.style.setProperty('--tilt-y', '0deg');
  };

  const isStructured = mode === 'structured';

  return (
    <div className="space-y-4">
      {/* Mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Clarity Engine preview mode"
          className="inline-flex items-center gap-1 rounded-xl border border-border bg-paper p-1 shadow-card"
        >
          <button
            type="button"
            aria-pressed={!isStructured}
            onClick={() => setMode('raw')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-iris ${
              !isStructured
                ? 'bg-iris text-paper'
                : 'text-muted hover:text-plum'
            }`}
          >
            Raw Request
          </button>
          <button
            type="button"
            aria-pressed={isStructured}
            onClick={() => setMode('structured')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-iris ${
              isStructured
                ? 'bg-iris text-paper'
                : 'text-muted hover:text-plum'
            }`}
          >
            Structured Brief
          </button>
        </div>

        <span className="font-mono text-[11px] text-muted">
          Illustrative preview · sample data
        </span>
      </div>

      {/* 3D Perspective Stage */}
      <div
        ref={containerRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="clarity-perspective relative py-4 sm:py-6"
      >
        <div
          ref={stageRef}
          data-in-view={inView ? 'true' : 'false'}
          className="clarity-stage relative mx-auto max-w-xl"
        >
          {/* Back depth document layer */}
          <div
            aria-hidden="true"
            className={`clarity-layer-back pointer-events-none hidden sm:block absolute -inset-x-3 -bottom-3 top-4 rounded-2xl border border-iris/20 bg-iris-soft/65 transition-transform duration-500 ${
              isStructured ? 'rotate-0 translate-y-1' : '-rotate-2 translate-y-2'
            }`}
          />

          {/* Floating top-right chip: Evidence */}
          <div
            aria-hidden="true"
            style={{ '--layer-z': '34px' }}
            className={`clarity-layer-chip clarity-float-a pointer-events-none hidden sm:inline-flex items-center gap-1.5 absolute -top-3 right-5 z-20 rounded-full border border-border bg-paper px-3 py-1 shadow-card text-[11px] font-mono text-plum transition-all duration-500 ${
              isStructured ? 'opacity-100 translate-y-0' : 'opacity-70 -translate-x-2 rotate-3'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-citrus border border-plum/20" />
            Evidence
          </div>

          {/* Floating bottom-left chip: Missing Decisions / Deliverables */}
          <div
            aria-hidden="true"
            style={{ '--layer-z': '40px' }}
            className={`clarity-layer-chip clarity-float-b pointer-events-none hidden sm:inline-flex items-center gap-1.5 absolute -bottom-3 left-5 z-20 rounded-full border border-border bg-paper px-3 py-1 shadow-card text-[11px] font-mono text-plum transition-all duration-500 ${
              isStructured ? 'opacity-100 translate-y-0' : 'opacity-75 translate-x-3 -rotate-2'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-coral" />
            {isStructured ? 'Deliverables' : 'Missing Decisions'}
          </div>

          {/* Central interactive document surface */}
          <div
            aria-label="Illustrative example of Infera transforming a raw request into a structured brief"
            className="clarity-layer-mid relative z-10 bg-paper border border-border rounded-2xl shadow-elevated overflow-hidden"
          >
            <div className="px-5 py-3 border-b border-border bg-canvas/70 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-plum">
                <FileText className="w-3.5 h-3.5 text-iris" aria-hidden="true" />
                {isStructured ? 'Structured Brief' : 'Raw Client Note'}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-iris-deep bg-iris-soft px-2 py-0.5 rounded">
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                {isStructured ? 'Quote-verified' : 'Unstructured'}
              </span>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              {/* Raw Request state */}
              <div
                className={`transition-all duration-300 ${
                  isStructured
                    ? 'space-y-3'
                    : 'space-y-4'
                }`}
              >
                <div
                  className={`rounded-xl border border-border p-4 text-sm sm:text-[15px] leading-relaxed text-plum transition-colors duration-300 ${
                    isStructured ? 'bg-canvas/45' : 'bg-paper'
                  }`}
                >
                  &ldquo;We need a{' '}
                  <span
                    className={`rounded-sm px-0.5 transition-all duration-300 ${
                      isStructured
                        ? 'bg-unclear-bg text-unclear-text border-b-2 border-unclear-text/60 font-medium'
                        : ''
                    }`}
                  >
                    modern
                  </span>{' '}
                  <span
                    className={`rounded-sm px-0.5 transition-all duration-300 ${
                      isStructured
                        ? 'bg-confirmed-bg text-confirmed-text border-b-2 border-confirmed-text/60 font-medium'
                        : ''
                    }`}
                  >
                    5-page bakery website
                  </span>{' '}
                  with online ordering{' '}
                  <span
                    className={`rounded-sm px-0.5 transition-all duration-300 ${
                      isStructured
                        ? 'bg-unclear-bg text-unclear-text border-b-2 border-unclear-text/60 font-medium'
                        : ''
                    }`}
                  >
                    soon
                  </span>
                  .&rdquo;
                </div>

                {/* Structured cards smoothly reveal/collapse */}
                <div
                  className={`grid grid-cols-1 sm:grid-cols-3 gap-2.5 transition-all duration-300 origin-top ${
                    isStructured
                      ? 'opacity-100 translate-y-0 scale-100'
                      : 'opacity-45 translate-y-1 scale-[0.98]'
                  }`}
                >
                  <div className="rounded-xl border border-confirmed-text/20 bg-confirmed-bg/65 p-3 space-y-1">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-confirmed-text font-medium flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                      Confirmed
                    </p>
                    <p className="text-xs font-medium text-plum">
                      {isStructured ? '5-page bakery site' : 'Pending review'}
                    </p>
                  </div>

                  <div className="rounded-xl border border-unclear-text/20 bg-unclear-bg/70 p-3 space-y-1">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-unclear-text font-medium flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                      Unclear
                    </p>
                    <p className="text-xs font-medium text-plum">
                      {isStructured ? '“modern”, “soon”' : 'Pending review'}
                    </p>
                  </div>

                  <div className="rounded-xl border border-missing-text/20 bg-missing-bg/70 p-3 space-y-1">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-missing-text font-medium flex items-center gap-1">
                      <CircleSlash className="w-3 h-3" aria-hidden="true" />
                      Missing
                    </p>
                    <p className="text-xs font-medium text-plum">
                      {isStructured ? 'Budget & deadline' : 'Pending review'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span>
                  {isStructured
                    ? 'Exact quote markers · editable brief · client questions'
                    : 'Toggle “Structured Brief” to see how Infera organises this note.'}
                </span>
                <span className="font-mono text-[11px] text-iris font-medium">Example only</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
