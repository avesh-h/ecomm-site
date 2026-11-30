import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env.public";
import { serverEnv } from "@/lib/env.server";

/**
 * ⚠️ PRIVILEGED client — uses the SECRET key and BYPASSES Row Level Security.
 *
 * Rules:
 *  1. Only call this from server actions / route handlers AFTER checking the caller's
 *     staff role (see the authorization helpers added in Phase 2).
 *  2. Never return its raw results to the client without picking the fields you need.
 *  3. Prefer `createSupabaseServerClient()` (RLS-enforced) whenever possible.
 */
export function createSupabaseAdminClient() {
  return createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, serverEnv().SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
