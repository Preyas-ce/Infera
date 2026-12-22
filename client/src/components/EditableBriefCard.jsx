import { useState } from 'react';
import { Check, Copy, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { formatBriefMarkdown } from '../utils/formatters.js';
import {
  applyDeliverableTextEdit,
  cloneEditableBrief,
  createUserDeliverable,
  isBriefDirty,
} from '../utils/editingState.js';
import { useCopyFeedback } from '../hooks/useCopyFeedback.js';

function formatUnverifiedReason(reason) {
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
}

function DeliverableBadge({ item, onSelectEvidence }) {
  if (item.sourceType === 'user_added') {
    return (
      <span className="font-mono text-[10px] uppercase tracking-wider text-iris-deep bg-iris-soft border border-iris/20 rounded-md px-2 py-0.5 shrink-0">
        User-added · unverified
      </span>
    );
  }
  if (item.sourceType === 'user_edited') {
    return (
      <span className="font-mono text-[10px] uppercase tracking-wider text-unclear-text bg-unclear-bg border border-unclear-text/20 rounded-md px-2 py-0.5 shrink-0">
        User-edited · review quote
      </span>
    );
  }
  if (item.provenanceStatus === 'evidence_backed') {
    const linkedId = item.linkedConfirmedIds?.[0] || null;
    return (
      <button
        type="button"
        onClick={() => linkedId && onSelectEvidence?.(linkedId)}
        className="font-mono text-[10px] uppercase tracking-wider text-confirmed-text bg-confirmed-bg border border-confirmed-text/20 rounded-md px-2 py-0.5 hover:brightness-95 transition-all focus:outline-none focus:ring-2 focus:ring-iris shrink-0"
      >
        Evidence-backed
      </button>
    );
  }
  return (
    <span className="font-mono text-[10px] uppercase tracking-wider text-muted bg-canvas border border-border rounded-md px-2 py-0.5 shrink-0">
      Unverified
    </span>
  );
}

export default function EditableBriefCard({
  brief,
  onSave,
  onResetToBaseline,
  meta = null,
  onSelectEvidence,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const { copiedTarget, copyError, triggerCopy } = useCopyFeedback();

  const currentBrief = isEditing && draft ? draft : brief;
  const overview = currentBrief?.overview ?? '';
  const overviewStatus = currentBrief?.overviewStatus ?? 'ai_draft_needs_review';
  const overviewNote = currentBrief?.overviewNote ?? '';
  const overviewDraft = currentBrief?.overviewDraft ?? null;
  const deliverableItems = Array.isArray(currentBrief?.deliverableItems)
    ? currentBrief.deliverableItems
    : [];
  const unverifiedDeliverableItems = Array.isArray(currentBrief?.unverifiedDeliverableItems)
    ? currentBrief.unverifiedDeliverableItems
    : [];
  const unverifiedSuggestions = Array.isArray(currentBrief?.unverifiedSuggestions)
    ? currentBrief.unverifiedSuggestions
    : [];
  const unresolvedNote = currentBrief?.unresolvedNote ?? '';

  const dirty = isBriefDirty(brief);
  const hasNoVerifiedConfirmed = meta ? meta.verifiedConfirmedCount === 0 : false;
  const hasPartialUnverified = meta
    ? meta.verifiedConfirmedCount > 0 &&
      (meta.unverifiedConfirmedCount > 0 ||
        (meta.unverifiedDeliverableCount ?? 0) > 0 ||
        (meta.downgradedChecklistCount ?? 0) > 0)
    : false;

  const enterEditMode = () => {
    setDraft(cloneEditableBrief(brief));
    setConfirmingReset(false);
    setIsEditing(true);
  };

  const handleCancel = () => {
    setDraft(null);
    setIsEditing(false);
  };

  const handleSave = () => {
    if (!draft) {
      setIsEditing(false);
      return;
    }
    const cleanedItems = draft.deliverableItems
      .map((item) => ({ ...item, text: item.text.trim() }))
      .filter((item) => item.text.length > 0);

    const saved = {
      ...draft,
      overviewEdited: draft.overview !== draft.originalOverview,
      unresolvedNoteEdited: draft.unresolvedNote !== draft.originalUnresolvedNote,
      deliverableItems: cleanedItems,
      confirmedDeliverables: cleanedItems.map((d) => d.text),
    };
    onSave(saved);
    setDraft(null);
    setIsEditing(false);
  };

  const handleRequestReset = () => {
    if (dirty || isEditing) {
      setConfirmingReset(true);
    } else {
      onResetToBaseline?.();
    }
  };

  const handleConfirmReset = () => {
    setDraft(null);
    setIsEditing(false);
    setConfirmingReset(false);
    onResetToBaseline?.();
  };

  const updateDraftField = (field, value) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
  };

  const handleDeliverableChange = (id, nextText) => {
    setDraft((prev) => {
      const nextItems = prev.deliverableItems.map((item) =>
        item.id === id ? applyDeliverableTextEdit(item, nextText) : item
      );
      return {
        ...prev,
        deliverableItems: nextItems,
        confirmedDeliverables: nextItems.map((d) => d.text),
      };
    });
  };

  const handleAddDeliverable = () => {
    setDraft((prev) => {
      const nextItems = [...prev.deliverableItems, createUserDeliverable('')];
      return {
        ...prev,
        deliverableItems: nextItems,
        confirmedDeliverables: nextItems.map((d) => d.text),
      };
    });
  };

  const handleRemoveDeliverable = (id) => {
    setDraft((prev) => {
      const nextItems = prev.deliverableItems.filter((item) => item.id !== id);
      return {
        ...prev,
        deliverableItems: nextItems,
        confirmedDeliverables: nextItems.map((d) => d.text),
      };
    });
  };

  return (
    <section className="bg-paper border border-border rounded-2xl shadow-card overflow-hidden">
      <div className="px-5 py-3.5 border-b border-border bg-canvas/55 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-plum">
            Project Brief
          </span>
          {dirty && !isEditing && (
            <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-unclear-bg text-unclear-text">
              Edited
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isEditing ? (
            <>
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border bg-paper text-plum border-border hover:border-iris/50 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border bg-iris text-paper border-iris hover:bg-iris-deep transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                Save Changes
              </button>
            </>
          ) : (
            <>
              {dirty && (
                <button
                  type="button"
                  onClick={handleRequestReset}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border bg-paper text-muted border-border hover:text-plum hover:border-iris/50 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset to AI Draft
                </button>
              )}

              <button
                type="button"
                onClick={enterEditMode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border bg-paper text-plum border-border hover:border-iris/50 hover:bg-iris-soft/50 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
              >
                <Pencil className="w-3.5 h-3.5 text-iris" aria-hidden="true" />
                Edit
              </button>

              <button
                type="button"
                onClick={() => triggerCopy('brief', formatBriefMarkdown(brief))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors focus:outline-none focus:ring-2 focus:ring-iris ${
                  copiedTarget === 'brief'
                    ? 'bg-confirmed-bg text-confirmed-text border-confirmed-text/30'
                    : 'bg-paper text-plum border-border hover:border-iris/60'
                }`}
              >
                {copiedTarget === 'brief' ? (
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
            </>
          )}
        </div>
      </div>

      {copyError && (
        <div
          role="alert"
          className="px-5 py-2.5 bg-missing-bg border-b border-missing-text/20 text-xs text-missing-text"
        >
          {copyError}
        </div>
      )}

      {confirmingReset && (
        <div
          role="alert"
          className="px-5 py-3 bg-unclear-bg/70 border-b border-unclear-text/25 flex flex-wrap items-center justify-between gap-3 text-xs text-plum"
        >
          <span>Restore the original AI-generated brief? Your current brief edits will be replaced.</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmingReset(false)}
              className="px-2.5 py-1 rounded-md border border-border bg-paper text-plum hover:border-iris/50"
            >
              Keep Edits
            </button>
            <button
              type="button"
              onClick={handleConfirmReset}
              className="px-2.5 py-1 rounded-md border border-missing-text/40 bg-missing-bg text-missing-text font-medium hover:brightness-95"
            >
              Restore AI Draft
            </button>
          </div>
        </div>
      )}

      <div className="p-5 sm:p-7 space-y-7">
        {hasNoVerifiedConfirmed && (
          <div
            role="alert"
            className="rounded-xl border border-unclear-text/30 bg-unclear-bg/70 px-4 py-3 text-xs sm:text-sm text-unclear-text leading-relaxed"
          >
            <strong>Requirements still need clarification.</strong> No confirmed requirements were
            verified against exact quotes in the original request. Do not treat unverified items as
            agreed scope.
          </div>
        )}

        {hasPartialUnverified && (
          <div
            role="status"
            className="rounded-xl border border-unclear-text/25 bg-unclear-bg/50 px-4 py-3 text-xs text-unclear-text leading-relaxed"
          >
            {meta.unverifiedConfirmedCount} proposed confirmed{' '}
            {meta.unverifiedConfirmedCount === 1 ? 'item could' : 'items could'} not be verified
            verbatim in the original request. Review carefully before finalizing this brief.
          </div>
        )}

        {/* Project Overview */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="brief-overview-input"
              className="font-mono text-[11px] uppercase tracking-wider text-muted"
            >
              Project Overview
            </label>
            {!isEditing && (
              <span
                className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md ${
                  currentBrief?.overviewEdited
                    ? 'bg-unclear-bg text-unclear-text'
                    : overviewStatus === 'ai_draft_from_verified_quotes'
                    ? 'bg-confirmed-bg text-confirmed-text'
                    : 'bg-unclear-bg text-unclear-text'
                }`}
              >
                {currentBrief?.overviewEdited
                  ? 'User-edited'
                  : overviewStatus === 'ai_draft_from_verified_quotes'
                  ? 'AI draft · verified quotes'
                  : overviewStatus === 'unverified_no_confirmed_evidence'
                  ? 'To be confirmed'
                  : 'AI draft · needs review'}
              </span>
            )}
          </div>
          {isEditing ? (
            <textarea
              id="brief-overview-input"
              rows={3}
              value={overview}
              onChange={(event) => updateDraftField('overview', event.target.value)}
              placeholder="Summarize confirmed project details..."
              className="w-full p-3.5 rounded-xl border border-border bg-canvas/45 text-sm text-plum leading-relaxed focus:outline-none focus:border-iris focus:ring-2 focus:ring-iris/15 resize-y"
            />
          ) : (
            <div className="space-y-2">
              <p className="text-[15px] text-plum leading-relaxed whitespace-pre-wrap">
                {overview || 'To be confirmed.'}
              </p>
              {overviewNote && !currentBrief?.overviewEdited && (
                <p className="text-xs text-muted leading-relaxed">{overviewNote}</p>
              )}
              {overviewDraft && (
                <div className="rounded-xl border border-border bg-canvas/70 px-3.5 py-2.5 space-y-1">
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
        <div className="space-y-3 pt-6 border-t border-border">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-mono text-[11px] uppercase tracking-wider text-muted">
              Confirmed Deliverables
            </h2>
            {isEditing && (
              <button
                type="button"
                onClick={handleAddDeliverable}
                className="inline-flex items-center gap-1 text-xs font-medium text-iris hover:text-iris-deep focus:outline-none focus:ring-2 focus:ring-iris rounded-md px-2 py-0.5"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add deliverable
              </button>
            )}
          </div>

          {isEditing ? (
            <div className="space-y-3">
              {deliverableItems.length === 0 ? (
                <p className="text-xs text-muted italic">
                  No deliverables listed. Click &ldquo;Add deliverable&rdquo; to include one.
                </p>
              ) : (
                deliverableItems.map((item, index) => (
                  <div key={item.id} className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        aria-label={`Deliverable ${index + 1}`}
                        value={item.text}
                        onChange={(event) => handleDeliverableChange(item.id, event.target.value)}
                        placeholder="Deliverable description..."
                        className="flex-1 px-3.5 py-2 rounded-xl border border-border bg-canvas/45 text-sm text-plum focus:outline-none focus:border-iris focus:ring-2 focus:ring-iris/15"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveDeliverable(item.id)}
                        aria-label={`Remove deliverable ${index + 1}`}
                        className="p-2 rounded-lg border border-border text-muted hover:text-missing-text hover:border-missing-text/40 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pl-1">
                      <DeliverableBadge item={item} onSelectEvidence={onSelectEvidence} />
                      {item.sourceType === 'user_edited' && item.evidence && (
                        <span className="text-[11px] text-muted">
                          Original quote no longer proves edited wording.
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : deliverableItems.length === 0 ? (
            <p className="text-sm text-muted">To be confirmed.</p>
          ) : (
            <ul className="space-y-3">
              {deliverableItems.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start gap-2.5 text-sm text-plum leading-relaxed"
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full mt-2 shrink-0 ${
                      item.sourceType === 'evidence_backed'
                        ? 'bg-confirmed-text'
                        : item.sourceType === 'user_edited'
                        ? 'bg-unclear-text'
                        : 'bg-iris'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>{item.text}</span>
                      <DeliverableBadge item={item} onSelectEvidence={onSelectEvidence} />
                    </div>
                    {item.evidence && item.sourceType === 'evidence_backed' && (
                      <p className="font-mono text-[11px] text-muted break-words">
                        Quote: &ldquo;{item.evidence}&rdquo;
                      </p>
                    )}
                    {item.evidence && item.sourceType === 'user_edited' && (
                      <p className="font-mono text-[11px] text-muted break-words">
                        Original quote: &ldquo;{item.evidence}&rdquo; (edited text requires review)
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {(unverifiedDeliverableItems.length > 0 || unverifiedSuggestions.length > 0) && (
            <div className="mt-4 rounded-xl border border-border bg-canvas/70 px-4 py-3 space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-wider text-unclear-text">
                Unverified suggestions — human review required (excluded from confirmed brief)
              </p>
              <ul className="space-y-2">
                {unverifiedDeliverableItems.length > 0
                  ? unverifiedDeliverableItems.map((entry) => (
                      <li key={entry.id} className="text-xs text-plum/90 space-y-0.5">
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
        <div className="space-y-2.5 pt-6 border-t border-border">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="brief-unresolved-input"
              className="font-mono text-[11px] uppercase tracking-wider text-unclear-text"
            >
              Unresolved Fields
            </label>
            <div className="flex items-center gap-1.5">
              {!isEditing && currentBrief?.unresolvedNoteEdited && (
                <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-canvas border border-border text-muted">
                  User-edited
                </span>
              )}
              <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-unclear-bg text-unclear-text">
                To be confirmed
              </span>
            </div>
          </div>
          {isEditing ? (
            <textarea
              id="brief-unresolved-input"
              rows={2}
              value={unresolvedNote}
              onChange={(event) => updateDraftField('unresolvedNote', event.target.value)}
              placeholder="Note unresolved scope, timeline, or requirements..."
              className="w-full p-3.5 rounded-xl border border-border bg-unclear-bg/35 text-sm text-plum leading-relaxed focus:outline-none focus:border-unclear-text resize-y"
            />
          ) : (
            <p className="text-sm text-plum/90 leading-relaxed bg-unclear-bg/50 border border-unclear-text/20 rounded-xl px-4 py-3 whitespace-pre-wrap">
              {unresolvedNote || 'To be confirmed.'}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
