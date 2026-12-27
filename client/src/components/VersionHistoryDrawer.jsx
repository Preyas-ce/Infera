import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  GitCompareArrows,
  History,
  Loader2,
  RotateCcw,
  X,
} from 'lucide-react';
import { projectsApi } from '../utils/projectsApi.js';
import { computeVersionDiff } from '../utils/versionDiff.js';
import { SPRINGS } from '../utils/motion.js';

function formatTimestamp(iso) {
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

export default function VersionHistoryDrawer({
  isOpen,
  projectId,
  currentVersionNumber,
  accessToken,
  onClose,
  onRestored,
  onAuthExpired,
}) {
  const prefersReduced = useReducedMotion();
  const [versions, setVersions] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [error, setError] = useState(null);

  const [snapshotCache, setSnapshotCache] = useState({});
  const [loadingSnapshot, setLoadingSnapshot] = useState(false);

  const [tab, setTab] = useState('history'); // 'history' | 'compare'
  const [selectedNumber, setSelectedNumber] = useState(null);
  const [baseNumber, setBaseNumber] = useState(null);
  const [targetNumber, setTargetNumber] = useState(null);

  const [confirmRestoreNumber, setConfirmRestoreNumber] = useState(null);
  const [restoring, setRestoring] = useState(false);

  // Load version list whenever drawer opens
  useEffect(() => {
    if (!isOpen || !projectId || !accessToken) return undefined;
    let active = true;

    setLoadingList(true);
    setError(null);
    setConfirmRestoreNumber(null);

    projectsApi
      .listVersions({ accessToken, projectId })
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data?.versions) ? data.versions : [];
        setVersions(list);
        if (list.length > 0) {
          setSelectedNumber(list[0].versionNumber);
          setTargetNumber(list[0].versionNumber);
          setBaseNumber(list.length > 1 ? list[1].versionNumber : list[0].versionNumber);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err?.isAuthError) onAuthExpired?.();
        setError(err?.message || 'Unable to load version history.');
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, projectId, currentVersionNumber, accessToken, onAuthExpired]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKey = (event) => {
      if (event.key === 'Escape' && !restoring) onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, restoring, onClose]);

  const ensureSnapshot = async (versionNumber) => {
    if (!versionNumber || snapshotCache[versionNumber] || !accessToken) return;
    setLoadingSnapshot(true);
    setError(null);
    try {
      const data = await projectsApi.getVersion({
        accessToken,
        projectId,
        versionNumber,
      });
      if (data?.version) {
        setSnapshotCache((prev) => ({ ...prev, [versionNumber]: data.version }));
      }
    } catch (err) {
      if (err?.isAuthError) onAuthExpired?.();
      setError(err?.message || `Unable to load version v${versionNumber}.`);
    } finally {
      setLoadingSnapshot(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (tab === 'history' && selectedNumber) {
      ensureSnapshot(selectedNumber);
    } else if (tab === 'compare') {
      if (baseNumber) ensureSnapshot(baseNumber);
      if (targetNumber) ensureSnapshot(targetNumber);
    }
  }, [isOpen, tab, selectedNumber, baseNumber, targetNumber]);

  const selectedSnapshot = selectedNumber ? snapshotCache[selectedNumber] : null;
  const diff = useMemo(() => {
    if (!baseNumber || !targetNumber) return null;
    const base = snapshotCache[baseNumber];
    const target = snapshotCache[targetNumber];
    if (!base || !target) return null;
    return computeVersionDiff(base, target);
  }, [baseNumber, targetNumber, snapshotCache]);

  const handleConfirmRestore = async () => {
    if (!confirmRestoreNumber || restoring) return;
    setRestoring(true);
    setError(null);
    try {
      const data = await projectsApi.restoreVersion({
        accessToken,
        projectId,
        versionNumber: confirmRestoreNumber,
      });
      setConfirmRestoreNumber(null);
      setSnapshotCache({});
      onRestored?.(data);
    } catch (err) {
      if (err?.isAuthError) onAuthExpired?.();
      setError(err?.message || 'Unable to restore version.');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="version-history-title"
        >
          <motion.button
            type="button"
            aria-label="Close version history drawer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !restoring && onClose?.()}
            className="fixed inset-0 bg-plum/35 backdrop-blur-[2px] cursor-default"
          />

          <motion.aside
            initial={prefersReduced ? { opacity: 0 } : { x: '100%' }}
            animate={prefersReduced ? { opacity: 1 } : { x: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { x: '100%' }}
            transition={prefersReduced ? { duration: 0.15 } : SPRINGS.tactile}
            className="relative z-10 w-full max-w-xl h-full bg-paper border-l border-border shadow-elevated flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-border bg-canvas/60 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-iris-soft text-iris flex items-center justify-center">
                  <History className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 id="version-history-title" className="text-base font-semibold text-plum">
                    Version History
                  </h2>
                  <p className="text-[11px] text-muted">
                    Restoring creates a new version—past snapshots are never overwritten.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={restoring}
                onClick={onClose}
                aria-label="Close version history"
                className="p-1.5 rounded-lg text-muted hover:text-plum hover:bg-canvas transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Tabs */}
            <div className="px-5 pt-3 pb-2 border-b border-border flex items-center gap-2 shrink-0">
              {[
                { id: 'history', label: 'Snapshots', icon: History },
                { id: 'compare', label: 'Compare', icon: GitCompareArrows },
              ].map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-iris ${
                      active
                        ? 'bg-iris text-paper'
                        : 'text-muted hover:text-plum hover:bg-canvas'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-missing-text/25 bg-missing-bg px-4 py-3 text-xs text-missing-text"
                >
                  {error}
                </div>
              )}

              {confirmRestoreNumber && (
                <div
                  role="alert"
                  className="rounded-xl border border-unclear-text/30 bg-unclear-bg/80 p-4 space-y-3"
                >
                  <p className="text-xs text-plum leading-relaxed">
                    Restore snapshot <strong className="font-mono">v{confirmRestoreNumber}</strong>?
                    This will save a <strong>new version (v{(currentVersionNumber || 1) + 1})</strong>{' '}
                    with those contents and keep all earlier versions intact.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={restoring}
                      onClick={() => setConfirmRestoreNumber(null)}
                      className="px-3 py-1.5 rounded-lg border border-border bg-paper text-xs font-medium text-plum hover:border-iris/50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={restoring}
                      onClick={handleConfirmRestore}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-iris text-paper text-xs font-medium hover:bg-iris-deep disabled:opacity-60"
                    >
                      {restoring ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      Confirm Restore
                    </button>
                  </div>
                </div>
              )}

              {loadingList ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted">
                  <Loader2 className="w-4 h-4 animate-spin text-iris" aria-hidden="true" />
                  Loading version history...
                </div>
              ) : versions.length === 0 ? (
                <p className="text-sm text-muted py-8 text-center">No versions recorded yet.</p>
              ) : tab === 'history' ? (
                <div className="space-y-4">
                  <ul className="space-y-2">
                    {versions.map((v) => {
                      const isCurrent = v.versionNumber === currentVersionNumber;
                      const isSelected = v.versionNumber === selectedNumber;
                      return (
                        <li
                          key={v.id || v.versionNumber}
                          className={`rounded-xl border p-3.5 transition-colors ${
                            isSelected
                              ? 'border-iris/50 bg-iris-soft/45'
                              : 'border-border bg-paper hover:bg-canvas/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedNumber(v.versionNumber)}
                              className="text-left flex-1 min-w-0 space-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-iris rounded"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-semibold text-plum">
                                  v{v.versionNumber}
                                </span>
                                {isCurrent && (
                                  <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-citrus/80 text-plum font-medium">
                                    Current
                                  </span>
                                )}
                                <span className="text-xs font-medium text-plum truncate">
                                  {v.label || `Version ${v.versionNumber}`}
                                </span>
                              </div>
                              {v.changeSummary && (
                                <p className="text-xs text-muted">{v.changeSummary}</p>
                              )}
                              <p className="font-mono text-[10px] text-muted">
                                {formatTimestamp(v.createdAt)}
                              </p>
                            </button>

                            {!isCurrent && (
                              <button
                                type="button"
                                onClick={() => setConfirmRestoreNumber(v.versionNumber)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-paper text-[11px] font-medium text-plum hover:border-iris/50 hover:bg-iris-soft/50 shrink-0 focus:outline-none focus:ring-2 focus:ring-iris"
                              >
                                <RotateCcw className="w-3 h-3 text-iris" aria-hidden="true" />
                                Restore
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Selected snapshot preview */}
                  {loadingSnapshot && !selectedSnapshot ? (
                    <div className="flex items-center gap-2 py-4 text-xs text-muted">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-iris" aria-hidden="true" />
                      Loading snapshot v{selectedNumber}...
                    </div>
                  ) : selectedSnapshot ? (
                    <div className="rounded-xl border border-border bg-canvas/45 p-4 space-y-3">
                      <p className="font-mono text-[11px] uppercase tracking-wider text-iris-deep font-medium">
                        Snapshot Preview · v{selectedSnapshot.versionNumber}
                      </p>
                      <div className="space-y-1">
                        <p className="text-[11px] font-mono uppercase text-muted">Overview</p>
                        <p className="text-xs text-plum leading-relaxed whitespace-pre-wrap">
                          {selectedSnapshot.brief?.overview || 'To be confirmed.'}
                        </p>
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border text-center">
                        <div className="rounded-lg bg-paper border border-border p-2">
                          <p className="font-mono text-sm font-semibold text-plum tabular-nums">
                            {Array.isArray(selectedSnapshot.brief?.deliverableItems)
                              ? selectedSnapshot.brief.deliverableItems.length
                              : Array.isArray(selectedSnapshot.brief?.confirmedDeliverables)
                              ? selectedSnapshot.brief.confirmedDeliverables.length
                              : 0}
                          </p>
                          <p className="text-[10px] text-muted">Deliverables</p>
                        </div>
                        <div className="rounded-lg bg-paper border border-border p-2">
                          <p className="font-mono text-sm font-semibold text-plum tabular-nums">
                            {Array.isArray(selectedSnapshot.checklist)
                              ? selectedSnapshot.checklist.length
                              : 0}
                          </p>
                          <p className="text-[10px] text-muted">Checklist</p>
                        </div>
                        <div className="rounded-lg bg-paper border border-border p-2">
                          <p className="font-mono text-sm font-semibold text-plum tabular-nums">
                            {Array.isArray(selectedSnapshot.questions)
                              ? selectedSnapshot.questions.length
                              : 0}
                          </p>
                          <p className="text-[10px] text-muted">Questions</p>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1 text-xs">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
                        Base version
                      </span>
                      <select
                        value={baseNumber || ''}
                        onChange={(e) => setBaseNumber(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-border bg-paper text-xs text-plum focus:outline-none focus:border-iris"
                      >
                        {versions.map((v) => (
                          <option key={`base-${v.versionNumber}`} value={v.versionNumber}>
                            v{v.versionNumber} — {v.label || `Version ${v.versionNumber}`}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-muted">
                        Compare to
                      </span>
                      <select
                        value={targetNumber || ''}
                        onChange={(e) => setTargetNumber(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-border bg-paper text-xs text-plum focus:outline-none focus:border-iris"
                      >
                        {versions.map((v) => (
                          <option key={`target-${v.versionNumber}`} value={v.versionNumber}>
                            v{v.versionNumber} — {v.label || `Version ${v.versionNumber}`}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {loadingSnapshot && !diff ? (
                    <div className="flex items-center gap-2 py-6 text-xs text-muted">
                      <Loader2 className="w-4 h-4 animate-spin text-iris" aria-hidden="true" />
                      Comparing snapshots...
                    </div>
                  ) : diff ? (
                    !diff.hasChanges ? (
                      <div className="rounded-xl border border-border bg-canvas/50 p-4 text-xs text-muted text-center">
                        No differences between v{baseNumber} and v{targetNumber}.
                      </div>
                    ) : (
                      <div className="space-y-4 text-xs">
                        {diff.overview.changed && (
                          <div className="rounded-xl border border-border p-3.5 space-y-2">
                            <p className="font-mono text-[10px] uppercase tracking-wider text-iris-deep font-medium">
                              Project Overview Changed
                            </p>
                            <div className="space-y-1.5">
                              <p className="rounded-lg bg-missing-bg/60 border border-missing-text/20 p-2 text-missing-text">
                                <span className="font-mono font-semibold mr-1">-</span>
                                {diff.overview.before || '(empty)'}
                              </p>
                              <p className="rounded-lg bg-confirmed-bg/70 border border-confirmed-text/20 p-2 text-confirmed-text">
                                <span className="font-mono font-semibold mr-1">+</span>
                                {diff.overview.after || '(empty)'}
                              </p>
                            </div>
                          </div>
                        )}

                        {(diff.deliverables.added.length > 0 ||
                          diff.deliverables.removed.length > 0) && (
                          <div className="rounded-xl border border-border p-3.5 space-y-2">
                            <p className="font-mono text-[10px] uppercase tracking-wider text-iris-deep font-medium">
                              Deliverables
                            </p>
                            {diff.deliverables.removed.map((item, idx) => (
                              <p
                                key={`dr-${idx}`}
                                className="rounded-md bg-missing-bg/60 px-2.5 py-1 text-missing-text"
                              >
                                - {item}
                              </p>
                            ))}
                            {diff.deliverables.added.map((item, idx) => (
                              <p
                                key={`da-${idx}`}
                                className="rounded-md bg-confirmed-bg/70 px-2.5 py-1 text-confirmed-text"
                              >
                                + {item}
                              </p>
                            ))}
                          </div>
                        )}

                        {(diff.checklist.added.length > 0 ||
                          diff.checklist.removed.length > 0 ||
                          diff.checklist.modified.length > 0) && (
                          <div className="rounded-xl border border-border p-3.5 space-y-2">
                            <p className="font-mono text-[10px] uppercase tracking-wider text-iris-deep font-medium">
                              Checklist
                            </p>
                            {diff.checklist.removed.map((item) => (
                              <p
                                key={`cr-${item.id}`}
                                className="rounded-md bg-missing-bg/60 px-2.5 py-1 text-missing-text"
                              >
                                - {item.task}
                              </p>
                            ))}
                            {diff.checklist.added.map((item) => (
                              <p
                                key={`ca-${item.id}`}
                                className="rounded-md bg-confirmed-bg/70 px-2.5 py-1 text-confirmed-text"
                              >
                                + {item.task}
                              </p>
                            ))}
                            {diff.checklist.modified.map(({ before, after }) => (
                              <p
                                key={`cm-${after.id}`}
                                className="rounded-md bg-unclear-bg/70 px-2.5 py-1 text-unclear-text"
                              >
                                ~ {before.task} → {after.task} ({after.status}
                                {after.completed ? ', done' : ''})
                              </p>
                            ))}
                          </div>
                        )}

                        {(diff.questions.added.length > 0 ||
                          diff.questions.removed.length > 0 ||
                          diff.questions.modified.length > 0) && (
                          <div className="rounded-xl border border-border p-3.5 space-y-2">
                            <p className="font-mono text-[10px] uppercase tracking-wider text-iris-deep font-medium">
                              Client Questions
                            </p>
                            {diff.questions.removed.map((item) => (
                              <p
                                key={`qr-${item.id}`}
                                className="rounded-md bg-missing-bg/60 px-2.5 py-1 text-missing-text"
                              >
                                - {item.question}
                              </p>
                            ))}
                            {diff.questions.added.map((item) => (
                              <p
                                key={`qa-${item.id}`}
                                className="rounded-md bg-confirmed-bg/70 px-2.5 py-1 text-confirmed-text"
                              >
                                + {item.question}
                              </p>
                            ))}
                            {diff.questions.modified.map(({ after }) => (
                              <p
                                key={`qm-${after.id}`}
                                className="rounded-md bg-unclear-bg/70 px-2.5 py-1 text-unclear-text"
                              >
                                ~ [P{after.priority}] {after.question}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  ) : null}
                </div>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
