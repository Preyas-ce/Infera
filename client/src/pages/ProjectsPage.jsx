import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  FolderOpen,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { projectsApi } from '../utils/projectsApi.js';

const PAGE_SIZE = 12;

const STATUS_BADGE = {
  draft: 'bg-citrus/70 text-plum',
  in_review: 'bg-unclear-bg text-unclear-text',
  confirmed: 'bg-confirmed-bg text-confirmed-text',
  archived: 'bg-canvas text-muted border border-border',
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

export default function ProjectsPage({ onOpenAuth }) {
  const { user, accessToken, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [projects, setProjects] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const loadProjects = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const data = await projectsApi.listProjects({
        accessToken,
        limit: PAGE_SIZE,
        offset,
      });
      setProjects(Array.isArray(data?.projects) ? data.projects : []);
      setTotal(data?.pagination?.total ?? 0);
    } catch (err) {
      setError(err?.message || 'Unable to load your saved projects.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, offset]);

  useEffect(() => {
    if (user && accessToken) {
      loadProjects();
    }
  }, [user, accessToken, loadProjects]);

  const handleConfirmDelete = async () => {
    if (!confirmDelete || !accessToken || deletingId) return;
    setDeletingId(confirmDelete.id);
    setError(null);
    try {
      await projectsApi.deleteProject({
        accessToken,
        projectId: confirmDelete.id,
      });
      setConfirmDelete(null);
      await loadProjects();
    } catch (err) {
      setError(err?.message || 'Unable to delete project.');
    } finally {
      setDeletingId(null);
    }
  };

  if (authLoading) {
    return (
      <div className="py-20 flex items-center justify-center gap-2 text-sm text-muted">
        <Loader2 className="w-4 h-4 animate-spin text-iris" aria-hidden="true" />
        Checking your session...
      </div>
    );
  }

  if (!user) {
    return (
      <section className="max-w-lg mx-auto py-16 text-center space-y-5">
        <span className="w-12 h-12 rounded-2xl bg-iris-soft text-iris inline-flex items-center justify-center mx-auto">
          <FolderOpen className="w-6 h-6" aria-hidden="true" />
        </span>
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold text-plum">Sign in to view your projects</h1>
          <p className="text-sm text-muted leading-relaxed">
            Your saved project briefs, original requests, and version history are stored privately
            in your account.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => (onOpenAuth ? onOpenAuth() : navigate('/login'))}
            className="px-5 py-2.5 rounded-xl bg-iris text-paper text-sm font-medium hover:bg-iris-deep transition-colors shadow-card focus:outline-none focus:ring-2 focus:ring-iris focus:ring-offset-2"
          >
            Sign in
          </button>
          <Link
            to="/try"
            className="px-4 py-2.5 rounded-xl border border-border bg-paper text-sm font-medium text-plum hover:border-iris/50 transition-colors"
          >
            Try anonymously
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="py-8 sm:py-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1">
          <p className="font-mono text-xs uppercase tracking-wider text-iris font-medium">
            Saved Workspaces
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-plum">
            My Projects
          </h1>
          <p className="text-sm text-muted">
            Reopen saved briefs, track version history, and export hand-off reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={loadProjects}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-paper text-xs sm:text-sm font-medium text-plum hover:border-iris/50 transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-iris"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
          <Link
            to="/try"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-iris text-paper text-xs sm:text-sm font-medium hover:bg-iris-deep transition-colors shadow-card focus:outline-none focus:ring-2 focus:ring-iris focus:ring-offset-2"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            New Analysis
          </Link>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-missing-text/25 bg-missing-bg px-4 py-3 text-xs sm:text-sm text-missing-text"
        >
          {error}
        </div>
      )}

      {confirmDelete && (
        <div
          role="alert"
          className="rounded-2xl border border-missing-text/30 bg-missing-bg/75 p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-xs sm:text-sm text-plum">
            Permanently delete <strong>{confirmDelete.title}</strong> and all its versions? This
            cannot be undone.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={Boolean(deletingId)}
              onClick={() => setConfirmDelete(null)}
              className="px-3 py-1.5 rounded-lg border border-border bg-paper text-xs font-medium text-plum hover:border-iris/50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={Boolean(deletingId)}
              onClick={handleConfirmDelete}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-missing-text text-paper text-xs font-medium hover:brightness-95 disabled:opacity-60"
            >
              {deletingId && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              Delete Project
            </button>
          </div>
        </div>
      )}

      {loading && projects.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" aria-label="Loading projects">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-44 rounded-2xl border border-border bg-paper p-5 space-y-3 animate-pulse"
            >
              <div className="h-4 w-24 rounded bg-canvas" />
              <div className="h-5 w-3/4 rounded bg-canvas" />
              <div className="h-3 w-1/2 rounded bg-canvas" />
            </div>
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-iris/30 bg-paper/80 p-10 text-center space-y-4">
          <span className="w-12 h-12 rounded-2xl bg-iris-soft text-iris inline-flex items-center justify-center mx-auto">
            <FolderOpen className="w-6 h-6" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-plum">No saved projects yet</h2>
            <p className="text-sm text-muted max-w-md mx-auto">
              Analyse a client request and click <strong>Save Project</strong> to keep it here with
              full version history.
            </p>
          </div>
          <Link
            to="/try"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-iris text-paper text-sm font-medium hover:bg-iris-deep transition-colors shadow-card"
          >
            Start your first analysis
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((project) => (
              <article
                key={project.id}
                className="bg-paper border border-border rounded-2xl p-5 shadow-card hover:shadow-elevated hover:border-iris/40 transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-[10px] uppercase tracking-wider font-medium px-2 py-0.5 rounded-full ${
                        STATUS_BADGE[project.status] || STATUS_BADGE.draft
                      }`}
                    >
                      {String(project.status || 'draft').replace('_', ' ')}
                    </span>
                    <span className="font-mono text-[11px] font-medium text-iris-deep bg-iris-soft px-2 py-0.5 rounded-md">
                      v{project.currentVersion}
                    </span>
                  </div>

                  <h2 className="text-base font-semibold text-plum leading-snug line-clamp-2">
                    {project.title}
                  </h2>

                  <div className="space-y-1 text-xs text-muted">
                    <p>Updated {formatDate(project.updatedAt)}</p>
                    <p className="font-mono text-[10px] uppercase">
                      {project.sourceLanguage || 'en'} → {project.outputLanguage || 'en'}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                  <Link
                    to={`/projects/${project.id}`}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-iris hover:text-iris-deep focus:outline-none focus:ring-2 focus:ring-iris rounded"
                  >
                    Open project
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(project)}
                    aria-label={`Delete project "${project.title}"`}
                    className="p-1.5 rounded-lg text-muted hover:text-missing-text hover:bg-missing-bg/60 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>

          {total > PAGE_SIZE && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted">
              <span>
                Showing {offset + 1}–{Math.min(offset + projects.length, total)} of {total}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={offset === 0 || loading}
                  onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
                  className="px-3 py-1.5 rounded-lg border border-border bg-paper text-plum disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={offset + PAGE_SIZE >= total || loading}
                  onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
                  className="px-3 py-1.5 rounded-lg border border-border bg-paper text-plum disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
