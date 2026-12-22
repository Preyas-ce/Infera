import { useMemo, useState } from 'react';
import Header from './components/Header.jsx';
import LandingPage from './components/LandingPage.jsx';
import RequestInput from './components/RequestInput.jsx';
import WorkspaceSummaryBar from './components/WorkspaceSummaryBar.jsx';
import OriginalRequestCard from './components/OriginalRequestCard.jsx';
import ClassificationPanel from './components/ClassificationPanel.jsx';
import EditableBriefCard from './components/EditableBriefCard.jsx';
import ChecklistPanel from './components/ChecklistPanel.jsx';
import QuestionsPanel from './components/QuestionsPanel.jsx';
import {
  createEditableBriefFromBaseline,
  createEditableChecklistFromBaseline,
  createEditableQuestionsFromBaseline,
} from './utils/editingState.js';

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

  const handleAnalyze = async () => {
    const trimmed = requestText.trim();
    if (trimmed.length < 5) {
      setError('Please enter at least 5 characters to analyse.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestText }),
      });

      let payload = null;
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        payload = await response.json();
      }

      if (!response.ok) {
        if (payload?.error) {
          throw new Error(payload.error);
        }
        if (response.status >= 502) {
          throw new Error(
            'Unable to reach the analysis server. Make sure the backend is running on port 5000.'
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
      if (err instanceof TypeError) {
        setError(
          'Unable to reach the analysis server. Make sure the backend is running on port 5000.'
        );
      } else {
        setError(err.message || 'Something went wrong while analysing the request.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = () => {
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
    setMobileTab('brief');
    setView('input');
  };

  const handleGoHome = () => {
    setView('landing');
  };

  const handleStartReview = () => {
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

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col overflow-x-clip">
      <Header
        view={view}
        onGoHome={handleGoHome}
        onStartReview={handleStartReview}
        onReset={handleReset}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6">
        {view === 'landing' && <LandingPage onStartReview={handleStartReview} />}

        {view === 'input' && (
          <RequestInput
            value={requestText}
            onChange={(nextValue) => {
              setRequestText(nextValue);
              if (error) setError(null);
            }}
            onSubmit={handleAnalyze}
            isLoading={isLoading}
            error={error}
          />
        )}

        {view === 'workspace' && analysis && (
          <div className="py-6 sm:py-8 space-y-6">
            <WorkspaceSummaryBar
              confirmedCount={analysis.confirmed?.length || 0}
              unclearCount={analysis.unclear?.length || 0}
              missingCount={analysis.missing?.length || 0}
              questionCount={editableQuestions.length}
              verifiedConfirmedCount={analysis.meta?.verifiedConfirmedCount || 0}
            />

            {/* Mobile workspace switcher */}
            <div
              role="tablist"
              aria-label="Workspace sections"
              className="lg:hidden sticky top-16 z-30 -mx-4 px-4 py-2 bg-canvas/95 backdrop-blur-sm border-b border-border flex gap-2"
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
              {/* Left column: Sticky Original Request + Classification */}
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
          </div>
        )}
      </main>
    </div>
  );
}
