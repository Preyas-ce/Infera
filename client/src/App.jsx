import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { CheckCircle2, Loader2, Save } from 'lucide-react';
import Header from './components/Header.jsx';
import AuthModal from './components/AuthModal.jsx';
import SaveProjectModal from './components/SaveProjectModal.jsx';
import AmbientBackground from './components/AmbientBackground.jsx';
import ClarityCompanion from './components/ClarityCompanion.jsx';
import LandingPage from './components/LandingPage.jsx';
import RequestInput from './components/RequestInput.jsx';
import WorkspaceSummaryBar from './components/WorkspaceSummaryBar.jsx';
import ClarifyFirstPanel from './components/ClarifyFirstPanel.jsx';
import OriginalRequestCard from './components/OriginalRequestCard.jsx';
import ClassificationPanel from './components/ClassificationPanel.jsx';
import EditableBriefCard from './components/EditableBriefCard.jsx';
import ChecklistPanel from './components/ChecklistPanel.jsx';
import QuestionsPanel from './components/QuestionsPanel.jsx';
import {
  createEditableBriefFromBaseline,
  createEditableChecklistFromBaseline,
  createEditableQuestionsFromBaseline,
  isBriefDirty,
} from './utils/editingState.js';
import { buildApiUrl } from './utils/api.js';
import { projectsApi } from './utils/projectsApi.js';
import {
  downloadMarkdownFile,
  formatBriefAndQuestions,
} from './utils/formatters.js';
import { formatLanguageSummary } from './utils/languageLabels.js';
import { useAuth } from './context/AuthContext.jsx';

const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const ProjectsPage = lazy(() => import('./pages/ProjectsPage.jsx'));
const ProjectWorkspacePage = lazy(() => import('./pages/ProjectWorkspacePage.jsx'));
const ProjectReportPage = lazy(() => import('./pages/ProjectReportPage.jsx'));
const ClientReviewPage = lazy(() => import('./pages/ClientReviewPage.jsx'));

const REQUEST_TIMEOUT_MS = 30000;

function RouteFallback() {
  return (
    <div className="py-20 flex items-center justify-center gap-2 text-sm text-muted">
      <Loader2 className="w-4 h-4 animate-spin text-iris" aria-hidden="true" />
      Loading...
    </div>
  );
}

function suggestProjectTitle(requestText = '', brief = null) {
  const source = (brief?.overview || requestText || '').trim().replace(/\s+/g, ' ');
  if (!source) return 'Untitled Project Brief';
  const sentence = source.split(/[.!?\n]/)[0].trim();
  const base = sentence || source;
  return base.length > 64 ? `${base.slice(0, 61).trim()}...` : base;
}

