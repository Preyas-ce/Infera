import { createClient } from '@supabase/supabase-js';

let cachedSupabaseClient = null;

/**
 * Safely creates a browser Supabase client using ONLY public Vite environment variables
 * (`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`).
 * Never accepts or exposes a service_role / secret key.
 */
export function createSupabaseClient({ url, publishableKey } = {}) {
  const resolvedUrl = (url ?? import.meta.env?.VITE_SUPABASE_URL ?? '').trim();
  const resolvedKey = (
    publishableKey ?? import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''
  ).trim();

  if (!resolvedUrl || !resolvedKey) {
    return null;
  }

  return createClient(resolvedUrl, resolvedKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

export function getSupabaseClient() {
  if (!cachedSupabaseClient) {
    cachedSupabaseClient = createSupabaseClient();
  }
  return cachedSupabaseClient;
}
