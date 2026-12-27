import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getSupabaseClient } from '../utils/supabaseClient.js';

const AuthContext = createContext(null);

function formatAuthError(error) {
  const message = error?.message || 'Authentication failed. Please try again.';
  if (/invalid login credentials/i.test(message)) {
    return 'Incorrect email or password. Please check your details and try again.';
  }
  if (/email not confirmed/i.test(message)) {
    return 'Please confirm your email address using the link we sent before signing in.';
  }
  if (/user already registered/i.test(message)) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  return message;
}

export function AuthProvider({ children, client = null }) {
  const supabase = useMemo(() => client ?? getSupabaseClient(), [client]);
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [isConfigured] = useState(Boolean(supabase));

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return undefined;
    }

    let active = true;
    let authStateChanged = false;

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      authStateChanged = true;
      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);
      setLoading(false);
    });

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active || authStateChanged) return;
        const currentSession = data?.session ?? null;
        setSession(currentSession);
        setUser(currentSession?.user ?? null);
      })
      .catch(() => {
        if (!active || authStateChanged) return;
        setSession(null);
        setUser(null);
      })
      .finally(() => {
        if (active && !authStateChanged) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      listener?.subscription?.unsubscribe();
    };
  }, [supabase]);

  const signUp = useCallback(
    async ({ email, password, displayName = '' }) => {
      if (!supabase) {
        return { error: 'Authentication is not configured in this environment.' };
      }
      const trimmedEmail = email.trim();
      const trimmedName = displayName.trim();

      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: trimmedName ? { data: { display_name: trimmedName } } : undefined,
      });

      if (error) {
        return { error: formatAuthError(error) };
      }
      return {
        data,
        needsEmailConfirmation: !data?.session,
        error: null,
      };
    },
    [supabase]
  );

  const signIn = useCallback(
    async ({ email, password }) => {
      if (!supabase) {
        return { error: 'Authentication is not configured in this environment.' };
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        return { error: formatAuthError(error) };
      }
      return { data, error: null };
    },
    [supabase]
  );

  const signOut = useCallback(async () => {
    if (!supabase) return { error: null };
    const { error } = await supabase.auth.signOut();
    if (error) {
      return { error: formatAuthError(error) };
    }
    return { error: null };
  }, [supabase]);

  const value = useMemo(
    () => ({
      isConfigured,
      loading,
      session,
      user,
      accessToken: session?.access_token ?? null,
      signIn,
      signUp,
      signOut,
    }),
    [isConfigured, loading, session, user, signIn, signUp, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an <AuthProvider>.');
  }
  return ctx;
}
