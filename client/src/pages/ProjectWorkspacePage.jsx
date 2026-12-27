import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  History,
  Loader2,
  Save,
  Share2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { projectsApi } from '../utils/projectsApi.js';
import { isWorkspaceSnapshotEqual } from '../utils/versionDiff.js';
import {
  downloadMarkdownFile,
  formatBriefAndQuestions,
} from '../utils/formatters.js';
import { formatLanguageSummary } from '../utils/languageLabels.js';
import WorkspaceSummaryBar from '../components/WorkspaceSummaryBar.jsx';
import ClarifyFirstPanel from '../components/ClarifyFirstPanel.jsx';
import OriginalRequestCard from '../components/OriginalRequestCard.jsx';
import ClassificationPanel from '../components/ClassificationPanel.jsx';
import EditableBriefCard from '../components/EditableBriefCard.jsx';
import ChecklistPanel from '../components/ChecklistPanel.jsx';
import QuestionsPanel from '../components/QuestionsPanel.jsx';
import VersionHistoryDrawer from '../components/VersionHistoryDrawer.jsx';
import ShareProjectModal from '../components/ShareProjectModal.jsx';
import DecisionHistoryPanel from '../components/DecisionHistoryPanel.jsx';

export default function ProjectWorkspacePage({ onOpenAuth }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, accessToken, loading: authLoading } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [authExpired, setAuthExpired] = useState(false);

  const [project, setProject] = useState(null);
  const [originalRequest, setOriginalRequest] = useState(null);
  const [analysis, setAnalysis] = useState(null);

  const [editableBrief, setEditableBrief] = useState(null);
  const [editableChecklist, setEditableChecklist] = useState([]);
  const [editableQuestions, setEditableQuestions] = useState([]);
  const [savedSnapshot, setSavedSnapshot] = useState(null);

  const [saving, setSaving] = useState(false);
  const [saveLabel, setSaveLabel] = useState('');
  const [saveNotice, setSaveNotice] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const [activeEvidenceId, setActiveEvidenceId] = useState(null);
  const [highlightNonce, setHighlightNonce] = useState(0);
  const [mobileTab, setMobileTab] = useState('brief');

  const mountedRef = useRef(true);
  const activeProjectIdRef = useRef(id);
  const loadReqIdRef = useRef(0);
  const saveReqIdRef = useRef(0);

  activeProjectIdRef.current = id;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loadReqIdRef.current += 1;
      saveReqIdRef.current += 1;
    };
  }, []);

  const clearProjectState = useCallback(() => {
    setProject(null);
    setOriginalRequest(null);
    setAnalysis(null);
    setEditableBrief(null);
    setEditableChecklist([]);
    setEditableQuestions([]);
    setSavedSnapshot(null);
    setSaveLabel('');
    setSaveNotice(null);
    setSaving(false);
    setHistoryOpen(false);
    setShareOpen(false);
    setActiveEvidenceId(null);
    setHighlightNonce(0);
    setMobileTab('brief');
  }, []);

  const hydrate = useCallback((data) => {
    setProject(data.project);
    setOriginalRequest(data.originalRequest);
    setAnalysis(data.analysis);
    const ws = data.workspace || {};
    setEditableBrief(ws.brief || null);
    setEditableChecklist(Array.isArray(ws.checklist) ? ws.checklist : []);
    setEditableQuestions(Array.isArray(ws.questions) ? ws.questions : []);
    setSavedSnapshot({
      brief: ws.brief || null,
      checklist: Array.isArray(ws.checklist) ? ws.checklist : [],
      questions: Array.isArray(ws.questions) ? ws.questions : [],
    });
  }, []);

  useEffect(() => {
    loadReqIdRef.current += 1;
    saveReqIdRef.current += 1;
    const reqId = loadReqIdRef.current;
    const reqProjectId = id;

    // Immediately clear previous project data so stale data never shows under a new route/error
    clearProjectState();
    setError(null);
    setAuthExpired(false);

    if (authLoading) return;
    if (!user || !accessToken) {
      setLoading(false);
      return;
    }

    setLoading(true);

    projectsApi
      .getProject({ accessToken, projectId: reqProjectId })
      .then((data) => {
        if (
          !mountedRef.current ||
          reqId !== loadReqIdRef.current ||
          reqProjectId !== activeProjectIdRef.current
        ) {
          return;
        }
        hydrate(data);
      })
      .catch((err) => {
        if (
          !mountedRef.current ||
          reqId !== loadReqIdRef.current ||
          reqProjectId !== activeProjectIdRef.current
        ) {
          return;
        }
        if (err?.isAuthError) setAuthExpired(true);
        setError(err?.message || 'Unable to load this project.');
      })
      .finally(() => {
        if (
          mountedRef.current &&
          reqId === loadReqIdRef.current &&
          reqProjectId === activeProjectIdRef.current
        ) {
          setLoading(false);
        }
      });
  }, [id, user, accessToken, authLoading, clearProjectState, hydrate]);

  const currentSnapshot = useMemo(
    () => ({
      brief: editableBrief,
      checklist: editableChecklist,
      questions: editableQuestions,
    }),
    [editableBrief, editableChecklist, editableQuestions]
  );

  const isDirty = useMemo(() => {
    if (!savedSnapshot || !editableBrief) return false;
    return !isWorkspaceSnapshotEqual(savedSnapshot, currentSnapshot);
  }, [savedSnapshot, currentSnapshot, editableBrief]);

  // Build safe human-readable target labels for DecisionHistoryPanel (falls back to targetId)
  const targetLabelMap = useMemo(() => {
    const map = {
      'brief:overview': 'Project Overview',
      'brief:unresolved': 'Unresolved Note',
      'brief:brief': 'Project Brief',
    };

    const deliverables = Array.isArray(editableBrief?.deliverableItems)
      ? editableBrief.deliverableItems
      : [];
    deliverables.forEach((d) => {
      if (d?.id && d?.text) map[`deliverable:${d.id}`] = d.text;
    });

    (Array.isArray(editableChecklist) ? editableChecklist : []).forEach((c) => {
      if (c?.id && c?.task) map[`checklist:${c.id}`] = c.task;
    });

    (Array.isArray(editableQuestions) ? editableQuestions : []).forEach((q) => {
      if (q?.id && q?.question) map[`question:${q.id}`] = q.question;
    });

    (Array.isArray(analysis?.unclear) ? analysis.unclear : []).forEach((u, i) => {
      const uid = u?.id || `unclear-${i + 1}`;
      if (u?.term) map[`unclear:${uid}`] = `“${u.term}”`;
    });

    (Array.isArray(analysis?.missing) ? analysis.missing : []).forEach((m, i) => {
      if (m?.category) {
        map[`missing:missing-${i + 1}`] = m.category;
        map[`missing:${m.category}`] = m.category;
      }
    });

    return map;
  }, [editableBrief, editableChecklist, editableQuestions, analysis]);

  const handleSaveChanges = async () => {
    if (saving || !project) return;
    if (!accessToken) {
      setAuthExpired(true);
      setError('Your session has expired. Please sign in to save changes.');
      return;
    }

    const reqId = ++saveReqIdRef.current;
    const reqProjectId = project.id;
    const snapshotToSave = {
      brief: editableBrief,
      checklist: editableChecklist,
      questions: editableQuestions,
    };

    setSaving(true);
    setError(null);
    setSaveNotice(null);
    try {
      const data = await projectsApi.updateWorkspace({
        accessToken,
        projectId: reqProjectId,
        payload: {
          brief: snapshotToSave.brief,
          checklist: snapshotToSave.checklist,
          questions: snapshotToSave.questions,
          label: saveLabel.trim() || null,
        },
      });
      if (
        !mountedRef.current ||
        reqId !== saveReqIdRef.current ||
        reqProjectId !== activeProjectIdRef.current
      ) {
        return;
      }
      setProject(data.project);
      setSavedSnapshot(snapshotToSave);
      setSaveLabel('');
      setSaveNotice(
        data.unchanged
          ? `No changes detected — still at v${data.project.currentVersion}.`
          : `Saved as version v${data.project.currentVersion}.`
      );
    } catch (err) {
      if (
        !mountedRef.current ||
        reqId !== saveReqIdRef.current ||
        reqProjectId !== activeProjectIdRef.current
      ) {
        return;
      }
      if (err?.isAuthError) setAuthExpired(true);
      setError(err?.message || 'Failed to save changes.');
    } finally {
      if (
        mountedRef.current &&
        reqId === saveReqIdRef.current &&
        reqProjectId === activeProjectIdRef.current
      ) {
        setSaving(false);
      }
    }
  };

  const handleRestored = (data) => {
    if (!data?.project || data.project.id !== activeProjectIdRef.current) return;
    setProject(data.project);
    const ws = data.workspace || {};
    setEditableBrief(ws.brief || null);
    setEditableChecklist(Array.isArray(ws.checklist) ? ws.checklist : []);
    setEditableQuestions(Array.isArray(ws.questions) ? ws.questions : []);
    setSavedSnapshot({
      brief: ws.brief || null,
      checklist: Array.isArray(ws.checklist) ? ws.checklist : [],
      questions: Array.isArray(ws.questions) ? ws.questions : [],
    });
    setHistoryOpen(false);
    setSaveNotice(
      `Restored into new version v${data.project.currentVersion}. Earlier snapshots remain intact.`
    );
  };

  const handleSelectEvidence = (evId) => {
    setActiveEvidenceId(evId);
    if (evId) {
      setHighlightNonce((n) => n + 1);
      setMobileTab('source');
    }
  };

  const handleExportMarkdown = () => {
    if (!editableBrief) return;
    const md = formatBriefAndQuestions(editableBrief, editableQuestions, editableChecklist, {
      languageMeta: {
        sourceLanguage: project?.sourceLanguage,
        outputLanguage: project?.outputLanguage,
        detectedLanguage: originalRequest?.detectedLang,
      },
      confirmed: analysis?.confirmed || [],
      unclear: analysis?.unclear || [],
    });
    const slug = (project?.title || 'infera-project')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    downloadMarkdownFile(`${slug || 'infera-project'}-v${project?.currentVersion || 1}.md`, md);
  };

  if (authLoading || loading) {
    return (
      <div className="py-20 flex items-center justify-center gap-2 text-sm text-muted">
        <Loader2 className="w-4 h-4 animate-spin text-iris" aria-hidden="true" />
        Loading project workspace...
      </div>
    );
  }

  if (!user || !accessToken || authExpired) {
    return (
      <section className="max-w-lg mx-auto py-16 text-center space-y-4">
        <h1 className="text-2xl font-semibold text-plum">
          {authExpired ? 'Your session has expired' : 'Sign in required'}
        </h1>
        <p className="text-sm text-muted">
          Please sign in to open this saved project workspace.
        </p>
        <button
          type="button"
          onClick={() => (onOpenAuth ? onOpenAuth() : navigate('/login'))}
          className="px-5 py-2.5 rounded-xl bg-iris text-paper text-sm font-medium hover:bg-iris-deep"
        >
          Sign in
        </button>
      </section>
    );
  }

  if (!project || !analysis) {
    return (
      <section className="max-w-lg mx-auto py-16 text-center space-y-4">
        <h1 className="text-2xl font-semibold text-plum">Project unavailable</h1>
        <p className="text-sm text-muted">{error || 'This project could not be found.'}</p>
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border bg-paper text-sm font-medium text-plum hover:border-iris/50"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to My Projects
        </Link>
      </section>
    );
  }

  return (
    <div className="py-6 sm:py-8 space-y-6">
      {/* Saved Project Top Bar */}
      <div className="no-print bg-paper border border-border rounded-2xl px-4 sm:px-5 py-3.5 shadow-card flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <Link
            to="/projects"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-plum shrink-0 focus:outline-none focus:ring-2 focus:ring-iris rounded"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Projects
          </Link>
          <span className="text-border" aria-hidden="true">/</span>
          <h1 className="text-sm sm:text-base font-semibold text-plum truncate">
            {project.title}
          </h1>
          <span className="font-mono text-[11px] font-medium text-iris-deep bg-iris-soft px-2 py-0.5 rounded-md shrink-0">
            v{project.currentVersion}
          </span>
          {isDirty ? (
            <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-unclear-bg text-unclear-text shrink-0">
              Unsaved changes
            </span>
          ) : (
            <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-confirmed-bg text-confirmed-text shrink-0">
              Saved
            </span>
          )}
          <span className="font-mono text-[11px] text-iris-deep bg-iris-soft/80 px-2 py-0.5 rounded-md">
            {formatLanguageSummary({
              sourceLanguage: project.sourceLanguage,
              outputLanguage: project.outputLanguage,
              detectedLanguage: originalRequest?.detectedLang,
            })}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            type="text"
            value={saveLabel}
            onChange={(e) => setSaveLabel(e.target.value)}
            maxLength={120}
            placeholder="Optional version label"
            aria-label="Optional version label"
            className="hidden sm:block w-44 px-2.5 py-1.5 rounded-lg border border-border bg-canvas/45 text-xs text-plum focus:outline-none focus:border-iris"
          />

          <button
            type="button"
            disabled={saving || !isDirty || !accessToken}
            onClick={handleSaveChanges}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-iris text-paper text-xs font-medium hover:bg-iris-deep transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-iris"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            Save Changes
          </button>

          <button
            type="button"
            disabled={!accessToken}
            title={
              isDirty
                ? 'Save changes before creating a new share link'
                : 'Share a pinned version snapshot'
            }
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-paper text-xs font-medium text-plum hover:border-iris/50 hover:bg-iris-soft/50 transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-iris"
          >
            <Share2 className="w-3.5 h-3.5 text-iris" aria-hidden="true" />
            Share
          </button>

          <button
            type="button"
            disabled={!accessToken}
            onClick={() => setHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-paper text-xs font-medium text-plum hover:border-iris/50 hover:bg-iris-soft/50 transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-iris"
          >
            <History className="w-3.5 h-3.5 text-iris" aria-hidden="true" />
            History
          </button>

          <Link
            to={`/projects/${project.id}/report`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-paper text-xs font-medium text-plum hover:border-iris/50 hover:bg-iris-soft/50 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
          >
            <FileText className="w-3.5 h-3.5 text-iris" aria-hidden="true" />
            PDF Report
          </Link>
        </div>
      </div>

      {isDirty && (
        <div
          role="status"
          className="no-print rounded-xl border border-unclear-text/25 bg-unclear-bg/65 px-4 py-2.5 text-xs text-unclear-text"
        >
          You have unsaved edits. Save your changes before creating a share link so clients see
          the latest version snapshot.
        </div>
      )}

      {saveNotice && (
        <div
          role="status"
          className="no-print rounded-xl border border-confirmed-text/25 bg-confirmed-bg/85 px-4 py-2.5 text-xs text-confirmed-text flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{saveNotice}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="no-print rounded-xl border border-missing-text/25 bg-missing-bg px-4 py-3 text-xs text-missing-text"
        >
          {error}
        </div>
      )}

      <WorkspaceSummaryBar
        confirmedCount={analysis.confirmed?.length || 0}
        unclearCount={analysis.unclear?.length || 0}
        missingCount={analysis.missing?.length || 0}
        questionCount={editableQuestions.length}
        verifiedConfirmedCount={analysis.meta?.verifiedConfirmedCount || 0}
        hasUnsavedEdits={isDirty}
        onExportMarkdown={handleExportMarkdown}
        onPrint={() => navigate(`/projects/${project.id}/report`)}
      />

      <ClarifyFirstPanel
        missing={analysis.missing}
        unclear={analysis.unclear}
        questions={editableQuestions}
        onSelectEvidence={handleSelectEvidence}
      />

      {/* Mobile switcher */}
      <div
        role="tablist"
        aria-label="Workspace sections"
        className="no-print lg:hidden sticky top-16 z-30 -mx-4 px-4 py-2 bg-canvas/95 backdrop-blur-sm border-b border-border flex gap-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'brief'}
          onClick={() => setMobileTab('brief')}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium ${
            mobileTab === 'brief'
              ? 'bg-iris text-paper'
              : 'bg-paper text-plum border border-border'
          }`}
        >
          Brief &amp; Actions
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'source'}
          onClick={() => setMobileTab('source')}
          className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium ${
            mobileTab === 'source'
              ? 'bg-iris text-paper'
              : 'bg-paper text-plum border border-border'
          }`}
        >
          Source &amp; Evidence
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className={`lg:col-span-5 space-y-5 ${
            mobileTab === 'source' ? 'block' : 'hidden lg:block'
          }`}
        >
          <OriginalRequestCard
            requestText={originalRequest?.rawText || ''}
            confirmed={analysis.confirmed}
            unclear={analysis.unclear}
            activeEvidenceId={activeEvidenceId}
            highlightNonce={highlightNonce}
            onSelectEvidence={handleSelectEvidence}
          />
          <ClassificationPanel
            confirmed={analysis.confirmed}
            unclear={analysis.unclear}
            missing={analysis.missing}
            activeEvidenceId={activeEvidenceId}
            onSelectEvidence={handleSelectEvidence}
          />
        </div>

        <div
          className={`lg:col-span-7 space-y-5 ${
            mobileTab === 'brief' ? 'block' : 'hidden lg:block'
          }`}
        >
          <EditableBriefCard
            brief={editableBrief}
            onSave={setEditableBrief}
            onResetToBaseline={() => setEditableBrief(analysis.brief)}
            meta={analysis.meta}
            onSelectEvidence={handleSelectEvidence}
          />
          <ChecklistPanel
            checklist={editableChecklist}
            onChange={setEditableChecklist}
            onResetToBaseline={() => setEditableChecklist(analysis.checklist || [])}
            onSelectEvidence={handleSelectEvidence}
            hasBaselineChanges={
              JSON.stringify(editableChecklist) !== JSON.stringify(analysis.checklist || [])
            }
          />
          <QuestionsPanel
            brief={editableBrief}
            checklist={editableChecklist}
            questions={editableQuestions}
            onChange={setEditableQuestions}
            onResetToBaseline={() => setEditableQuestions(analysis.clientQuestions || [])}
            hasBaselineChanges={
              JSON.stringify(editableQuestions) !== JSON.stringify(analysis.clientQuestions || [])
            }
          />
        </div>
      </div>

      <DecisionHistoryPanel
        projectId={project.id}
        accessToken={accessToken}
        targetLabelMap={targetLabelMap}
        onAuthExpired={() => setAuthExpired(true)}
      />

      <ShareProjectModal
        isOpen={shareOpen}
        projectId={project.id}
        currentVersionNumber={project.currentVersion}
        accessToken={accessToken}
        hasUnsavedChanges={isDirty}
        onClose={() => setShareOpen(false)}
        onAuthExpired={() => setAuthExpired(true)}
      />

      <VersionHistoryDrawer
        isOpen={historyOpen}
        projectId={project.id}
        currentVersionNumber={project.currentVersion}
        accessToken={accessToken}
        onClose={() => setHistoryOpen(false)}
        onRestored={handleRestored}
        onAuthExpired={() => setAuthExpired(true)}
      />
    </div>
  );
}
