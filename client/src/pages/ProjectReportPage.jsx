import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, Printer } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { projectsApi } from '../utils/projectsApi.js';
import { sortQuestionsByPriority } from '../utils/formatters.js';
import {
  AI_TRANSLATION_LABEL,
  formatLanguageSummary,
  normalizeEvidenceTranslation,
} from '../utils/languageLabels.js';

export default function ProjectReportPage() {
  const { id } = useParams();
  const { user, accessToken, loading: authLoading } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !accessToken) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    projectsApi
      .getProject({ accessToken, projectId: id })
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Unable to load report.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, user, accessToken, authLoading]);

  if (authLoading || loading) {
    return (
      <div className="py-20 flex items-center justify-center gap-2 text-sm text-muted">
        <Loader2 className="w-4 h-4 animate-spin text-iris" aria-hidden="true" />
        Preparing hand-off report...
      </div>
    );
  }

  if (!data) {
    return (
      <section className="max-w-lg mx-auto py-16 text-center space-y-4">
        <h1 className="text-2xl font-semibold text-plum">Report unavailable</h1>
        <p className="text-sm text-muted">{error || 'Please sign in to print this report.'}</p>
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border bg-paper text-sm font-medium text-plum"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to My Projects
        </Link>
      </section>
    );
  }

  const { project, originalRequest, analysis, workspace } = data;
  const brief = workspace?.brief || analysis?.brief || {};
  const checklist = Array.isArray(workspace?.checklist) ? workspace.checklist : [];
  const questions = sortQuestionsByPriority(
    Array.isArray(workspace?.questions) ? workspace.questions : []
  );
  const confirmed = Array.isArray(analysis?.confirmed) ? analysis.confirmed : [];
  const unclear = Array.isArray(analysis?.unclear) ? analysis.unclear : [];
  const missing = Array.isArray(analysis?.missing) ? analysis.missing : [];
  const deliverables = Array.isArray(brief.deliverableItems)
    ? brief.deliverableItems
    : (brief.confirmedDeliverables || []).map((t, i) => ({
        id: `d-${i}`,
        text: typeof t === 'string' ? t : t?.text,
        sourceType: 'ai',
      }));
  const reportDate = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'long',
  }).format(new Date());

  return (
    <div className="py-6 sm:py-10 max-w-4xl mx-auto space-y-6">
      {/* Toolbar hidden in print */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-paper border border-border rounded-2xl px-4 py-3 shadow-card">
        <Link
          to={`/projects/${project.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-plum hover:text-iris"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to Workspace
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-iris text-paper text-xs sm:text-sm font-medium hover:bg-iris-deep shadow-card focus:outline-none focus:ring-2 focus:ring-iris"
        >
          <Printer className="w-4 h-4" aria-hidden="true" />
          Print / Save as PDF
        </button>
      </div>

      {/* Printable Editorial Document */}
      <article className="report-sheet bg-paper border border-border rounded-2xl p-6 sm:p-10 shadow-elevated space-y-8 text-plum">
        {/* Report header */}
        <header className="pb-6 border-b border-border flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 font-semibold text-base text-plum">
              <span className="w-5 h-5 rounded-md bg-plum inline-flex items-center justify-center">
                <span className="w-2 h-2 rounded-sm bg-citrus rotate-12" />
              </span>
              Infera
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted font-normal border-l border-border pl-2">
                Hand-off Report
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-plum">
              {project.title}
            </h1>
            <p className="text-xs text-muted">
              AI suggests. Evidence supports. Humans decide.
            </p>
          </div>

          <dl className="text-xs space-y-1 sm:text-right shrink-0">
            <div>
              <dt className="inline text-muted">Report date: </dt>
              <dd className="inline font-medium text-plum">{reportDate}</dd>
            </div>
            <div>
              <dt className="inline text-muted">Version: </dt>
              <dd className="inline font-mono font-semibold text-iris-deep">
                v{project.currentVersion}
              </dd>
            </div>
            <div>
              <dt className="inline text-muted">Status: </dt>
              <dd className="inline font-mono uppercase text-[11px] px-2 py-0.5 rounded bg-citrus/70 text-plum">
                {String(project.status || 'draft').replace('_', ' ')}
              </dd>
            </div>
            <div>
              <dt className="sr-only">Languages</dt>
              <dd className="inline-block font-mono text-[11px] text-iris-deep bg-iris-soft px-2 py-0.5 rounded mt-1">
                {formatLanguageSummary({
                  sourceLanguage: project.sourceLanguage,
                  outputLanguage: project.outputLanguage,
                  detectedLanguage: originalRequest?.detectedLang,
                })}
              </dd>
            </div>
          </dl>
        </header>

        {/* Project Overview */}
        <section className="space-y-2 break-inside-avoid">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-iris font-semibold">
            Project Overview
          </h2>
          <p className="text-sm leading-relaxed text-plum whitespace-pre-wrap">
            {brief.overview || 'To be confirmed.'}
          </p>
        </section>

        {/* Original Client Request */}
        <section className="space-y-2 break-inside-avoid">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-iris font-semibold">
            Original Client Request (Verbatim)
          </h2>
          <blockquote className="rounded-xl border border-border bg-canvas/55 p-4 text-sm leading-relaxed text-plum whitespace-pre-wrap">
            {originalRequest?.rawText || ''}
          </blockquote>
        </section>

        {/* Deliverables */}
        <section className="space-y-2.5 break-inside-avoid">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-iris font-semibold">
            Deliverables
          </h2>
          {deliverables.length === 0 ? (
            <p className="text-sm text-muted">To be confirmed.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {deliverables.map((d, i) => (
                <li key={d.id || i} className="flex items-start gap-2">
                  <span className="font-mono text-xs text-iris mt-0.5">•</span>
                  <div>
                    <span>{d.text}</span>
                    {d.evidence && (
                      <span className="block font-mono text-[11px] text-muted">
                        Source quote: “{d.evidence}”
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Confirmed / Unclear / Missing */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="space-y-2.5 break-inside-avoid">
            <h2 className="font-mono text-[11px] uppercase tracking-wider text-confirmed-text font-semibold">
              Confirmed Requirements ({confirmed.length})
            </h2>
            {confirmed.length === 0 ? (
              <p className="text-xs text-muted">No confirmed requirements yet.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {confirmed.map((c, i) => {
                  const translation = normalizeEvidenceTranslation(c.evidenceTranslation);
                  return (
                    <li key={c.id || i} className="border-l-2 border-confirmed-text/50 pl-3 space-y-1">
                      <p className="font-semibold text-plum">{c.item}</p>
                      <p className="font-mono text-[11px] text-muted">“{c.evidence}”</p>
                      {translation && (
                        <p className="text-[11px] text-iris-deep bg-iris-soft/35 border border-dashed border-iris/30 rounded px-2 py-1">
                          <span className="font-mono uppercase text-[10px] font-medium block">
                            {AI_TRANSLATION_LABEL}
                          </span>
                          <span className="text-plum/85">{translation}</span>
                        </p>
                      )}
                      <p className="text-plum/85">{c.reason}</p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="space-y-2.5 break-inside-avoid">
            <h2 className="font-mono text-[11px] uppercase tracking-wider text-unclear-text font-semibold">
              Unclear Terms ({unclear.length})
            </h2>
            {unclear.length === 0 ? (
              <p className="text-xs text-muted">No vague terms flagged.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {unclear.map((u, i) => {
                  const translation = normalizeEvidenceTranslation(u.evidenceTranslation);
                  return (
                    <li key={u.id || i} className="border-l-2 border-unclear-text/50 pl-3 space-y-1">
                      <p className="font-semibold text-plum">“{u.term}”</p>
                      {u.evidence && (
                        <p className="font-mono text-[11px] text-muted">“{u.evidence}”</p>
                      )}
                      {translation && (
                        <p className="text-[11px] text-iris-deep bg-iris-soft/35 border border-dashed border-iris/30 rounded px-2 py-1">
                          <span className="font-mono uppercase text-[10px] font-medium block">
                            {AI_TRANSLATION_LABEL}
                          </span>
                          <span className="text-plum/85">{translation}</span>
                        </p>
                      )}
                      <p className="text-plum/85">{u.reason}</p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Missing Decisions */}
        <section className="space-y-2.5 break-inside-avoid">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-missing-text font-semibold">
            Missing Decisions ({missing.length})
          </h2>
          {missing.length === 0 ? (
            <p className="text-xs text-muted">No critical missing details recorded.</p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {missing.map((m, i) => (
                <li key={`${m.category}-${i}`} className="border-l-2 border-missing-text/50 pl-3">
                  <span className="font-semibold text-plum">{m.category}:</span>{' '}
                  <span className="text-plum/85">{m.reason}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Deliverables Checklist */}
        <section className="space-y-2.5 break-inside-avoid">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-iris font-semibold">
            Deliverables Checklist
          </h2>
          {checklist.length === 0 ? (
            <p className="text-xs text-muted">No checklist items.</p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {checklist.map((item, i) => (
                <li key={item.id || i} className="flex items-start justify-between gap-3 border-b border-border/60 pb-1.5">
                  <span className="text-plum">
                    <span className="font-mono mr-2">{item.completed ? '[x]' : '[ ]'}</span>
                    {item.task}
                  </span>
                  <span className="font-mono text-[10px] uppercase text-muted shrink-0">
                    {item.status === 'confirmed' ? 'Confirmed' : 'Needs clarification'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Prioritised Client Questions */}
        <section className="space-y-2.5 break-inside-avoid">
          <h2 className="font-mono text-[11px] uppercase tracking-wider text-iris font-semibold">
            Prioritised Client Questions
          </h2>
          {questions.length === 0 ? (
            <p className="text-xs text-muted">No open client questions.</p>
          ) : (
            <ol className="space-y-2 text-xs">
              {questions.map((q, i) => (
                <li key={q.id || i} className="flex items-start gap-2.5">
                  <span className="font-mono font-semibold text-iris-deep shrink-0">
                    {String(i + 1).padStart(2, '0')}.
                  </span>
                  <div>
                    <p className="text-plum">{q.question}</p>
                    <p className="font-mono text-[10px] uppercase text-muted">
                      P{q.priority} · {q.category || 'General'}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Unresolved Note */}
        <footer className="pt-5 border-t border-border text-xs text-muted space-y-1 break-inside-avoid">
          <p className="font-semibold text-plum">Unresolved / To Be Confirmed</p>
          <p>{brief.unresolvedNote || 'To be confirmed.'}</p>
        </footer>
      </article>
    </div>
  );
}
