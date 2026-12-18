import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

let supabaseClient: SupabaseClient | undefined;
let recoverySupabaseClient: SupabaseClient | undefined;

/**
 * Returns the configured Supabase client, creating it on first use.
 *
 * @returns The Supabase client.
 */
export function getSupabaseClient(): SupabaseClient {
  if (supabaseClient) {
    return supabaseClient;
  }

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      "Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.",
    );
  }

  supabaseClient = createClient(supabaseUrl, supabaseKey);
  return supabaseClient;
}

/**
 * Returns an in-memory Supabase client dedicated to password recovery.
 *
 * @returns The password-recovery Supabase client.
 */
export function getRecoverySupabaseClient(): SupabaseClient {
  if (recoverySupabaseClient) {
    return recoverySupabaseClient;
  }

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      "Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.",
    );
  }

  recoverySupabaseClient = createClient(supabaseUrl, supabaseKey, {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: "implicit",
      persistSession: false,
      storageKey: "webbrain-auth-recovery",
    },
  });
  return recoverySupabaseClient;
}
