import { z } from "zod";

/**
 * PUBLIC environment variables — these are inlined into the browser bundle at build time.
 * Only values that are safe for anyone on the internet to see may live here.
 * The Supabase *publishable* key is safe by design: every table is protected by RLS.
 */
const schema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(1)
    .refine((v) => !v.startsWith("sb_secret_"), "A SECRET key was put in a public variable!"),
  /** "true" only on the production site (`npm run deploy` sets it, D33). Local, previews and Vercel stay noindex. */
  NEXT_PUBLIC_SITE_INDEXABLE: z.enum(["true", "false"]).default("false"),
});

// Each variable must be referenced literally so Next.js can inline it.
export const publicEnv = schema.parse({
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SITE_INDEXABLE: process.env.NEXT_PUBLIC_SITE_INDEXABLE,
});

export const isIndexable = publicEnv.NEXT_PUBLIC_SITE_INDEXABLE === "true";
