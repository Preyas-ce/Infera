import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Lock, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import {
  buildHighlightedSegments,
  isValidVerifiedSpan,
} from '../utils/highlights.js';
import { PANEL_COLLAPSE_VARIANTS } from '../utils/motion.js';

const FILTER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'unclear', label: 'Unclear' },
  { id: 'confirmed', label: 'Confirmed' },
];

export default function OriginalRequestCard({
  requestText = '',
  confirmed = [],
  unclear = [],
  activeEvidenceId = null,
  highlightNonce = 0,
  onSelectEvidence,
}) {
  const [filter, setFilter] = useState('all');
  const [focusedId, setFocusedId] = useState(null);
  const prefersReduced = useReducedMotion();
  const spanRefs = useRef(new Map());
  const pulseTimerRef = useRef(null);

  useEffect(() => {
    if (!activeEvidenceId) return;
    if (activeEvidenceId.startsWith('confirmed-') && filter === 'unclear') {
      setFilter('all');
    } else if (activeEvidenceId.startsWith('unclear-') && filter === 'confirmed') {
      setFilter('all');
    }
  }, [activeEvidenceId, filter]);

  const segments = useMemo(
    () =>
      buildHighlightedSegments(
        requestText,
        { confirmed, unclear },
        { filter, activeEvidenceId }
      ),
    [requestText, confirmed, unclear, filter, activeEvidenceId]
  );

  const counts = useMemo(() => {
    const confirmedCount = confirmed.filter((item) =>
      isValidVerifiedSpan(item?.evidenceSpan, requestText.length)
    ).length;
    const unclearCount = unclear.filter((item) =>
      isValidVerifiedSpan(item?.termSpan, requestText.length)
    ).length;
    return {
      all: confirmedCount + unclearCount,
      confirmed: confirmedCount,
      unclear: unclearCount,
    };
  }, [confirmed, unclear, requestText.length]);

  const activeDetails = useMemo(() => {
    if (!activeEvidenceId) return [];
    const matching = [];
    for (const seg of segments) {
      if (seg.type !== 'highlight') continue;
      for (const span of seg.spans) {
        if (span.id === activeEvidenceId && !matching.some((m) => m.id === span.id)) {
          matching.push(span);
        }
      }
    }
    if (matching.length > 0) return matching;

    const confirmedMatch = confirmed.find((c) => c.id === activeEvidenceId);
    if (confirmedMatch) {
      return [
        {
          id: confirmedMatch.id,
          kind: 'confirmed',
          spanRole: 'evidence',
          label: confirmedMatch.item,
          quote: confirmedMatch.evidence,
          reason: confirmedMatch.reason,
          unverified: !isValidVerifiedSpan(confirmedMatch.evidenceSpan, requestText.length),
          status: confirmedMatch.evidenceSpan?.status,
        },
      ];
    }
    const unclearMatch = unclear.find((u) => u.id === activeEvidenceId);
    if (unclearMatch) {
      return [
        {
          id: unclearMatch.id,
          kind: 'unclear',
          spanRole: isValidVerifiedSpan(unclearMatch.termSpan, requestText.length)
            ? 'term'
            : 'evidence',
          label: unclearMatch.term,
          quote: unclearMatch.evidence,
          reason: unclearMatch.reason,
          unverified: !isValidVerifiedSpan(unclearMatch.evidenceSpan, requestText.length),
          termUnverified: !isValidVerifiedSpan(unclearMatch.termSpan, requestText.length),
          status: unclearMatch.termSpan?.status || unclearMatch.evidenceSpan?.status,
        },
      ];
    }
    return [];
  }, [activeEvidenceId, segments, confirmed, unclear, requestText.length]);

  useEffect(() => {
    if (!activeEvidenceId || highlightNonce === 0) return;

    const targetEl = spanRefs.current.get(activeEvidenceId);
    if (!targetEl) return;

    targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setFocusedId(activeEvidenceId);

    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = setTimeout(() => {
      setFocusedId(null);
    }, 1800);

    return () => {
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    };
  }, [activeEvidenceId, highlightNonce]);

  const setSpanRef = (spans, el) => {
    if (!Array.isArray(spans)) return;
    for (const span of spans) {
      if (el) {
        if (!spanRefs.current.has(span.id)) {
          spanRefs.current.set(span.id, el);
        }
      } else {
        spanRefs.current.delete(span.id);
      }
    }
  };

  spanRefs.current.clear();

  const handleSegmentClick = (segment) => {
    if (!onSelectEvidence || !segment.spans?.length) return;
    const currentIndex = segment.spans.findIndex((s) => s.id === activeEvidenceId);
    const nextSpan =
      currentIndex >= 0
        ? segment.spans[(currentIndex + 1) % segment.spans.length]
        : segment.spans[0];
    onSelectEvidence(nextSpan.id);
  };

  return (
    <article className="bg-paper border border-border rounded-2xl shadow-card overflow-hidden">
      <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-canvas/55">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-plum bg-paper border border-border px-2.5 py-0.5 rounded-md">
          <Lock className="w-3 h-3 text-iris" aria-hidden="true" />
          Request Preserved
        </span>

        <div
          role="group"
          aria-label="Filter highlighted source evidence"
          className="inline-flex items-center gap-1 bg-canvas border border-border rounded-lg p-0.5"
        >
          {FILTER_OPTIONS.map((option) => {
            const isActive = filter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setFilter(option.id)}
                className={`px-2.5 py-0.5 rounded-md font-mono text-[11px] transition-colors focus:outline-none focus:ring-2 focus:ring-iris ${
                  isActive
                    ? 'bg-paper text-plum font-medium shadow-sm'
                    : 'text-muted hover:text-plum'
                }`}
              >
                {option.label} ({counts[option.id]})
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-5 sm:p-6">
        <p className="text-base leading-[1.85] text-plum whitespace-pre-wrap break-words">
          {segments.map((segment, index) => {
            if (segment.type === 'text') {
              return <span key={`${segment.start}-${segment.end}-${index}`}>{segment.content}</span>;
            }

            const isActive = segment.spans.some((s) => s.id === activeEvidenceId);
            const isPulsing = segment.spans.some((s) => s.id === focusedId);
            const isUnclearPrimary = segment.primaryKind === 'unclear';
            const overlapLabel = segment.hasOverlap
              ? `, overlaps with ${segment.spans.length} evidence items`
              : '';
            const primaryLabel = segment.spans[0]?.label || 'Evidence';

            const colorClasses = isUnclearPrimary
              ? 'bg-unclear-bg text-unclear-text border-b-2 border-unclear-text/60'
              : 'bg-confirmed-bg text-confirmed-text border-b-2 border-confirmed-text/60';

            const overlapBorderClass = segment.hasOverlap
              ? 'border-t border-t-confirmed-text/50'
              : '';

            const activeClasses = isActive
              ? 'ring-2 ring-iris ring-offset-1 ring-offset-paper'
              : 'hover:brightness-95';

            const pulseClasses = isPulsing
              ? 'outline outline-2 outline-coral evidence-focus-sweep'
              : '';

            return (
              <button
                key={`${segment.start}-${segment.end}-${index}`}
                ref={(el) => setSpanRef(segment.spans, el)}
                type="button"
                aria-pressed={isActive}
                aria-label={`${isUnclearPrimary ? 'Unclear term' : 'Confirmed quote'}: ${primaryLabel}${overlapLabel}. Activate to inspect details.`}
                onClick={() => handleSegmentClick(segment)}
                className={`inline font-inherit font-medium text-left px-0.5 py-0 rounded-sm cursor-pointer transition-all focus:outline-none focus:ring-2 focus:ring-iris ${colorClasses} ${overlapBorderClass} ${activeClasses} ${pulseClasses}`}
              >
                {segment.content}
              </button>
            );
          })}
        </p>

        <AnimatePresence initial={false}>
          {activeDetails.length > 0 && (
            <motion.div
              key={activeEvidenceId || 'active-evidence'}
              role="region"
              aria-label="Selected source evidence details"
              variants={prefersReduced ? undefined : PANEL_COLLAPSE_VARIANTS}
              initial={prefersReduced ? { opacity: 0 } : 'hidden'}
              animate={prefersReduced ? { opacity: 1 } : 'visible'}
              exit={prefersReduced ? { opacity: 0 } : 'exit'}
              className="mt-5 p-4 rounded-xl border border-iris/25 bg-iris-soft/50 shadow-card space-y-2"
            >
            {activeDetails.map((detail) => {
              const isUnclear = detail.kind === 'unclear';
              return (
                <div key={detail.id} className="space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isUnclear ? (
                        <AlertTriangle
                          className="w-3.5 h-3.5 text-unclear-text shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <CheckCircle2
                          className="w-3.5 h-3.5 text-confirmed-text shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={`font-mono text-[11px] font-medium uppercase tracking-wider ${
                          isUnclear ? 'text-unclear-text' : 'text-confirmed-text'
                        }`}
                      >
                        {isUnclear ? 'Unclear term' : 'Confirmed quote'}
                      </span>
                      <span className="text-xs font-semibold text-plum">{detail.label}</span>
                    </div>

                    {onSelectEvidence && (
                      <button
                        type="button"
                        onClick={() => onSelectEvidence(null)}
                        aria-label="Close evidence details"
                        className="p-1 rounded-md text-muted hover:text-plum hover:bg-paper transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <p className="text-xs sm:text-[13px] text-plum/90 leading-relaxed">
                    {detail.reason}
                  </p>

                  {detail.unverified && (
                    <p className="text-xs text-missing-text font-medium">
                      Exact position not verified ({detail.status === 'ambiguous' ? 'multiple identical occurrences' : 'quote not found verbatim'}). Not highlighted in source text.
                    </p>
                  )}

                  {!detail.unverified && detail.termUnverified && (
                    <p className="text-xs text-unclear-text">
                      The surrounding quote is verified verbatim, but the exact term position could not be pinpointed unambiguously.
                    </p>
                  )}
                </div>
              );
            })}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-5 pt-4 border-t border-border space-y-1.5">
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block w-2.5 h-2.5 rounded-sm bg-confirmed-bg border border-confirmed-text/50"
                aria-hidden="true"
              />
              Verified quote (confirmed)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block w-2.5 h-2.5 rounded-sm bg-unclear-bg border border-unclear-text/50"
                aria-hidden="true"
              />
              Verified unclear term
            </span>
          </div>
          <p className="text-xs text-muted leading-relaxed">
            Original text is preserved verbatim. A highlighted match confirms the wording exists—it
            does not guarantee the AI interpretation is correct. Select any highlight or panel item to
            review it.
          </p>
        </div>
      </div>
    </article>
  );
}
