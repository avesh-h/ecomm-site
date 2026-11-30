import "server-only";
import { z } from "zod";

/**
 * SERVER-ONLY secrets. `import "server-only"` makes the build FAIL if any client component
 * imports this file, so these values can never be bundled for the browser.
 *
 * In production they are Cloudflare Worker secrets (`wrangler secret put NAME`).
 * Locally they live in `.dev.vars` / `.env.local` (both git-ignored).
 */
const schema = z.object({
  SUPABASE_SECRET_KEY: z
    .string()
    .min(1)
    .refine((v) => v.startsWith("sb_secret_"), "Expected a Supabase secret key (sb_secret_…)"),
});

let cached: z.infer<typeof schema> | undefined;

/** Read lazily so builds don't need secrets, and fail loudly at runtime if one is missing. */
export function serverEnv() {
  cached ??= schema.parse({ SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY });
  return cached;
}
