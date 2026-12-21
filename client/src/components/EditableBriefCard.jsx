import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { copyToClipboard, formatBriefMarkdown } from '../utils/formatters.js';

export default function EditableBriefCard({ brief, onChange }) {
  const [isEditing, setIsEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const overview = brief?.overview ?? '';
  const deliverables = Array.isArray(brief?.confirmedDeliverables)
    ? brief.confirmedDeliverables
    : [];
  const unresolvedNote = brief?.unresolvedNote ?? '';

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
        {/* Project Overview */}
        <div className="space-y-2">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-muted">
            Project Overview
          </h2>
          {isEditing ? (
            <textarea
              rows={3}
              value={overview}
              onChange={(event) => updateField('overview', event.target.value)}
              placeholder="Summarize confirmed project details..."
              className="w-full p-3 rounded-md border border-border bg-canvas/40 text-sm text-ink leading-relaxed focus:outline-none focus:border-forest resize-y"
            />
          ) : (
            <p className="text-sm sm:text-[15px] text-ink leading-relaxed whitespace-pre-wrap">
              {overview || 'To be confirmed.'}
            </p>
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
            <ul className="space-y-1.5">
              {deliverables.map((item, index) => (
                <li
                  key={`${item}-${index}`}
                  className="flex items-start gap-2.5 text-sm text-ink leading-relaxed"
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-confirmed-text mt-2 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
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
