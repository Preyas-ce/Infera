import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, Loader2, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const { user, signIn, signUp, isConfigured } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/projects';

  const [mode, setMode] = useState('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [confirmationMessage, setConfirmationMessage] = useState(null);

  useEffect(() => {
    if (user) {
      navigate(redirectTo, { replace: true });
    }
  }, [user, navigate, redirectTo]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    setConfirmationMessage(null);

    if (!EMAIL_RE.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const res = await signIn({ email, password });
        if (res.error) setError(res.error);
      } else {
        const res = await signUp({ email, password, displayName });
        if (res.error) {
          setError(res.error);
        } else if (res.needsEmailConfirmation) {
          setConfirmationMessage(
            'Account created. Check your inbox to confirm your email address, then sign in.'
          );
          setPassword('');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isSignUp = mode === 'signup';

  return (
    <section className="max-w-md mx-auto py-12 sm:py-20 space-y-6">
      <div className="text-center space-y-2">
        <p className="font-mono text-xs uppercase tracking-wider text-iris font-medium">
          Infera Account
        </p>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-plum">
          {isSignUp ? 'Create your account' : 'Sign in to Infera'}
        </h1>
        <p className="text-sm text-muted">
          Save project briefs, revisit client requests, and track version history.
        </p>
      </div>

      <div className="bg-paper border border-border rounded-2xl shadow-elevated p-6 space-y-5">
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-canvas border border-border"
        >
          {[
            { id: 'signin', label: 'Sign in' },
            { id: 'signup', label: 'Create account' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={mode === tab.id}
              onClick={() => {
                setMode(tab.id);
                setError(null);
                setConfirmationMessage(null);
              }}
              className={`py-2 rounded-lg text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-iris ${
                mode === tab.id ? 'bg-iris text-paper' : 'text-muted hover:text-plum'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {!isConfigured && (
          <div
            role="alert"
            className="rounded-xl border border-unclear-text/25 bg-unclear-bg/70 px-4 py-3 text-xs text-unclear-text"
          >
            Authentication is not configured in this environment. You can still use Infera
            anonymously at <Link to="/try" className="underline font-medium">/try</Link>.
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

        {confirmationMessage && (
          <div
            role="status"
            className="rounded-xl border border-confirmed-text/25 bg-confirmed-bg px-4 py-3 text-xs text-confirmed-text flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{confirmationMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {isSignUp && (
            <div className="space-y-1.5">
              <label htmlFor="login-name" className="block text-xs font-medium text-plum">
                Display name <span className="text-muted font-normal">(optional)</span>
              </label>
              <input
                id="login-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={120}
                placeholder="Alex Rivera"
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-canvas/40 text-sm text-plum focus:outline-none focus:border-iris focus:ring-2 focus:ring-iris/15"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-xs font-medium text-plum">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-canvas/40 text-sm text-plum focus:outline-none focus:border-iris focus:ring-2 focus:ring-iris/15"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-password" className="block text-xs font-medium text-plum">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              placeholder="At least 8 characters"
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-canvas/40 text-sm text-plum focus:outline-none focus:border-iris focus:ring-2 focus:ring-iris/15"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !isConfigured}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-iris text-paper text-sm font-medium hover:bg-iris-deep transition-colors shadow-card disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-iris focus:ring-offset-2"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : isSignUp ? (
              <UserPlus className="w-4 h-4" aria-hidden="true" />
            ) : (
              <LogIn className="w-4 h-4" aria-hidden="true" />
            )}
            {submitting
              ? isSignUp
                ? 'Creating account...'
                : 'Signing in...'
              : isSignUp
              ? 'Create account'
              : 'Sign in'}
          </button>
        </form>

        <p className="text-center text-xs text-muted">
          Just exploring?{' '}
          <Link to="/try" className="text-iris font-medium hover:underline">
            Try Infera without an account
          </Link>
        </p>
      </div>
    </section>
  );
}
