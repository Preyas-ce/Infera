import { CheckCircle2, AlertTriangle, CircleSlash, ShieldAlert } from 'lucide-react';
import {
  AI_TRANSLATION_LABEL,
  normalizeEvidenceTranslation,
} from '../utils/languageLabels.js';

function EvidenceTranslationNote({ translation }) {
  const text = normalizeEvidenceTranslation(translation);
  if (!text) return null;

  return (
    <div className="rounded-md border border-dashed border-iris/30 bg-iris-soft/35 px-2.5 py-1.5 space-y-0.5">
      <p className="font-mono text-[10px] uppercase tracking-wider text-iris-deep font-medium">
        {AI_TRANSLATION_LABEL}
      </p>
      <p className="text-xs text-plum/85 leading-relaxed break-words">{text}</p>
    </div>
  );
}

function SectionCard({
  label,
  count,
  icon: Icon,
  headerBg,
  accentText,
  accentBorder,
  children,
}) {
  return (
    <section
      className={`bg-paper border border-border rounded-2xl shadow-card overflow-hidden border-l-[3px] ${accentBorder}`}
    >
      <div
        className={`px-5 py-3 border-b border-border flex items-center justify-between gap-3 ${headerBg}`}
      >
        <div
          className={`flex items-center gap-2 font-mono text-xs font-medium uppercase tracking-wider ${accentText}`}
        >
          <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </div>
        <span className={`font-mono text-xs font-medium tabular-nums ${accentText}`}>
          {String(count).padStart(2, '0')}
        </span>
      </div>
      <div className="divide-y divide-border">{children}</div>
    </section>
  );
}

function VerificationBadge({ span, label = 'Quote verified', unverifiedLabel = 'Unverified quote' }) {
  if (span?.verified) {
    return (
      <span className="font-mono text-[11px] text-confirmed-text bg-confirmed-bg border border-confirmed-text/20 rounded-md px-2 py-0.5">
        {label}
      </span>
    );
  }

  const reason =
    span?.status === 'ambiguous'
      ? 'Multiple matches'
      : span?.status === 'not_found'
      ? 'Not found verbatim'
      : 'Position unverified';

  return (
    <span className="font-mono text-[11px] text-missing-text bg-missing-bg border border-missing-text/20 rounded-md px-2 py-0.5">
      {unverifiedLabel}: {reason}
    </span>
  );
}

