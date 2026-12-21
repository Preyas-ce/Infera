import { CheckCircle2, AlertTriangle, CircleSlash } from 'lucide-react';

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
      className={`bg-paper border border-border rounded-lg overflow-hidden border-l-[3px] ${accentBorder}`}
    >
      <div
        className={`px-5 py-3 border-b border-border flex items-center justify-between gap-3 ${headerBg}`}
      >
        <div className={`flex items-center gap-2 font-mono text-xs font-medium uppercase tracking-wider ${accentText}`}>
          <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{label}</span>
        </div>
        <span className={`font-mono text-xs font-medium ${accentText}`}>
          {String(count).padStart(2, '0')}
        </span>
      </div>
      <div className="divide-y divide-border">{children}</div>
    </section>
  );
}

export default function ClassificationPanel({
  confirmed = [],
  unclear = [],
  missing = [],
}) {
  return (
    <div className="space-y-5">
      {/* CONFIRMED */}
      <SectionCard
        label="CONFIRMED"
        count={confirmed.length}
        icon={CheckCircle2}
        headerBg="bg-confirmed-bg/70"
        accentText="text-confirmed-text"
        accentBorder="border-l-confirmed-text"
      >
        {confirmed.length === 0 ? (
          <p className="px-5 py-5 text-sm text-muted leading-relaxed">
            No requirements were stated with enough specificity to mark as confirmed.
          </p>
        ) : (
          confirmed.map((entry, index) => (
            <div key={`${entry.item}-${index}`} className="px-5 py-4 space-y-2">
              <p className="text-sm font-semibold text-ink leading-snug">{entry.item}</p>
              <blockquote className="font-mono text-xs text-confirmed-text bg-confirmed-bg/60 border border-confirmed-text/15 rounded px-2.5 py-1.5 inline-block max-w-full break-words">
                &ldquo;{entry.evidence}&rdquo;
              </blockquote>
              <p className="text-xs text-muted leading-relaxed">{entry.reason}</p>
            </div>
          ))
        )}
      </SectionCard>

      {/* UNCLEAR */}
      <SectionCard
        label="UNCLEAR"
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
          unclear.map((entry, index) => (
            <div key={`${entry.term}-${index}`} className="px-5 py-4 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-medium text-unclear-text bg-unclear-bg px-2 py-0.5 rounded">
                  {entry.term}
                </span>
              </div>
              <blockquote className="font-mono text-xs text-muted bg-canvas border border-border rounded px-2.5 py-1.5 inline-block max-w-full break-words">
                &ldquo;{entry.evidence}&rdquo;
              </blockquote>
              <p className="text-xs text-muted leading-relaxed">{entry.reason}</p>
            </div>
          ))
        )}
      </SectionCard>

      {/* MISSING */}
      <SectionCard
        label="MISSING"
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
                <p className="text-sm font-semibold text-ink leading-snug">{entry.category}</p>
                <span className="font-mono text-[11px] text-missing-text bg-missing-bg border border-missing-text/15 rounded px-2 py-0.5">
                  Absent from request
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
