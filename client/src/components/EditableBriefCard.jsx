import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { copyToClipboard, formatBriefMarkdown } from '../utils/formatters.js';

export default function EditableBriefCard({
  brief,
  onChange,
  meta = null,
  onSelectEvidence,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const overview = brief?.overview ?? '';
  const overviewStatus = brief?.overviewStatus ?? 'ai_draft_needs_review';
  const overviewNote = brief?.overviewNote ?? '';
  const overviewDraft = brief?.overviewDraft ?? null;
  const deliverables = Array.isArray(brief?.confirmedDeliverables)
    ? brief.confirmedDeliverables
    : [];
  const confirmedDeliverableItems = Array.isArray(brief?.confirmedDeliverableItems)
    ? brief.confirmedDeliverableItems
    : [];
  const unverifiedDeliverableItems = Array.isArray(brief?.unverifiedDeliverableItems)
    ? brief.unverifiedDeliverableItems
    : [];
  const unverifiedSuggestions = Array.isArray(brief?.unverifiedSuggestions)
    ? brief.unverifiedSuggestions
    : [];
  const unresolvedNote = brief?.unresolvedNote ?? '';
  const hasNoVerifiedConfirmed = meta ? meta.verifiedConfirmedCount === 0 : false;
  const hasPartialUnverified = meta
    ? meta.verifiedConfirmedCount > 0 &&
      (meta.unverifiedConfirmedCount > 0 ||
        (meta.unverifiedDeliverableCount ?? 0) > 0 ||
        (meta.downgradedChecklistCount ?? 0) > 0)
    : false;

  const formatUnverifiedReason = (reason) => {
    switch (reason) {
      case 'no_supporting_evidence':
        return 'No supporting source quote';
      case 'quote_not_found':
        return 'Quote not found verbatim';
      case 'ambiguous_quote':
        return 'Multiple identical quote matches';
      case 'not_linked_to_confirmed':
        return 'Not linked to a verified confirmed requirement';
      default:
        return 'Source evidence unverified';
    }
  };

  const handleCopyBrief = async () => {
    try {
      await copyToClipboard(formatBriefMarkdown(brief));
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const updateField = (field, value) => {
    onChange({
      ...brief,
      [field]: value,
    });
  };

  const handleDeliverableChange = (index, value) => {
    const next = [...deliverables];
    next[index] = value;
    updateField('confirmedDeliverables', next);
  };

  const handleAddDeliverable = () => {
    updateField('confirmedDeliverables', [...deliverables, '']);
  };

  const handleRemoveDeliverable = (index) => {
    updateField(
      'confirmedDeliverables',
      deliverables.filter((_, i) => i !== index)
    );
  };

  const toggleEditing = () => {
    if (isEditing) {
      // Strip blank lines when exiting edit mode
      updateField(
        'confirmedDeliverables',
        deliverables.map((item) => item.trim()).filter(Boolean)
      );
    }
    setIsEditing((prev) => !prev);
  };

  return (
    <section className="bg-paper border border-border rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-border bg-canvas/40 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-forest">
            Project Brief
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleEditing}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
              isEditing
                ? 'bg-forest text-paper border-forest hover:bg-forest/90'
                : 'bg-paper text-ink border-border hover:border-ink/40'
            }`}
          >
            {isEditing ? (
              <>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                Done
              </>
            ) : (
              <>
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                Edit
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleCopyBrief}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
              copied
                ? 'bg-confirmed-bg text-confirmed-text border-confirmed-text/30'
                : 'bg-paper text-ink border-border hover:border-forest/60'
            }`}
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                Copy Brief
              </>
            )}
          </button>
        </div>
      </div>

      <div className="p-6 space-y-6">
        {hasNoVerifiedConfirmed && (
          <div
            role="alert"
            className="rounded-md border border-unclear-text/30 bg-unclear-bg/70 px-4 py-3 text-xs sm:text-sm text-unclear-text leading-relaxed"
          >
            <strong>Requirements still need clarification.</strong> No confirmed requirements were
            verified against exact quotes in the original request. Do not treat unverified items as
            agreed scope.
          </div>
        )}

        {hasPartialUnverified && (
          <div
            role="status"
            className="rounded-md border border-unclear-text/25 bg-unclear-bg/50 px-4 py-3 text-xs text-unclear-text leading-relaxed"
          >
            {meta.unverifiedConfirmedCount} proposed confirmed{' '}
            {meta.unverifiedConfirmedCount === 1 ? 'item could' : 'items could'} not be verified
            verbatim in the original request. Review carefully before finalizing this brief.
          </div>
        )}

        {/* Project Overview */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-mono text-[11px] uppercase tracking-wider text-muted">
              Project Overview
            </h2>
            {!isEditing && (
              <span
                className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded ${
                  overviewStatus === 'ai_draft_from_verified_quotes'
                    ? 'bg-confirmed-bg text-confirmed-text'
                    : 'bg-unclear-bg text-unclear-text'
                }`}
              >
                {overviewStatus === 'ai_draft_from_verified_quotes'
                  ? 'AI draft · verified quotes'
                  : overviewStatus === 'unverified_no_confirmed_evidence'
                  ? 'To be confirmed'
                  : 'AI draft · needs review'}
              </span>
            )}
          </div>
          {isEditing ? (
            <textarea
              rows={3}
              value={overview}
              onChange={(event) => updateField('overview', event.target.value)}
              placeholder="Summarize confirmed project details..."
              className="w-full p-3 rounded-md border border-border bg-canvas/40 text-sm text-ink leading-relaxed focus:outline-none focus:border-forest resize-y"
            />
          ) : (
            <div className="space-y-2">
              <p className="text-sm sm:text-[15px] text-ink leading-relaxed whitespace-pre-wrap">
                {overview || 'To be confirmed.'}
              </p>
              {overviewNote && (
                <p className="text-xs text-muted leading-relaxed">{overviewNote}</p>
              )}
              {overviewDraft && (
                <div className="rounded-md border border-border bg-canvas/70 px-3.5 py-2.5 space-y-1">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
                    Withheld AI overview draft (unverified)
                  </p>
                  <p className="text-xs text-muted leading-relaxed whitespace-pre-wrap">
                    {overviewDraft}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Confirmed Deliverables */}
        <div className="space-y-2.5 pt-5 border-t border-border">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-mono text-[11px] uppercase tracking-wider text-muted">
              Confirmed Deliverables
            </h2>
            {isEditing && (
              <button
                type="button"
                onClick={handleAddDeliverable}
                className="inline-flex items-center gap-1 text-xs font-medium text-forest hover:text-forest/80"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add item
              </button>
            )}
          </div>

          {isEditing ? (
            <div className="space-y-2">
              {deliverables.length === 0 ? (
                <p className="text-xs text-muted italic">
                  No deliverables listed. Click &ldquo;Add item&rdquo; to include one.
                </p>
              ) : (
                deliverables.map((item, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={item}
                      onChange={(event) => handleDeliverableChange(index, event.target.value)}
                      placeholder="Deliverable description..."
                      className="flex-1 px-3 py-2 rounded-md border border-border bg-canvas/40 text-sm text-ink focus:outline-none focus:border-forest"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveDeliverable(index)}
                      aria-label={`Remove deliverable ${index + 1}`}
                      className="p-2 rounded-md border border-border text-muted hover:text-missing-text hover:border-missing-text/40 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))
              )}
            </div>
          ) : deliverables.length === 0 ? (
            <p className="text-sm text-muted">To be confirmed.</p>
          ) : (
            <ul className="space-y-2">
              {deliverables.map((item, index) => {
                const prov =
                  confirmedDeliverableItems[index]?.text === item
                    ? confirmedDeliverableItems[index]
                    : confirmedDeliverableItems.find((d) => d.text === item);
                const linkedId = prov?.linkedConfirmedIds?.[0] || null;

                return (
                  <li
                    key={prov?.id || `${item}-${index}`}
                    className="flex items-start gap-2.5 text-sm text-ink leading-relaxed"
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-confirmed-text mt-2 shrink-0"
                      aria-hidden="true"
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>{item}</span>
                        {prov && (
                          <button
                            type="button"
                            onClick={() => linkedId && onSelectEvidence?.(linkedId)}
                            className="font-mono text-[10px] uppercase tracking-wider text-confirmed-text bg-confirmed-bg border border-confirmed-text/20 rounded px-2 py-0.5 hover:brightness-95 transition-all focus:outline-none focus:ring-2 focus:ring-forest"
                          >
                            Evidence-backed
                          </button>
                        )}
                      </div>
                      {prov?.evidence && (
                        <p className="font-mono text-[11px] text-muted break-words">
                          Quote: &ldquo;{prov.evidence}&rdquo;
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {!isEditing &&
            (unverifiedDeliverableItems.length > 0 || unverifiedSuggestions.length > 0) && (
              <div className="mt-4 rounded-md border border-border bg-canvas/70 px-3.5 py-3 space-y-2">
                <p className="font-mono text-[10px] uppercase tracking-wider text-unclear-text">
                  Unverified suggestions — human review required (excluded from confirmed brief)
                </p>
                <ul className="space-y-2">
                  {unverifiedDeliverableItems.length > 0
                    ? unverifiedDeliverableItems.map((entry) => (
                        <li key={entry.id} className="text-xs text-ink/90 space-y-0.5">
                          <p className="font-medium">{entry.text}</p>
                          <p className="text-muted">
                            {formatUnverifiedReason(entry.unverifiedReason)}
                            {entry.evidence ? ` · Proposed quote: “${entry.evidence}”` : ''}
                          </p>
                        </li>
                      ))
                    : unverifiedSuggestions.map((item, index) => (
                        <li key={`${item}-${index}`} className="text-xs text-muted">
                          {item}
                        </li>
                      ))}
                </ul>
              </div>
            )}
        </div>

        {/* Unresolved Fields */}
        <div className="space-y-2 pt-5 border-t border-border">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-mono text-[11px] uppercase tracking-wider text-unclear-text">
              Unresolved Fields
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-unclear-bg text-unclear-text">
              To be confirmed
            </span>
          </div>
          {isEditing ? (
            <textarea
              rows={2}
              value={unresolvedNote}
              onChange={(event) => updateField('unresolvedNote', event.target.value)}
              placeholder="Note unresolved scope, timeline, or requirements..."
              className="w-full p-3 rounded-md border border-border bg-unclear-bg/30 text-sm text-ink leading-relaxed focus:outline-none focus:border-unclear-text resize-y"
            />
          ) : (
            <p className="text-sm text-ink/90 leading-relaxed bg-unclear-bg/50 border border-unclear-text/15 rounded-md px-3.5 py-2.5 whitespace-pre-wrap">
              {unresolvedNote || 'To be confirmed.'}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
