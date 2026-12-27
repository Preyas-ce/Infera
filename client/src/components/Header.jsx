import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, FolderOpen, LogIn, LogOut, RotateCcw, User } from 'lucide-react';

export default function Header({
  onReset,
  hasAnalysis = false,
  user = null,
  onOpenAuth,
  onSignOut,
}) {
  const { pathname } = useLocation();
  const isLanding = pathname === '/';
  const isTry = pathname === '/try';

  const userLabel =
    user?.user_metadata?.display_name?.trim() ||
    user?.email?.split('@')[0] ||
    'Account';

  return (
    <header className="no-print sticky top-0 z-40 border-b border-border/90 bg-paper/90 backdrop-blur-sm">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <Link
          to="/"
          className="flex items-center gap-3 min-w-0 text-left rounded-md focus:outline-none focus:ring-2 focus:ring-iris focus:ring-offset-2"
        >
          <span className="inline-flex items-center gap-2 font-semibold tracking-tight text-xl text-plum leading-none">
            <span
              className="w-6 h-6 rounded-md bg-plum flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <span className="w-2.5 h-2.5 rounded-sm bg-citrus rotate-12" />
            </span>
            Infera
          </span>
          <span className="hidden md:inline text-sm text-muted border-l border-border pl-3 leading-none truncate">
            Clarify before you commit
          </span>
        </Link>

        <nav aria-label="Primary navigation" className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {isLanding && (
            <a
              href="#how-it-works"
              className="hidden sm:inline-flex px-3 py-1.5 text-sm text-muted hover:text-plum transition-colors rounded-md focus:outline-none focus:ring-2 focus:ring-iris"
            >
              How it works
            </a>
          )}

          {user && (
            <Link
              to="/projects"
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-iris ${
                pathname.startsWith('/projects')
                  ? 'bg-iris-soft text-iris-deep'
                  : 'text-plum hover:bg-canvas'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5 text-iris" aria-hidden="true" />
              <span className="hidden sm:inline">My Projects</span>
            </Link>
          )}

          {isTry && hasAnalysis && onReset ? (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-plum bg-canvas border border-border rounded-lg hover:border-iris/50 hover:bg-iris-soft/60 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
            >
              <RotateCcw className="w-3.5 h-3.5 text-iris" aria-hidden="true" />
              <span className="hidden sm:inline">New Request</span>
            </button>
          ) : !isTry ? (
            <Link
              to="/try"
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-lg bg-iris text-paper text-xs sm:text-sm font-medium hover:bg-iris-deep transition-colors focus:outline-none focus:ring-2 focus:ring-iris focus:ring-offset-2"
            >
              <span>Review a request</span>
              <ArrowRight className="w-3.5 h-3.5 hidden sm:inline" aria-hidden="true" />
            </Link>
          ) : null}

          {user ? (
            <div className="flex items-center gap-1.5 pl-1.5 border-l border-border">
              <span
                title={user.email || 'Signed in'}
                className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-iris-soft/70 text-xs font-medium text-plum max-w-[140px] truncate"
              >
                <User className="w-3.5 h-3.5 text-iris shrink-0" aria-hidden="true" />
                <span className="truncate">{userLabel}</span>
              </span>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                title="Sign out"
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-border bg-paper text-xs font-medium text-muted hover:text-plum hover:border-iris/50 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          ) : (
            onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-paper text-xs sm:text-sm font-medium text-plum hover:border-iris/50 hover:bg-iris-soft/50 transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
              >
                <LogIn className="w-3.5 h-3.5 text-iris" aria-hidden="true" />
                <span>Sign in</span>
              </button>
            )
          )}
        </nav>
      </div>
    </header>
  );
}
