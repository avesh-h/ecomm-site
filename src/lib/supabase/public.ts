import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env.public";

/**
 * Anonymous server client for the PUBLIC storefront: publishable key, no cookies, no session.
 * It can only read the `storefront_*` views (everything else is denied by grants + RLS), and
 * because it never touches cookies, pages using it stay static / ISR-cacheable.
 */
export function createSupabasePublicClient() {
  return createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
