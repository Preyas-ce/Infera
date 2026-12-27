import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CheckCircle2, Loader2, LogIn, UserPlus, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { PANEL_COLLAPSE_VARIANTS, SPRINGS } from '../utils/motion.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AuthModal({ isOpen, initialMode = 'signin', onClose }) {
  const { signIn, signUp, isConfigured } = useAuth();
  const prefersReduced = useReducedMotion();

  const [mode, setMode] = useState(initialMode); // 'signin' | 'signup'
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [confirmationMessage, setConfirmationMessage] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError(null);
      setConfirmationMessage(null);
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const validate = () => {
    const trimmedEmail = email.trim();
    if (!EMAIL_RE.test(trimmedEmail)) {
      return 'Please enter a valid email address.';
    }
    if (password.length < 8) {
      return 'Password must be at least 8 characters long.';
    }
    if (mode === 'signup' && displayName.trim().length > 120) {
      return 'Display name must be 120 characters or fewer.';
    }
    return null;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    setConfirmationMessage(null);

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const result = await signIn({ email, password });
        if (result.error) {
          setError(result.error);
          return;
        }
        onClose?.();
      } else {
        const result = await signUp({ email, password, displayName });
        if (result.error) {
          setError(result.error);
          return;
        }
        if (result.needsEmailConfirmation) {
          setConfirmationMessage(
            'Account created. Check your inbox to confirm your email address, then sign in.'
          );
          setPassword('');
        } else {
          onClose?.();
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isSignUp = mode === 'signup';

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
        >
          {/* Backdrop */}
          <motion.button
            type="button"
            aria-label="Close sign in dialog"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-plum/40 backdrop-blur-[2px] cursor-default"
          />

          {/* Modal panel */}
          <motion.div
            variants={prefersReduced ? undefined : PANEL_COLLAPSE_VARIANTS}
            initial={prefersReduced ? { opacity: 0 } : 'hidden'}
            animate={prefersReduced ? { opacity: 1 } : 'visible'}
            exit={prefersReduced ? { opacity: 0 } : 'exit'}
            className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-paper shadow-elevated overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-border bg-canvas/60 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-plum flex items-center justify-center shrink-0">
                  <span className="w-2.5 h-2.5 rounded-sm bg-citrus rotate-12" />
                </span>
                <h2 id="auth-modal-title" className="text-base font-semibold text-plum">
                  {isSignUp ? 'Create your Infera account' : 'Sign in to Infera'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="p-1.5 rounded-lg text-muted hover:text-plum hover:bg-canvas transition-colors focus:outline-none focus:ring-2 focus:ring-iris"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Mode switcher */}
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-canvas border border-border"
              >
                {[
                  { id: 'signin', label: 'Sign in' },
                  { id: 'signup', label: 'Create account' },
                ].map((tab) => {
                  const active = mode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setMode(tab.id);
                        setError(null);
                        setConfirmationMessage(null);
                      }}
                      className={`relative py-2 text-xs font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-iris ${
                        active ? 'text-paper' : 'text-muted hover:text-plum'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="auth-mode-pill"
                          transition={SPRINGS.snappy}
                          className="absolute inset-0 rounded-lg bg-iris"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {!isConfigured && (
                <div
                  role="alert"
                  className="rounded-xl border border-unclear-text/25 bg-unclear-bg/70 px-4 py-3 text-xs text-unclear-text leading-relaxed"
                >
                  Supabase authentication is not configured in this environment. You can still use
                  Infera anonymously without signing in.
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-missing-text/25 bg-missing-bg px-4 py-3 text-xs text-missing-text leading-relaxed"
                >
                  {error}
                </div>
              )}

              {confirmationMessage && (
                <div
                  role="status"
                  className="rounded-xl border border-confirmed-text/25 bg-confirmed-bg px-4 py-3 text-xs text-confirmed-text leading-relaxed flex items-start gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{confirmationMessage}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {isSignUp && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="auth-display-name"
                      className="block text-xs font-medium text-plum"
                    >
                      Display name <span className="text-muted font-normal">(optional)</span>
                    </label>
                    <input
                      id="auth-display-name"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      autoComplete="name"
                      maxLength={120}
                      placeholder="Alex Rivera"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-canvas/40 text-sm text-plum placeholder:text-muted/75 focus:outline-none focus:border-iris focus:ring-2 focus:ring-iris/15"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className="block text-xs font-medium text-plum">
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-canvas/40 text-sm text-plum placeholder:text-muted/75 focus:outline-none focus:border-iris focus:ring-2 focus:ring-iris/15"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="auth-password" className="block text-xs font-medium text-plum">
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={isSignUp ? 'new-password' : 'current-password'}
                    placeholder="At least 8 characters"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-canvas/40 text-sm text-plum placeholder:text-muted/75 focus:outline-none focus:border-iris focus:ring-2 focus:ring-iris/15"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || !isConfigured}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-iris text-paper text-sm font-medium hover:bg-iris-deep transition-colors shadow-card disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-iris focus:ring-offset-2"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      {isSignUp ? 'Creating account...' : 'Signing in...'}
                    </>
                  ) : isSignUp ? (
                    <>
                      <UserPlus className="w-4 h-4" aria-hidden="true" />
                      Create account
                    </>
                  ) : (
                    <>
                      <LogIn className="w-4 h-4" aria-hidden="true" />
                      Sign in
                    </>
                  )}
                </button>
              </form>

              <p className="text-[11px] text-center text-muted leading-relaxed">
                You do not need an account to analyse a request or export a brief. Signing in
                prepares your account for saved project workspaces in the next release.
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
