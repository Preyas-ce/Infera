import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  CircleSlash,
  Clock,
  Loader2,
  Lock,
  MessageSquare,
  Send,
  ShieldAlert,
} from 'lucide-react';
import {
  collaborationApi,
  extractShareTokenFromHash,
} from '../utils/collaborationApi.js';
import { useDialogFocus } from '../hooks/useDialogFocus.js';
import {
  AI_TRANSLATION_LABEL,
  formatLanguageSummary,
  normalizeEvidenceTranslation,
} from '../utils/languageLabels.js';

function formatShortDate(iso) {
  if (!iso) return null;
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function ClientReviewPage() {
  const [token, setToken] = useState(() => extractShareTokenFromHash(window.location.hash));
  const [loading, setLoading] = useState(Boolean(token));
  const [loadError, setLoadError] = useState(null);
  const [review, setReview] = useState(null);

  // Self-declared reviewer identity (explicitly disclosed as unauthenticated; reset on token change)
  const [reviewerName, setReviewerName] = useState('');
  const [reviewerEmail, setReviewerEmail] = useState('');

  // Active feedback target form
  const [activeTarget, setActiveTarget] = useState(null); // { targetType, targetId, label }
  const [decision, setDecision] = useState('comment');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [recentSubmissions, setRecentSubmissions] = useState([]);

  const mountedRef = useRef(true);
  const activeTokenRef = useRef(token);
  const snapshotReqIdRef = useRef(0);
  const submitReqIdRef = useRef(0);
  const feedbackDialogRef = useRef(null);
  const reviewerNameInputRef = useRef(null);

  activeTokenRef.current = token;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      snapshotReqIdRef.current += 1;
      submitReqIdRef.current += 1;
    };
  }, []);

  const closeFeedbackDialog = useCallback(() => {
    if (!submitting) {
      setActiveTarget(null);
      setSubmitError(null);
    }
  }, [submitting]);

  useDialogFocus({
    isOpen: Boolean(activeTarget),
    containerRef: feedbackDialogRef,
    initialFocusRef: reviewerNameInputRef,
    onClose: closeFeedbackDialog,
    disableEscape: submitting,
  });

  // Preserve #token=... fragment for refresh recovery; listen for token switches in same tab
  useEffect(() => {
    const onHashChange = () => {
      const nextToken = extractShareTokenFromHash(window.location.hash);
      setToken(nextToken);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Reset ALL per-share state immediately whenever token changes and guard against stale responses
  useEffect(() => {
    snapshotReqIdRef.current += 1;
    submitReqIdRef.current += 1;
    const reqId = snapshotReqIdRef.current;
    const reqToken = token;

    setReview(null);
    setRecentSubmissions([]);
    setActiveTarget(null);
    setComment('');
    setSubmitError(null);
    setSubmitting(false);
    setDecision('comment');
    setReviewerName('');
    setReviewerEmail('');
    setLoadError(null);

    if (!reqToken) {
      setLoading(false);
      setLoadError(
        'This review link is missing its access token. Please request a fresh link from the project owner.'
      );
      return;
    }

    setLoading(true);

    collaborationApi
      .getSharedSnapshot({ shareToken: reqToken })
      .then((data) => {
        if (
          !mountedRef.current ||
          reqId !== snapshotReqIdRef.current ||
          reqToken !== activeTokenRef.current
        ) {
          return;
        }
        const snapshot = data?.sharedReview || null;
        setReview(snapshot);
        if (snapshot?.permissions) {
          if (snapshot.permissions.canComment) setDecision('comment');
          else if (snapshot.permissions.canDecide) setDecision('confirm');
        }
      })
      .catch((err) => {
        if (
          !mountedRef.current ||
          reqId !== snapshotReqIdRef.current ||
          reqToken !== activeTokenRef.current
        ) {
          return;
        }
        setReview(null);
        if (err?.status === 410) {
          setLoadError(err.message || 'This share link has expired or been revoked.');
        } else if (err?.status === 404) {
          setLoadError('This share link is invalid or could not be found.');
        } else if (err?.code === 'NETWORK_ERROR') {
          setLoadError('Unable to reach the review service. Please try again in a moment.');
        } else {
          setLoadError(
            'This review could not be loaded. Please check the link or contact the sender.'
          );
        }
      })
      .finally(() => {
        if (
          mountedRef.current &&
          reqId === snapshotReqIdRef.current &&
          reqToken === activeTokenRef.current
        ) {
          setLoading(false);
        }
      });
  }, [token]);

  const openFeedback = (targetType, targetId, label) => {
    setActiveTarget({ targetType, targetId, label });
    setSubmitError(null);
    setComment('');
    if (review?.permissions?.canComment) setDecision('comment');
    else if (review?.permissions?.canDecide) setDecision('confirm');
  };

  const handleSubmitDecision = async (event) => {
    event.preventDefault();
    if (submitting || !activeTarget || !token) return;
    setSubmitError(null);

    const trimmedName = reviewerName.trim();
    if (!trimmedName) {
      setSubmitError('Please enter your name before submitting feedback.');
      return;
    }
    if (decision === 'comment' && !comment.trim()) {
      setSubmitError('Please enter a comment message.');
      return;
    }

    const reqId = ++submitReqIdRef.current;
    const reqToken = token;
    const targetLabel = activeTarget.label;

    setSubmitting(true);
    try {
      const res = await collaborationApi.submitShareDecision({
        shareToken: reqToken,
        payload: {
          targetType: activeTarget.targetType,
          targetId: activeTarget.targetId,
          decision,
          comment: comment.trim() || null,
          reviewerName: trimmedName,
          reviewerEmail: reviewerEmail.trim() || null,
        },
      });
      if (
        !mountedRef.current ||
        reqId !== submitReqIdRef.current ||
        reqToken !== activeTokenRef.current
      ) {
        return;
      }
      setRecentSubmissions((prev) => [
        { ...res.decision, label: targetLabel },
        ...prev,
      ]);
      setActiveTarget(null);
      setComment('');
    } catch (err) {
      if (
        !mountedRef.current ||
        reqId !== submitReqIdRef.current ||
        reqToken !== activeTokenRef.current
      ) {
        return;
      }
      setSubmitError(err?.message || 'Unable to submit feedback. Please try again.');
    } finally {
      if (
        mountedRef.current &&
        reqId === submitReqIdRef.current &&
        reqToken === activeTokenRef.current
      ) {
        setSubmitting(false);
      }
    }
  };

  if (loading) {
    return (
      <div className="py-24 flex items-center justify-center gap-2 text-sm text-muted">
        <Loader2 className="w-4 h-4 animate-spin text-iris" aria-hidden="true" />
        Loading shared project brief...
      </div>
    );
  }

  if (loadError || !review) {
    return (
      <section className="max-w-lg mx-auto py-20 text-center space-y-4">
        <span className="w-12 h-12 rounded-2xl bg-missing-bg text-missing-text inline-flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" aria-hidden="true" />
        </span>
        <h1 className="text-2xl font-semibold text-plum">Review link unavailable</h1>
        <p className="text-sm text-muted leading-relaxed">{loadError}</p>
      </section>
    );
  }

  const canComment = Boolean(review.permissions?.canComment);
  const canDecide = Boolean(review.permissions?.canDecide);
  const isReadOnly = !canComment && !canDecide;
  const brief = review.brief || {};
  const deliverables = Array.isArray(brief.deliverables) ? brief.deliverables : [];
  const confirmed = Array.isArray(review.confirmed) ? review.confirmed : [];
  const unclear = Array.isArray(review.unclear) ? review.unclear : [];
  const missing = Array.isArray(review.missing) ? review.missing : [];
  const checklist = Array.isArray(review.checklist) ? review.checklist : [];
  const questions = Array.isArray(review.questions) ? review.questions : [];

  const renderFeedbackBtn = (targetType, targetId, label) => {
    if (isReadOnly) return null;
    return (
      <button
        type="button"
        onClick={() => openFeedback(targetType, targetId, label)}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-paper text-[11px] font-medium text-iris-deep hover:border-iris/50 hover:bg-iris-soft/60 transition-colors shrink-0 focus:outline-none focus:ring-2 focus:ring-iris"
      >
        <MessageSquare className="w-3 h-3" aria-hidden="true" />
        {canDecide ? 'Review / Comment' : 'Comment'}
      </button>
    );
  };

  return (
    <div className="max-w-4xl mx-auto py-8 sm:py-12 space-y-6">
      {/* Header card */}
      <header className="bg-paper border border-border rounded-2xl p-6 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-iris font-medium">
            <span className="w-2 h-2 rounded-full bg-citrus border border-plum/20" aria-hidden="true" />
            Client Review · Fixed Snapshot
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-semibold text-iris-deep bg-iris-soft px-2 py-0.5 rounded-md">
              v{review.versionNumber}
              {review.versionLabel ? ` · ${review.versionLabel}` : ''}
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-citrus/75 text-plum">
              {String(review.status || 'draft').replace('_', ' ')}
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-plum">
            {review.projectTitle}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <span className="font-mono text-[11px] text-iris-deep bg-iris-soft px-2 py-0.5 rounded-md">
              {formatLanguageSummary({
                sourceLanguage: review.sourceLanguage,
                outputLanguage: review.outputLanguage,
                detectedLanguage: review.detectedLanguage,
              })}
            </span>
            {review.expiresAt && <span>· Link expires {formatShortDate(review.expiresAt)}</span>}
          </div>
        </div>

        {isReadOnly ? (
          <div className="rounded-xl border border-border bg-canvas/60 px-4 py-2.5 text-xs text-muted">
            This is a <strong>view-only</strong> snapshot. Comments and decisions are disabled.
          </div>
        ) : (
          <div className="rounded-xl border border-iris/20 bg-iris-soft/45 px-4 py-2.5 text-xs text-plum/90">
            AI suggests. Evidence supports. Humans decide. Your feedback is recorded separately for
            the project owner and does not automatically change the brief.
          </div>
        )}
      </header>

      {/* Brief Overview */}
      <section className="bg-paper border border-border rounded-2xl p-6 shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-iris font-semibold">
            Project Overview
          </h2>
          {renderFeedbackBtn('brief', 'overview', 'Project Overview')}
        </div>
        <p className="text-sm sm:text-[15px] leading-relaxed text-plum whitespace-pre-wrap">
          {brief.overview || 'To be confirmed.'}
        </p>
        {brief.unresolvedNote && (
          <div className="rounded-xl border border-unclear-text/20 bg-unclear-bg/50 px-4 py-3 text-xs text-plum/90 flex flex-wrap items-start justify-between gap-2">
            <div>
              <strong className="text-unclear-text font-mono text-[10px] uppercase tracking-wider block mb-0.5">
                Unresolved / To Be Confirmed
              </strong>
              <span>{brief.unresolvedNote}</span>
            </div>
            {renderFeedbackBtn('brief', 'unresolved', 'Unresolved Note')}
          </div>
        )}
      </section>

      {/* Deliverables (server-verified badges only) */}
      <section className="bg-paper border border-border rounded-2xl p-6 shadow-card space-y-3">
        <h2 className="font-mono text-[11px] uppercase tracking-wider text-iris font-semibold">
          Deliverables ({deliverables.length})
        </h2>
        {deliverables.length === 0 ? (
          <p className="text-xs text-muted">To be confirmed.</p>
        ) : (
          <ul className="space-y-2.5">
            {deliverables.map((d) => (
              <li
                key={d.id}
                className="rounded-xl border border-border bg-canvas/35 p-3.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-plum">{d.text}</span>
                    {d.evidenceVerified ? (
                      <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-confirmed-bg text-confirmed-text border border-confirmed-text/20">
                        Quote-verified
                      </span>
                    ) : (
                      <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-canvas text-muted border border-border">
                        Unverified
                      </span>
                    )}
                  </div>
                  {d.evidence && (
                    <p className="font-mono text-[11px] text-muted">Quote: &ldquo;{d.evidence}&rdquo;</p>
                  )}
                </div>
                {renderFeedbackBtn('deliverable', d.id, d.text)}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Confirmed / Unclear / Missing */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="bg-paper border border-border rounded-2xl p-5 shadow-card space-y-3">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-confirmed-text font-semibold flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            Confirmed ({confirmed.length})
          </h2>
          {confirmed.length === 0 ? (
            <p className="text-xs text-muted">No confirmed items yet.</p>
          ) : (
            <ul className="space-y-2.5 text-xs">
              {confirmed.map((c) => {
                const translation = normalizeEvidenceTranslation(c.evidenceTranslation);
                return (
                  <li key={c.id} className="border-l-2 border-confirmed-text/50 pl-3 space-y-1">
                    <p className="font-semibold text-plum">{c.item}</p>
                    <p className="font-mono text-[11px] text-muted break-words">&ldquo;{c.evidence}&rdquo;</p>
                    {translation && (
                      <div className="rounded-md border border-dashed border-iris/30 bg-iris-soft/35 px-2 py-1 space-y-0.5">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-iris-deep font-medium">
                          {AI_TRANSLATION_LABEL}
                        </p>
                        <p className="text-[11px] text-plum/85 break-words">{translation}</p>
                      </div>
                    )}
                    <p className="text-plum/85">{c.reason}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="bg-paper border border-border rounded-2xl p-5 shadow-card space-y-3">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-unclear-text font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            Unclear ({unclear.length})
          </h2>
          {unclear.length === 0 ? (
            <p className="text-xs text-muted">No unclear terms flagged.</p>
          ) : (
            <ul className="space-y-2.5 text-xs">
              {unclear.map((u) => {
                const translation = normalizeEvidenceTranslation(u.evidenceTranslation);
                return (
                  <li key={u.id} className="border-l-2 border-unclear-text/50 pl-3 space-y-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-semibold text-plum">&ldquo;{u.term}&rdquo;</p>
                      {renderFeedbackBtn('unclear', u.id, `Unclear: ${u.term}`)}
                    </div>
                    {u.evidence && (
                      <p className="font-mono text-[11px] text-muted break-words">&ldquo;{u.evidence}&rdquo;</p>
                    )}
                    {translation && (
                      <div className="rounded-md border border-dashed border-iris/30 bg-iris-soft/35 px-2 py-1 space-y-0.5">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-iris-deep font-medium">
                          {AI_TRANSLATION_LABEL}
                        </p>
                        <p className="text-[11px] text-plum/85 break-words">{translation}</p>
                      </div>
                    )}
                    <p className="text-plum/85">{u.reason}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Missing decisions */}
      {missing.length > 0 && (
        <section className="bg-paper border border-border rounded-2xl p-5 shadow-card space-y-3">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-missing-text font-semibold flex items-center gap-1.5">
            <CircleSlash className="w-3.5 h-3.5" aria-hidden="true" />
            Missing Decisions ({missing.length})
          </h2>
          <ul className="space-y-2 text-xs">
            {missing.map((m) => (
              <li
                key={m.id}
                className="rounded-xl border border-missing-text/20 bg-missing-bg/40 p-3 flex flex-wrap items-start justify-between gap-2"
              >
                <div>
                  <p className="font-semibold text-missing-text">{m.category}</p>
                  <p className="text-plum/85">{m.reason}</p>
                </div>
                {renderFeedbackBtn('missing', m.id, m.category)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Checklist snapshot */}
      {checklist.length > 0 && (
        <section className="bg-paper border border-border rounded-2xl p-6 shadow-card space-y-3">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-iris font-semibold">
            Deliverables Checklist ({checklist.length})
          </h2>
          <ul className="divide-y divide-border">
            {checklist.map((item) => (
              <li key={item.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-plum">
                  <span className="font-mono mr-2">{item.completed ? '[x]' : '[ ]'}</span>
                  {item.task}
                </span>
                {renderFeedbackBtn('checklist', item.id, item.task)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Client questions */}
      <section className="bg-paper border border-border rounded-2xl p-6 shadow-card space-y-3">
        <h2 className="font-mono text-[11px] uppercase tracking-wider text-iris font-semibold">
          Clarification Questions ({questions.length})
        </h2>
        {questions.length === 0 ? (
          <p className="text-xs text-muted">No open clarification questions.</p>
        ) : (
          <ol className="space-y-2.5">
            {questions.map((q, idx) => (
              <li
                key={q.id}
                className="rounded-xl border border-border bg-canvas/35 p-3.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <p className="text-sm text-plum">
                    <span className="font-mono text-xs text-iris-deep font-semibold mr-2">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {q.question}
                  </p>
                  <p className="font-mono text-[10px] uppercase text-muted">
                    P{q.priority} · {q.category}
                  </p>
                </div>
                {renderFeedbackBtn('question', q.id, q.question)}
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Submitted feedback confirmation list */}
      {recentSubmissions.length > 0 && (
        <section className="bg-confirmed-bg/60 border border-confirmed-text/25 rounded-2xl p-5 space-y-2.5">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-confirmed-text font-semibold">
            Feedback sent this session ({recentSubmissions.length})
          </h2>
          <ul className="space-y-1.5 text-xs text-plum">
            {recentSubmissions.map((sub, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] uppercase font-semibold text-confirmed-text">
                  {sub.decision.replace('_', ' ')}
                </span>
                <span className="font-medium">{sub.label}</span>
                {sub.comment && <span className="text-muted">— “{sub.comment}”</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Accessible Inline Feedback Modal */}
      {activeTarget && !isReadOnly && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="client-feedback-title"
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label="Close feedback dialog"
            onClick={closeFeedbackDialog}
            className="fixed inset-0 bg-plum/40 backdrop-blur-[2px] cursor-default"
          />
          <form
            ref={feedbackDialogRef}
            tabIndex={-1}
            onSubmit={handleSubmitDecision}
            className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-paper shadow-elevated p-6 space-y-4 focus:outline-none"
          >
            <div className="space-y-1">
              <p className="font-mono text-[10px] uppercase tracking-wider text-iris">
                Feedback on {activeTarget.targetType}
              </p>
              <h3 id="client-feedback-title" className="text-base font-semibold text-plum">
                {activeTarget.label}
              </h3>
            </div>

            <div className="flex items-start gap-2 rounded-xl bg-unclear-bg/60 border border-unclear-text/20 p-3 text-[11px] text-unclear-text">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Your name and email are <strong>self-declared</strong> and not authenticated.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-xs">
                <span className="font-medium text-plum">Your name *</span>
                <input
                  ref={reviewerNameInputRef}
                  type="text"
                  required
                  maxLength={120}
                  value={reviewerName}
                  onChange={(e) => setReviewerName(e.target.value)}
                  placeholder="Jane Doe"
                  className="w-full px-3 py-2 rounded-lg border border-border bg-canvas/40 text-xs text-plum focus:outline-none focus:border-iris focus:ring-2 focus:ring-iris/15"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-plum">Email (optional)</span>
                <input
                  type="email"
                  maxLength={254}
                  value={reviewerEmail}
                  onChange={(e) => setReviewerEmail(e.target.value)}
                  placeholder="jane@company.com"
                  className="w-full px-3 py-2 rounded-lg border border-border bg-canvas/40 text-xs text-plum focus:outline-none focus:border-iris focus:ring-2 focus:ring-iris/15"
                />
              </label>
            </div>

            <div className="space-y-1.5 text-xs">
              <span className="font-medium text-plum">Action</span>
              <div className="grid grid-cols-2 gap-2">
                {canComment && (
                  <button
                    type="button"
                    onClick={() => setDecision('comment')}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-iris ${
                      decision === 'comment'
                        ? 'bg-iris text-paper border-iris'
                        : 'bg-paper text-plum border-border'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    Comment
                  </button>
                )}
                {canDecide && (
                  <>
                    <button
                      type="button"
                      onClick={() => setDecision('confirm')}
                      className={`px-3 py-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-iris ${
                        decision === 'confirm'
                          ? 'bg-confirmed-text text-paper border-confirmed-text'
                          : 'bg-paper text-confirmed-text border-border'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setDecision('defer')}
                      className={`px-3 py-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-iris ${
                        decision === 'defer'
                          ? 'bg-unclear-text text-paper border-unclear-text'
                          : 'bg-paper text-unclear-text border-border'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      Defer
                    </button>
                    <button
                      type="button"
                      onClick={() => setDecision('request_change')}
                      className={`px-3 py-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 focus:outline-none focus:ring-2 focus:ring-iris ${
                        decision === 'request_change'
                          ? 'bg-missing-text text-paper border-missing-text'
                          : 'bg-paper text-missing-text border-border'
                      }`}
                    >
                      <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      Request change
                    </button>
                  </>
                )}
              </div>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-plum">
                Comment {decision === 'comment' ? '*' : '(optional)'}
              </span>
              <textarea
                rows={3}
                maxLength={2000}
                required={decision === 'comment'}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share your feedback or decision context..."
                className="w-full px-3 py-2 rounded-lg border border-border bg-canvas/40 text-xs text-plum focus:outline-none focus:border-iris focus:ring-2 focus:ring-iris/15 resize-y"
              />
            </label>

            {submitError && (
              <div
                role="alert"
                className="rounded-lg border border-missing-text/25 bg-missing-bg px-3 py-2 text-xs text-missing-text"
              >
                {submitError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={closeFeedbackDialog}
                className="px-3.5 py-2 rounded-lg border border-border bg-paper text-xs font-medium text-plum focus:outline-none focus:ring-2 focus:ring-iris"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-iris text-paper text-xs font-medium hover:bg-iris-deep disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-iris"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                Submit feedback
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
