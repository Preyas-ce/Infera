import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import Header from './components/Header.jsx';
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
import { TRANSITIONS } from './utils/motion.js';
import {
  downloadMarkdownFile,
  formatBriefAndQuestions,
} from './utils/formatters.js';

const REQUEST_TIMEOUT_MS = 30000;

export default function App() {
  const [view, setView] = useState('landing'); // 'landing' | 'input' | 'workspace'
  const [mobileTab, setMobileTab] = useState('brief'); // 'source' | 'brief'
  const [requestText, setRequestText] = useState('');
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

  // Abort any in-flight request on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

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
        body: JSON.stringify({ requestText }),
        signal: controller.signal,
      });

      // Ignore stale responses if a newer request or reset happened
      if (currentSeq !== requestSeqRef.current) return;

      let payload = null;
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        payload = await response.json();
      }

      if (currentSeq !== requestSeqRef.current) return;

      if (!response.ok) {
        if (payload?.error) {
          throw new Error(payload.error);
        }
        if (response.status >= 502) {
          throw new Error(
            'Unable to reach the analysis server. Make sure the backend is running.'
          );
        }
        throw new Error(`Analysis failed with status ${response.status}. Please try again.`);
      }

      if (!payload) {
        throw new Error('Received an unexpected response from the server.');
      }

      setSubmittedText(requestText);
      setAnalysis(payload);
      setActiveEvidenceId(null);
      setHighlightNonce(0);
      setEditableBrief(createEditableBriefFromBaseline(payload.brief));
      setEditableChecklist(createEditableChecklistFromBaseline(payload.checklist));
      setEditableQuestions(createEditableQuestionsFromBaseline(payload.clientQuestions));
      setMobileTab('brief');
      setView('workspace');
    } catch (err) {
      if (currentSeq !== requestSeqRef.current) return;
      if (err?.name === 'AbortError') {
        if (timedOut) {
          setError('The analysis request timed out. Please try again.');
        }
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
    setEditableBrief(null);
    setEditableChecklist([]);
    setEditableQuestions([]);
    setActiveEvidenceId(null);
    setHighlightNonce(0);
    setError(null);
    setIsLoading(false);
    setConfirmingNewRequest(false);
    setMobileTab('brief');
    setView('input');
  };

  const handleRequestNew = () => {
    if (view === 'workspace' && hasAnyEdits) {
      setConfirmingNewRequest(true);
      return;
    }
    performReset();
  };

  const handleGoHome = () => {
    setConfirmingNewRequest(false);
    setView('landing');
  };

  const handleStartReview = () => {
    setConfirmingNewRequest(false);
    setView(analysis ? 'workspace' : 'input');
  };

  const handleResetBrief = () => {
    if (!analysis) return;
    setEditableBrief(createEditableBriefFromBaseline(analysis.brief));
  };

  const handleResetChecklist = () => {
    if (!analysis) return;
    setEditableChecklist(createEditableChecklistFromBaseline(analysis.checklist));
  };

  const handleResetQuestions = () => {
    if (!analysis) return;
    setEditableQuestions(createEditableQuestionsFromBaseline(analysis.clientQuestions));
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

  const handlePrint = () => {
    window.print();
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen bg-canvas text-ink flex flex-col overflow-x-clip">
        <AmbientBackground />
        <div className="relative z-10 flex-1 flex flex-col">
          <Header
        view={view}
        onGoHome={handleGoHome}
        onStartReview={handleStartReview}
        onReset={handleRequestNew}
      />

      {confirmingNewRequest && (
        <div
          role="alert"
          className="border-b border-unclear-text/25 bg-unclear-bg/90 px-4 sm:px-6 py-3"
        >
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-plum">
            <span>
              Start a new request? Your current edits to the brief, checklist, or questions will be
              discarded.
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
        <AnimatePresence mode="wait" initial={false}>
          {view === 'landing' && (
            <motion.div
              key="view-landing"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={TRANSITIONS.view}
            >
              <LandingPage
                onStartReview={handleStartReview}
                clariVisible={clariVisible}
                onDismissClari={() => setClariVisible(false)}
                onReopenClari={() => setClariVisible(true)}
              />
            </motion.div>
          )}

          {view === 'input' && (
            <motion.div
              key="view-input"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={TRANSITIONS.view}
            >
              <RequestInput
                value={requestText}
                onChange={(nextValue) => {
                  setRequestText(nextValue);
                  if (error) setError(null);
                }}
                onSubmit={handleAnalyze}
                isLoading={isLoading}
                error={error}
                clariVisible={clariVisible}
                onDismissClari={() => setClariVisible(false)}
                onReopenClari={() => setClariVisible(true)}
              />
            </motion.div>
          )}

          {view === 'workspace' && analysis && (
            <motion.div
              key="view-workspace"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={TRANSITIONS.view}
              className="py-6 sm:py-8 space-y-6"
            >
            <WorkspaceSummaryBar
              confirmedCount={analysis.confirmed?.length || 0}
              unclearCount={analysis.unclear?.length || 0}
              missingCount={analysis.missing?.length || 0}
              questionCount={editableQuestions.length}
              verifiedConfirmedCount={analysis.meta?.verifiedConfirmedCount || 0}
              hasUnsavedEdits={hasAnyEdits}
              onExportMarkdown={handleExportMarkdown}
              onPrint={handlePrint}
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

            {/* Mobile workspace switcher */}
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
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-iris ${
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
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-iris ${
                  mobileTab === 'source'
                    ? 'bg-iris text-paper'
                    : 'bg-paper text-plum border border-border'
                }`}
              >
                Source &amp; Evidence
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left column: Original Request + Classification */}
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

              {/* Right column: Editable Brief + Checklist + Questions */}
              <div
                className={`lg:col-span-7 space-y-5 ${
                  mobileTab === 'brief' ? 'block' : 'hidden lg:block'
                }`}
              >
                <EditableBriefCard
                  brief={editableBrief}
                  onSave={setEditableBrief}
                  onResetToBaseline={handleResetBrief}
                  meta={analysis.meta}
                  onSelectEvidence={handleSelectEvidence}
                />
                <ChecklistPanel
                  checklist={editableChecklist}
                  onChange={setEditableChecklist}
                  onResetToBaseline={handleResetChecklist}
                  onSelectEvidence={handleSelectEvidence}
                  hasBaselineChanges={hasChecklistChanges}
                />
                <QuestionsPanel
                  brief={editableBrief}
                  checklist={editableChecklist}
                  questions={editableQuestions}
                  onChange={setEditableQuestions}
                  onResetToBaseline={handleResetQuestions}
                  hasBaselineChanges={hasQuestionChanges}
                />
              </div>
            </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
        </div>
      </div>
    </MotionConfig>
  );
}