export default function ClassificationPanel({
  confirmed = [],
  unclear = [],
  missing = [],
  activeEvidenceId = null,
  onSelectEvidence,
}) {
  const verifiedConfirmedCount = confirmed.filter((entry) => entry?.evidenceSpan?.verified).length;

  return (
    <div className="space-y-5">
      {/* CONFIRMED */}
      <SectionCard
        label="Confirmed"
        count={confirmed.length}
        icon={CheckCircle2}
        headerBg="bg-confirmed-bg/70"
        accentText="text-confirmed-text"
        accentBorder="border-l-confirmed-text"
      >
        {confirmed.length === 0 ? (
          <div className="px-5 py-5 space-y-1.5">
            <p className="text-sm font-medium text-plum leading-relaxed">
              No confirmed requirements yet.
            </p>
            <p className="text-xs text-muted leading-relaxed">
              Requirements still need clarification before committing to scope or deliverables.
            </p>
          </div>
        ) : (
          <>
            {verifiedConfirmedCount === 0 && (
              <div
                role="alert"
                className="px-5 py-3 bg-unclear-bg/65 border-b border-unclear-text/20 flex items-start gap-2 text-xs text-unclear-text leading-relaxed"
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  None of these items could be verified verbatim in the original request. Do not
                  treat them as confirmed without human review.
                </span>
              </div>
            )}
            {confirmed.map((entry, index) => {
              const id = entry.id || `confirmed-${index + 1}`;
              const isSelected = activeEvidenceId === id;
              const isVerified = Boolean(entry?.evidenceSpan?.verified);

              return (
                <div
                  key={id}
                  className={`transition-colors ${
                    isSelected ? 'bg-iris-soft/60' : 'bg-paper'
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectEvidence?.(id)}
                    className="w-full text-left px-5 py-4 space-y-2 hover:bg-canvas/55 transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-iris"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-plum leading-snug">{entry.item}</p>
                      <VerificationBadge span={entry.evidenceSpan} />
                    </div>

                    <blockquote
                      className={`font-mono text-xs rounded-md px-2.5 py-1.5 inline-block max-w-full break-words border ${
                        isVerified
                          ? 'text-confirmed-text bg-confirmed-bg/60 border-confirmed-text/20'
                          : 'text-muted bg-canvas border-border'
                      }`}
                    >
                      &ldquo;{entry.evidence}&rdquo;
                    </blockquote>

                    <EvidenceTranslationNote translation={entry.evidenceTranslation} />

                    <p className="text-xs text-muted leading-relaxed">
                      <span className="font-medium text-plum/85">AI interpretation:</span>{' '}
                      {entry.reason}
                    </p>
                  </button>
                </div>
              );
            })}
          </>
        )}
      </SectionCard>

      {/* UNCLEAR */}
      <SectionCard
        label="Unclear"
        count={unclear.length}
        icon={AlertTriangle}
        headerBg="bg-unclear-bg/80"
        accentText="text-unclear-text"
        accentBorder="border-l-unclear-text"
      >
        {unclear.length === 0 ? (
          <p className="px-5 py-5 text-sm text-muted leading-relaxed">
            No vague or subjective terms were flagged in this request.
          </p>
        ) : (
          unclear.map((entry, index) => {
            const id = entry.id || `unclear-${index + 1}`;
            const isSelected = activeEvidenceId === id;
            const termVerified = Boolean(entry?.termSpan?.verified);
            const evidenceVerified = Boolean(entry?.evidenceSpan?.verified);

            return (
              <div
                key={id}
                className={`transition-colors ${isSelected ? 'bg-iris-soft/60' : 'bg-paper'}`}
              >
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectEvidence?.(id)}
                  className="w-full text-left px-5 py-4 space-y-2 hover:bg-canvas/55 transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-iris"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-unclear-text bg-unclear-bg px-2 py-0.5 rounded-md">
                      {entry.term}
                    </span>

                    {termVerified ? (
                      <VerificationBadge span={entry.termSpan} label="Term located" />
                    ) : evidenceVerified ? (
                      <VerificationBadge
                        span={entry.termSpan}
                        unverifiedLabel="Quote verified, term"
                      />
                    ) : (
                      <VerificationBadge span={entry.evidenceSpan} />
                    )}
                  </div>

                  <blockquote className="font-mono text-xs text-muted bg-canvas border border-border rounded-md px-2.5 py-1.5 inline-block max-w-full break-words">
                    &ldquo;{entry.evidence}&rdquo;
                  </blockquote>

                  <EvidenceTranslationNote translation={entry.evidenceTranslation} />

                  <p className="text-xs text-muted leading-relaxed">
                    <span className="font-medium text-plum/85">AI interpretation:</span>{' '}
                    {entry.reason}
                  </p>
                </button>
              </div>
            );
          })
        )}
      </SectionCard>

      {/* MISSING */}
      <SectionCard
        label="Missing"
        count={missing.length}
        icon={CircleSlash}
        headerBg="bg-missing-bg/80"
        accentText="text-missing-text"
        accentBorder="border-l-missing-text"
      >
        {missing.length === 0 ? (
          <p className="px-5 py-5 text-sm text-muted leading-relaxed">
            No critical project details appear to be missing.
          </p>
        ) : (
          missing.map((entry, index) => (
            <div key={`${entry.category}-${index}`} className="px-5 py-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-plum leading-snug">{entry.category}</p>
                <span className="font-mono text-[11px] text-missing-text bg-missing-bg border border-missing-text/20 rounded-md px-2 py-0.5">
                  To be confirmed
                </span>
              </div>
              <p className="text-xs text-muted leading-relaxed">{entry.reason}</p>
            </div>
          ))
        )}
      </SectionCard>
    </div>
  );
}
