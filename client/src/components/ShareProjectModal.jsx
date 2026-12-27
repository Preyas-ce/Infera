import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Ban,
  Check,
  Copy,
  Link2,
  Loader2,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { projectsApi } from '../utils/projectsApi.js';
import {
  buildClientShareUrl,
  collaborationApi,
  DEFAULT_SHARE_DAYS,
  MAX_SHARE_DAYS,
  MIN_SHARE_DAYS,
} from '../utils/collaborationApi.js';
import { copyToClipboard } from '../utils/formatters.js';
import { PANEL_COLLAPSE_VARIANTS } from '../utils/motion.js';
import { useDialogFocus } from '../hooks/useDialogFocus.js';

function formatShortDate(iso) {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function ShareProjectModal({
  isOpen,
  projectId,
  currentVersionNumber = 1,
  accessToken,
  hasUnsavedChanges = false,
  onClose,
  onAuthExpired,
}) {
  const prefersReduced = useReducedMotion();
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const mountedRef = useRef(true);
  const loadReqIdRef = useRef(0);
  const copyTimerRef = useRef(null);
  const activeProjectIdRef = useRef(projectId);
  activeProjectIdRef.current = projectId;

  const [versions, setVersions] = useState([]);
  const [shares, setShares] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [versionNumber, setVersionNumber] = useState(currentVersionNumber);
  const [expiresInDays, setExpiresInDays] = useState(String(DEFAULT_SHARE_DAYS));
  const [canComment, setCanComment] = useState(true);
  const [canDecide, setCanDecide] = useState(true);

  const [creating, setCreating] = useState(false);
  // Raw token lives ONLY in transient React state — never in localStorage/sessionStorage
  const [generatedUrl, setGeneratedUrl] = useState(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(null);

  const [confirmRevokeId, setConfirmRevokeId] = useState(null);
  const [revokingId, setRevokingId] = useState(null);

  const clearCopyTimer = useCallback(() => {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadReqIdRef.current += 1;
      clearCopyTimer();
    };
  }, [clearCopyTimer]);

  useDialogFocus({
    isOpen,
    containerRef: dialogRef,
    initialFocusRef: closeButtonRef,
    onClose,
    disableEscape: creating || Boolean(revokingId),
  });

  const loadData = useCallback(async () => {
    if (!projectId || !accessToken) return;
    const reqId = ++loadReqIdRef.current;
    const reqProjectId = projectId;

    setLoading(true);
    setError(null);
    try {
      const [verRes, shareRes] = await Promise.all([
        projectsApi.listVersions({ accessToken, projectId: reqProjectId }),
        collaborationApi.listShares({ accessToken, projectId: reqProjectId }),
      ]);
      if (
        !mountedRef.current ||
        reqId !== loadReqIdRef.current ||
        reqProjectId !== activeProjectIdRef.current
      ) {
        return;
      }
      setVersions(Array.isArray(verRes?.versions) ? verRes.versions : []);
      setShares(Array.isArray(shareRes?.shares) ? shareRes.shares : []);
    } catch (err) {
      if (
        !mountedRef.current ||
        reqId !== loadReqIdRef.current ||
        reqProjectId !== activeProjectIdRef.current
      ) {
        return;
      }
      if (err?.isAuthError) onAuthExpired?.();
      setError(err?.message || 'Unable to load share settings.');
    } finally {
      if (
        mountedRef.current &&
        reqId === loadReqIdRef.current &&
        reqProjectId === activeProjectIdRef.current
      ) {
        setLoading(false);
      }
    }
  }, [projectId, accessToken, onAuthExpired]);

  useEffect(() => {
    if (!isOpen) {
      loadReqIdRef.current += 1;
      clearCopyTimer();
      setGeneratedUrl(null);
      setCopied(false);
      setCopyError(null);
      setConfirmRevokeId(null);
      setError(null);
      return;
    }
    setVersionNumber(currentVersionNumber);
    setExpiresInDays(String(DEFAULT_SHARE_DAYS));
    setCanComment(true);
    setCanDecide(true);
    setVersions([]);
    setShares([]);
    setGeneratedUrl(null);
    setCopied(false);
    setCopyError(null);
    setConfirmRevokeId(null);
    loadData();
  }, [isOpen, projectId, currentVersionNumber, loadData, clearCopyTimer]);

  const handleCreateShare = async (event) => {
    event.preventDefault();
    if (creating || hasUnsavedChanges) return;
    if (!accessToken || !projectId) {
      onAuthExpired?.();
      setError('Your session has expired. Please sign in to create a share link.');
      return;
    }

    setError(null);
    setCopyError(null);
    setCopied(false);
    clearCopyTimer();

    const parsedDays = Number(expiresInDays);
    if (
      !Number.isInteger(parsedDays) ||
      parsedDays < MIN_SHARE_DAYS ||
      parsedDays > MAX_SHARE_DAYS
    ) {
      setError(`Expiry must be a whole number between ${MIN_SHARE_DAYS} and ${MAX_SHARE_DAYS} days.`);
      return;
    }

    const reqProjectId = projectId;
    setCreating(true);
    try {
      const data = await collaborationApi.createShare({
        accessToken,
        projectId: reqProjectId,
        versionNumber: Number(versionNumber),
        expiresInDays: parsedDays,
        permissions: { canComment, canDecide },
      });
      if (!mountedRef.current || reqProjectId !== activeProjectIdRef.current) return;

      const rawToken = typeof data?.share?.token === 'string' ? data.share.token.trim() : '';
      if (!rawToken) {
        setGeneratedUrl(null);
        setError('Share link was created, but the server did not return an access token. Please revoke it and try again.');
      } else {
        setGeneratedUrl(buildClientShareUrl(window.location.origin, rawToken));
      }
      await loadData();
    } catch (err) {
      if (!mountedRef.current || reqProjectId !== activeProjectIdRef.current) return;
      if (err?.isAuthError) onAuthExpired?.();
      setError(err?.message || 'Unable to generate share link.');
    } finally {
      if (mountedRef.current && reqProjectId === activeProjectIdRef.current) {
        setCreating(false);
      }
    }
  };

  const handleCopyLink = async () => {
    if (!generatedUrl) return;
    setCopyError(null);
    clearCopyTimer();
    try {
      await copyToClipboard(generatedUrl);
      if (!mountedRef.current) return;
      setCopied(true);
      copyTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setCopied(false);
        copyTimerRef.current = null;
      }, 2200);
    } catch {
      if (!mountedRef.current) return;
      setCopyError('Clipboard access failed. Copy the link manually from the box above.');
    }
  };

  const handleConfirmRevoke = async () => {
    if (!confirmRevokeId || revokingId) return;
    if (!accessToken || !projectId) {
      onAuthExpired?.();
      setError('Your session has expired. Please sign in to revoke share links.');
      return;
    }

    const reqProjectId = projectId;
    setRevokingId(confirmRevokeId);
    setError(null);
    try {
      await collaborationApi.revokeShare({
        accessToken,
        projectId: reqProjectId,
        shareId: confirmRevokeId,
      });
      if (!mountedRef.current || reqProjectId !== activeProjectIdRef.current) return;
      setConfirmRevokeId(null);
      await loadData();
    } catch (err) {
      if (!mountedRef.current || reqProjectId !== activeProjectIdRef.current) return;
      if (err?.isAuthError) onAuthExpired?.();
      setError(err?.message || 'Unable to revoke share link.');
    } finally {
      if (mountedRef.current && reqProjectId === activeProjectIdRef.current) {
        setRevokingId(null);
      }
    }
  };

  const getLinkState = (share) => {
    if (share.revokedAt) return { label: 'Revoked', cls: 'bg-missing-bg text-missing-text' };
    if (share.expiresAt && new Date(share.expiresAt).getTime() <= Date.now()) {
      return { label: 'Expired', cls: 'bg-unclear-bg text-unclear-text' };
    }
    return { label: 'Active', cls: 'bg-confirmed-bg text-confirmed-text' };
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-modal-title"
        >
          <motion.button
            type="button"
            tabIndex={-1}
            aria-label="Close share dialog"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !creating && !revokingId && onClose?.()}
            className="fixed inset-0 bg-plum/40 backdrop-blur-[2px] cursor-default"
          />

          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            variants={prefersReduced ? undefined : PANEL_COLLAPSE_VARIANTS}
            initial={prefersReduced ? { opacity: 0 } : 'hidden'}
            animate={prefersReduced ? { opacity: 1 } : 'visible'}
            exit={prefersReduced ? { opacity: 0 } : 'exit'}
            className="relative z-10 w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl border border-border bg-paper shadow-elevated overflow-hidden focus:outline-none"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-border bg-canvas/60 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-iris-soft text-iris flex items-center justify-center">
                  <Share2 className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 id="share-modal-title" className="text-base font-semibold text-plum">
                    Share for Client Review
                  </h2>
                  <p className="text-[11px] text-muted">
                    Clients review a fixed snapshot without needing an account.
                  </p>
                </div>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                disabled={creating || Boolean(revokingId)}
                onClick={onClose}
                aria-label="Close share modal"
                className="p-1.5 rounded-lg text-muted hover:text-plum hover:bg-canvas transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {hasUnsavedChanges && (
                <div
                  role="alert"
                  className="rounded-xl border border-unclear-text/30 bg-unclear-bg/80 px-4 py-3 text-xs text-unclear-text leading-relaxed"
                >
                  You have <strong>unsaved edits</strong> in the workspace. Share links are pinned
                  to a saved version snapshot—please close this dialog and click{' '}
                  <strong>Save Changes</strong> before creating a new share link.
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-missing-text/25 bg-missing-bg px-4 py-3 text-xs text-missing-text"
                >
                  {error}
                </div>
              )}

              {/* One-time generated URL panel */}
              {generatedUrl && (
                <div className="rounded-2xl border border-confirmed-text/30 bg-confirmed-bg/60 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-confirmed-text">
                    <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Share link created — copy it now (shown only once)
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={generatedUrl}
                      aria-label="Generated share link"
                      className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-border bg-paper font-mono text-[11px] text-plum focus:outline-none focus:ring-2 focus:ring-iris"
                    />
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-iris text-paper text-xs font-medium hover:bg-iris-deep shrink-0 focus:outline-none focus:ring-2 focus:ring-iris"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          Copy Link
                        </>
                      )}
                    </button>
                  </div>
                  {copyError && <p className="text-[11px] text-missing-text">{copyError}</p>}
                  <p className="text-[11px] text-plum/80">
                    The token sits in the URL fragment (<span className="font-mono">#token=...</span>)
                    so it is never sent in server URL paths or stored after closing this modal.
                  </p>
                </div>
              )}

              {/* Create link form */}
              <form onSubmit={handleCreateShare} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label className="space-y-1.5 text-xs">
                    <span className="font-medium text-plum">Version snapshot</span>
                    <select
                      value={versionNumber}
                      onChange={(e) => setVersionNumber(Number(e.target.value))}
                      disabled={creating || hasUnsavedChanges}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-canvas/40 text-xs text-plum focus:outline-none focus:border-iris disabled:opacity-60"
                    >
                      {versions.length === 0 ? (
                        <option value={currentVersionNumber}>v{currentVersionNumber}</option>
                      ) : (
                        versions.map((v) => (
                          <option key={v.versionNumber} value={v.versionNumber}>
                            v{v.versionNumber} — {v.label || `Version ${v.versionNumber}`}
                          </option>
                        ))
                      )}
                    </select>
                  </label>

                  <label className="space-y-1.5 text-xs">
                    <span className="font-medium text-plum">
                      Expires in (days, {MIN_SHARE_DAYS}–{MAX_SHARE_DAYS})
                    </span>
                    <input
                      type="number"
                      min={MIN_SHARE_DAYS}
                      max={MAX_SHARE_DAYS}
                      step={1}
                      required
                      value={expiresInDays}
                      onChange={(e) => setExpiresInDays(e.target.value)}
                      disabled={creating || hasUnsavedChanges}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-canvas/40 text-xs text-plum focus:outline-none focus:border-iris disabled:opacity-60"
                    />
                  </label>
                </div>

                <div className="rounded-xl border border-border bg-canvas/40 p-3.5 space-y-2.5">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-muted font-medium">
                    Client permissions
                  </p>
                  <label className="flex items-start gap-2.5 cursor-pointer text-xs">
                    <input
                      type="checkbox"
                      checked={canComment}
                      onChange={(e) => setCanComment(e.target.checked)}
                      disabled={creating || hasUnsavedChanges}
                      className="mt-0.5 accent-iris"
                    />
                    <span>
                      <strong className="text-plum">Allow comments</strong>
                      <span className="block text-[11px] text-muted">
                        Client can leave notes on brief items, deliverables, or questions.
                      </span>
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5 cursor-pointer text-xs">
                    <input
                      type="checkbox"
                      checked={canDecide}
                      onChange={(e) => setCanDecide(e.target.checked)}
                      disabled={creating || hasUnsavedChanges}
                      className="mt-0.5 accent-iris"
                    />
                    <span>
                      <strong className="text-plum">Allow decisions</strong>
                      <span className="block text-[11px] text-muted">
                        Client can confirm, defer, or request changes on review items.
                      </span>
                    </span>
                  </label>
                  {!canComment && !canDecide && (
                    <p className="text-[11px] text-iris-deep font-medium">
                      View-only link: client can read the snapshot but cannot submit feedback.
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={creating || hasUnsavedChanges || !accessToken}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-iris text-paper text-sm font-medium hover:bg-iris-deep transition-colors shadow-card disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-iris focus:ring-offset-2"
                >
                  {creating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      Generating link...
                    </>
                  ) : (
                    <>
                      <Link2 className="w-4 h-4" aria-hidden="true" />
                      Generate Share Link
                    </>
                  )}
                </button>
              </form>

              {/* Existing shares list */}
              <div className="space-y-3 pt-4 border-t border-border">
                <h3 className="font-mono text-[11px] uppercase tracking-wider text-muted font-medium">
                  Existing share links
                </h3>

                {confirmRevokeId && (
                  <div
                    role="alert"
                    className="rounded-xl border border-missing-text/30 bg-missing-bg/75 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-plum">
                      Revoke this link immediately? Anyone with it will lose access.
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={Boolean(revokingId)}
                        onClick={() => setConfirmRevokeId(null)}
                        className="px-2.5 py-1 rounded-md border border-border bg-paper text-plum focus:outline-none focus:ring-2 focus:ring-iris"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(revokingId)}
                        onClick={handleConfirmRevoke}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-missing-text text-paper font-medium focus:outline-none focus:ring-2 focus:ring-iris"
                      >
                        {revokingId && <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />}
                        Revoke
                      </button>
                    </div>
                  </div>
                )}

                {loading && shares.length === 0 ? (
                  <p className="text-xs text-muted py-3">Loading share links...</p>
                ) : shares.length === 0 ? (
                  <p className="text-xs text-muted py-3">No share links created yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {shares.map((share) => {
                      const state = getLinkState(share);
                      const isRevoked = Boolean(share.revokedAt);
                      return (
                        <li
                          key={share.id}
                          className="rounded-xl border border-border bg-canvas/35 px-3.5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-semibold text-plum">
                                v{share.versionNumber}
                              </span>
                              <span
                                className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full ${state.cls}`}
                              >
                                {state.label}
                              </span>
                              <span className="text-[11px] text-muted">
                                {!share.permissions?.canComment && !share.permissions?.canDecide
                                  ? 'View only'
                                  : [
                                      share.permissions?.canComment ? 'Comments' : null,
                                      share.permissions?.canDecide ? 'Decisions' : null,
                                    ]
                                      .filter(Boolean)
                                      .join(' + ')}
                              </span>
                            </div>
                            <p className="text-[11px] text-muted">
                              Expires {formatShortDate(share.expiresAt)}
                            </p>
                          </div>

                          {!isRevoked && (
                            <button
                              type="button"
                              onClick={() => setConfirmRevokeId(share.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-paper text-[11px] font-medium text-missing-text hover:bg-missing-bg/60 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
                            >
                              <Ban className="w-3 h-3" aria-hidden="true" />
                              Revoke
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
