import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquare,
  RefreshCw,
} from 'lucide-react';
import { collaborationApi } from '../utils/collaborationApi.js';

const DECISION_META = {
  comment: {
    label: 'Comment',
    icon: MessageSquare,
    badge: 'bg-canvas text-plum border-border',
  },
  confirm: {
    label: 'Confirmed',
    icon: CheckCircle2,
    badge: 'bg-confirmed-bg text-confirmed-text border-confirmed-text/25',
  },
  defer: {
    label: 'Deferred',
    icon: Clock,
    badge: 'bg-unclear-bg text-unclear-text border-unclear-text/25',
  },
  request_change: {
    label: 'Change requested',
    icon: AlertCircle,
    badge: 'bg-missing-bg text-missing-text border-missing-text/25',
  },
};

function formatDate(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function resolveTargetLabel(item, targetLabelMap) {
  const key = `${item.targetType}:${item.targetId}`;
  const mapped = targetLabelMap?.[key];
  if (typeof mapped === 'string' && mapped.trim().length > 0) {
    return mapped.trim();
  }
  return item.targetId;
}

export default function DecisionHistoryPanel({
  projectId,
  accessToken,
  targetLabelMap = null,
  onAuthExpired,
}) {
  const [decisions, setDecisions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const activeProjectIdRef = useRef(projectId);
  activeProjectIdRef.current = projectId;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
    };
  }, []);

  const loadDecisions = useCallback(async () => {
    if (!projectId || !accessToken) return;
    const reqId = ++requestIdRef.current;
    const reqProjectId = projectId;

    setLoading(true);
    setError(null);
    try {
      const data = await collaborationApi.listProjectDecisions({
        accessToken,
        projectId: reqProjectId,
      });
      if (
        !mountedRef.current ||
        reqId !== requestIdRef.current ||
        reqProjectId !== activeProjectIdRef.current
      ) {
        return;
      }
      setDecisions(Array.isArray(data?.decisions) ? data.decisions : []);
    } catch (err) {
      if (
        !mountedRef.current ||
        reqId !== requestIdRef.current ||
        reqProjectId !== activeProjectIdRef.current
      ) {
        return;
      }
      if (err?.isAuthError) onAuthExpired?.();
      setError(err?.message || 'Unable to load client decision history.');
    } finally {
      if (
        mountedRef.current &&
        reqId === requestIdRef.current &&
        reqProjectId === activeProjectIdRef.current
      ) {
        setLoading(false);
      }
    }
  }, [projectId, accessToken, onAuthExpired]);

  useEffect(() => {
    // Clear previous project's history immediately on project switch
    setDecisions([]);
    setError(null);
    if (!projectId || !accessToken) {
      setLoading(false);
      return;
    }
    loadDecisions();
  }, [projectId, accessToken, loadDecisions]);

  return (
    <section
      aria-labelledby="decision-history-heading"
      className="no-print bg-paper border border-border rounded-2xl shadow-card overflow-hidden"
    >
      <div className="px-5 py-3.5 border-b border-border bg-canvas/55 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2
            id="decision-history-heading"
            className="font-mono text-[11px] font-medium uppercase tracking-wider text-plum"
          >
            Client Decision History
          </h2>
          <span className="font-mono text-[11px] text-muted tabular-nums">
            {decisions.length}
          </span>
        </div>

        <button
          type="button"
          disabled={loading || !accessToken}
          onClick={loadDecisions}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border bg-paper text-xs font-medium text-plum hover:border-iris/50 transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-iris"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      <div className="p-5 space-y-3">
        <p className="text-[11px] text-muted">
          Read-only chronological log of client feedback. Reviewer names and emails are
          self-declared and not authenticated. Client feedback never automatically overwrites your
          workspace.
        </p>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-missing-text/25 bg-missing-bg px-3.5 py-2.5 text-xs text-missing-text"
          >
            {error}
          </div>
        )}

        {loading && decisions.length === 0 ? (
          <div className="flex items-center gap-2 py-4 text-xs text-muted">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-iris" aria-hidden="true" />
            Loading client decisions...
          </div>
        ) : decisions.length === 0 ? (
          <p className="text-xs text-muted py-4 text-center rounded-xl bg-canvas/45 border border-dashed border-border">
            No client comments or decisions recorded yet. Share a version link to gather feedback.
          </p>
        ) : (
          <ol className="space-y-3">
            {decisions.map((item) => {
              const meta = DECISION_META[item.decision] || DECISION_META.comment;
              const Icon = meta.icon;
              const targetLabel = resolveTargetLabel(item, targetLabelMap);
              return (
                <li
                  key={item.id}
                  className="rounded-xl border border-border bg-canvas/30 p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider font-medium px-2 py-0.5 rounded-full border ${meta.badge}`}
                      >
                        <Icon className="w-3 h-3" aria-hidden="true" />
                        {meta.label}
                      </span>
                      <span
                        title={`${item.targetType}: ${item.targetId}`}
                        className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-paper border border-border text-muted max-w-full truncate"
                      >
                        {item.targetType} · {targetLabel}
                      </span>
                    </div>

                    <span className="font-mono text-[10px] text-muted">
                      {item.shareVersionNumber !== null && item.shareVersionNumber !== undefined
                        ? `Shared v${item.shareVersionNumber}`
                        : 'Original share link unavailable'}
                    </span>
                  </div>

                  {item.comment && (
                    <p className="text-xs sm:text-[13px] text-plum leading-relaxed whitespace-pre-wrap">
                      {item.comment}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted pt-1 border-t border-border/60">
                    <span>
                      <strong className="text-plum/90">{item.reviewerName}</strong>
                      {item.reviewerEmail ? ` (${item.reviewerEmail})` : ''}
                      <span className="ml-1.5 text-[10px]">· self-declared</span>
                    </span>
                    <span className="font-mono text-[10px]">{formatDate(item.createdAt)}</span>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