export default function App() {
  const { user, accessToken, signOut } = useAuth();
  const navigate = useNavigate();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [pendingSaveAfterAuth, setPendingSaveAfterAuth] = useState(false);
  const [savingProject, setSavingProject] = useState(false);
  const [saveProjectError, setSaveProjectError] = useState(null);
  const [savedProjectId, setSavedProjectId] = useState(null);

  const [mobileTab, setMobileTab] = useState('brief');
  const [requestText, setRequestText] = useState('');
  const [sourceLanguage, setSourceLanguage] = useState('auto');
  const [outputLanguage, setOutputLanguage] = useState('en');
  const [submittedText, setSubmittedText] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [editableBrief, setEditableBrief] = useState(null);
  const [editableChecklist, setEditableChecklist] = useState([]);
  const [editableQuestions, setEditableQuestions] = useState([]);
  const [activeEvidenceId, setActiveEvidenceId] = useState(null);
  const [highlightNonce, setHighlightNonce] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [confirmingNewRequest, setConfirmingNewRequest] = useState(false);
  const [clariVisible, setClariVisible] = useState(true);

  const abortControllerRef = useRef(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // Automatically continue anonymous user's Save Project flow after signing in
  useEffect(() => {
    if (user && pendingSaveAfterAuth) {
      setPendingSaveAfterAuth(false);
      setAuthModalOpen(false);
      setSaveProjectError(null);
      setSaveModalOpen(true);
    }
  }, [user, pendingSaveAfterAuth]);

  const checklistBaselineSnapshot = useMemo(
    () => (analysis ? createEditableChecklistFromBaseline(analysis.checklist) : []),
    [analysis]
  );

  const questionsBaselineSnapshot = useMemo(
    () => (analysis ? createEditableQuestionsFromBaseline(analysis.clientQuestions) : []),
    [analysis]
  );

  const hasChecklistChanges = useMemo(() => {
    if (!analysis) return false;
    return JSON.stringify(editableChecklist) !== JSON.stringify(checklistBaselineSnapshot);
  }, [analysis, editableChecklist, checklistBaselineSnapshot]);

  const hasQuestionChanges = useMemo(() => {
    if (!analysis) return false;
    return JSON.stringify(editableQuestions) !== JSON.stringify(questionsBaselineSnapshot);
  }, [analysis, editableQuestions, questionsBaselineSnapshot]);

  const hasAnyEdits = useMemo(
    () => isBriefDirty(editableBrief) || hasChecklistChanges || hasQuestionChanges,
    [editableBrief, hasChecklistChanges, hasQuestionChanges]
  );

  const cancelInFlightRequest = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    requestSeqRef.current += 1;
  };

  const handleAnalyze = async () => {
    const trimmed = requestText.trim();
    if (trimmed.length < 5) {
      setError('Please enter at least 5 characters to analyse.');
      return;
    }
    if (requestText.length > 5000) {
      setError('Request must be at most 5000 characters long.');
      return;
    }

    cancelInFlightRequest();
    const currentSeq = requestSeqRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    setIsLoading(true);
    setError(null);
    setConfirmingNewRequest(false);

    try {
      const response = await fetch(buildApiUrl('/api/analyze'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestText,
          sourceLanguage,
          outputLanguage,
        }),
        signal: controller.signal,
      });

      if (currentSeq !== requestSeqRef.current) return;

      let payload = null;
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        payload = await response.json();
      }

      if (currentSeq !== requestSeqRef.current) return;

      if (!response.ok) {
        if (payload?.error) throw new Error(payload.error);
        if (response.status >= 502) {
          throw new Error('Unable to reach the analysis server. Make sure the backend is running.');
        }
        throw new Error(`Analysis failed with status ${response.status}. Please try again.`);
      }

      if (!payload) {
        throw new Error('Received an unexpected response from the server.');
      }

      setSubmittedText(requestText);
      setAnalysis(payload);
      setSavedProjectId(null);
      setActiveEvidenceId(null);
      setHighlightNonce(0);
      setEditableBrief(createEditableBriefFromBaseline(payload.brief));
      setEditableChecklist(createEditableChecklistFromBaseline(payload.checklist));
      setEditableQuestions(createEditableQuestionsFromBaseline(payload.clientQuestions));
      setMobileTab('brief');
    } catch (err) {
      if (currentSeq !== requestSeqRef.current) return;
      if (err?.name === 'AbortError') {
        if (timedOut) setError('The analysis request timed out. Please try again.');
        return;
      }
      if (err instanceof TypeError) {
        setError(
          'Unable to reach the analysis server. Make sure the backend is running on port 5000.'
        );
      } else {
        setError(err.message || 'Something went wrong while analysing the request.');
      }
    } finally {
      clearTimeout(timeoutId);
      if (currentSeq === requestSeqRef.current) {
        abortControllerRef.current = null;
        setIsLoading(false);
      }
    }
  };

  const performReset = () => {
    cancelInFlightRequest();
    setRequestText('');
    setSubmittedText('');
    setAnalysis(null);
    setSavedProjectId(null);
    setEditableBrief(null);
    setEditableChecklist([]);
    setEditableQuestions([]);
    setActiveEvidenceId(null);
    setHighlightNonce(0);
    setError(null);
    setIsLoading(false);
    setConfirmingNewRequest(false);
    setMobileTab('brief');
    navigate('/try');
  };

  const handleRequestNew = () => {
    if (analysis && hasAnyEdits) {
      setConfirmingNewRequest(true);
      return;
    }
    performReset();
  };

  const handleSaveProjectClick = () => {
    if (!analysis) return;
    if (!user || !accessToken) {
      setPendingSaveAfterAuth(true);
      setAuthModalOpen(true);
      return;
    }
    setSaveProjectError(null);
    setSaveModalOpen(true);
  };

  const handleConfirmSaveProject = async (title) => {
    if (savingProject || !analysis || !accessToken) return;
    setSavingProject(true);
    setSaveProjectError(null);
    try {
      const created = await projectsApi.createProject({
        accessToken,
        payload: {
          title,
          requestText: submittedText,
          analysis,
          brief: editableBrief,
          checklist: editableChecklist,
          questions: editableQuestions,
          sourceLanguage: analysis.languageMeta?.sourceLanguage ?? sourceLanguage,
          outputLanguage: analysis.languageMeta?.outputLanguage ?? outputLanguage,
          detectedLang: analysis.languageMeta?.detectedLanguage ?? 'unknown',
        },
      });
      setSaveModalOpen(false);
      setSavedProjectId(created.project.id);
      navigate(`/projects/${created.project.id}`);
    } catch (err) {
      if (err?.isAuthError) {
        setSaveModalOpen(false);
        setPendingSaveAfterAuth(true);
        setAuthModalOpen(true);
        return;
      }
      setSaveProjectError(err?.message || 'Unable to save project.');
    } finally {
      setSavingProject(false);
    }
  };

  const handleSelectEvidence = (id) => {
    setActiveEvidenceId(id);
    if (id) {
      setHighlightNonce((n) => n + 1);
      setMobileTab('source');
    }
  };

  const handleExportMarkdown = () => {
    if (!editableBrief) return;
    const markdown = formatBriefAndQuestions(
      editableBrief,
      editableQuestions,
      editableChecklist
    );
    downloadMarkdownFile('infera-project-brief.md', markdown);
  };

  const tryElement = !analysis ? (
    <RequestInput
      value={requestText}
      onChange={(nextValue) => {
        setRequestText(nextValue);
        if (error) setError(null);
      }}
      sourceLanguage={sourceLanguage}
      onSourceLanguageChange={setSourceLanguage}
      outputLanguage={outputLanguage}
      onOutputLanguageChange={setOutputLanguage}
      onSubmit={handleAnalyze}
      isLoading={isLoading}
      error={error}
      clariVisible={clariVisible}
      onDismissClari={() => setClariVisible(false)}
      onReopenClari={() => setClariVisible(true)}
    />
  ) : (
    <div className="py-6 sm:py-8 space-y-6">
      {/* Save Project callout bar */}
      <div className="no-print bg-paper border border-iris/25 rounded-2xl px-4 sm:px-5 py-3 shadow-card flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="text-xs text-muted">
            {savedProjectId ? (
              <span className="inline-flex items-center gap-1.5 text-confirmed-text font-medium">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                Project saved to your account.
              </span>
            ) : user ? (
              'Save this analysis and your edits to reopen later with version history.'
            ) : (
              'Sign in to save this brief to your private projects. Your draft stays intact during sign-in.'
            )}
          </div>
          {analysis.languageMeta && (
            <p className="inline-flex items-center font-mono text-[11px] text-iris-deep bg-iris-soft px-2 py-0.5 rounded-md">
              {formatLanguageSummary(analysis.languageMeta)}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={handleSaveProjectClick}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-iris text-paper text-xs font-medium hover:bg-iris-deep transition-colors shadow-card focus:outline-none focus:ring-2 focus:ring-iris focus:ring-offset-2"
        >
          <Save className="w-3.5 h-3.5" aria-hidden="true" />
          Save Project
        </button>
      </div>

      <WorkspaceSummaryBar
        confirmedCount={analysis.confirmed?.length || 0}
        unclearCount={analysis.unclear?.length || 0}
        missingCount={analysis.missing?.length || 0}
        questionCount={editableQuestions.length}
        verifiedConfirmedCount={analysis.meta?.verifiedConfirmedCount || 0}
        hasUnsavedEdits={hasAnyEdits}
        onExportMarkdown={handleExportMarkdown}
        onPrint={() => window.print()}
      />

      <ClarifyFirstPanel
        missing={analysis.missing}
        unclear={analysis.unclear}
        questions={editableQuestions}
        onSelectEvidence={handleSelectEvidence}
      />

      <div className="no-print">
        <ClarityCompanion
          variant="workspace"
          title="Clari · Review Guide"
          visible={clariVisible}
          onDismiss={() => setClariVisible(false)}
          onReopen={() => setClariVisible(true)}
          message="Start with the unresolved decisions above, inspect each highlighted quote verbatim, and confirm every decision yourself before exporting."
        />
      </div>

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
            requestText={submittedText}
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
            onResetToBaseline={() => setEditableBrief(createEditableBriefFromBaseline(analysis.brief))}
            meta={analysis.meta}
            onSelectEvidence={handleSelectEvidence}
          />
          <ChecklistPanel
            checklist={editableChecklist}
            onChange={setEditableChecklist}
            onResetToBaseline={() => setEditableChecklist(createEditableChecklistFromBaseline(analysis.checklist))}
            onSelectEvidence={handleSelectEvidence}
            hasBaselineChanges={hasChecklistChanges}
          />
          <QuestionsPanel
            brief={editableBrief}
            checklist={editableChecklist}
            questions={editableQuestions}
            onChange={setEditableQuestions}
            onResetToBaseline={() => setEditableQuestions(createEditableQuestionsFromBaseline(analysis.clientQuestions))}
            hasBaselineChanges={hasQuestionChanges}
          />
        </div>
      </div>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen bg-canvas text-ink flex flex-col overflow-x-clip">
        <AmbientBackground />
        <div className="relative z-10 flex-1 flex flex-col">
          <Header
            onReset={handleRequestNew}
            hasAnalysis={Boolean(analysis)}
            user={user}
            onOpenAuth={() => {
              setPendingSaveAfterAuth(false);
              setAuthModalOpen(true);
            }}
            onSignOut={signOut}
          />

          {confirmingNewRequest && (
            <div
              role="alert"
              className="no-print border-b border-unclear-text/25 bg-unclear-bg/90 px-4 sm:px-6 py-3"
            >
              <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-plum">
                <span>
                  Start a new request? Your current edits to the brief, checklist, or questions will
                  be discarded.
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmingNewRequest(false)}
                    className="px-3 py-1.5 rounded-lg border border-border bg-paper text-xs font-medium text-plum hover:border-iris/50 focus:outline-none focus:ring-2 focus:ring-iris"
                  >
                    Keep Working
                  </button>
                  <button
                    type="button"
                    onClick={performReset}
                    className="px-3 py-1.5 rounded-lg border border-missing-text/40 bg-missing-bg text-xs font-medium text-missing-text hover:brightness-95 focus:outline-none focus:ring-2 focus:ring-iris"
                  >
                    Discard &amp; Start New
                  </button>
                </div>
              </div>
            </div>
          )}

          <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6">
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                <Route
                  path="/"
                  element={
                    <LandingPage
                      onStartReview={() => navigate('/try')}
                      clariVisible={clariVisible}
                      onDismissClari={() => setClariVisible(false)}
                      onReopenClari={() => setClariVisible(true)}
                    />
                  }
                />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/try" element={tryElement} />
                <Route
                  path="/projects"
                  element={<ProjectsPage onOpenAuth={() => setAuthModalOpen(true)} />}
                />
                <Route
                  path="/projects/:id"
                  element={<ProjectWorkspacePage onOpenAuth={() => setAuthModalOpen(true)} />}
                />
                <Route path="/projects/:id/report" element={<ProjectReportPage />} />
                <Route path="/share" element={<ClientReviewPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </main>
        </div>

        <AuthModal
          isOpen={authModalOpen}
          onClose={() => {
            setAuthModalOpen(false);
            if (!user) setPendingSaveAfterAuth(false);
          }}
        />
        <SaveProjectModal
          isOpen={saveModalOpen}
          defaultTitle={suggestProjectTitle(submittedText, editableBrief)}
          isSaving={savingProject}
          error={saveProjectError}
          onClose={() => setSaveModalOpen(false)}
          onSave={handleConfirmSaveProject}
        />
      </div>
    </MotionConfig>
  );
}
