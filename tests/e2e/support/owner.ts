import { createServerClient } from "@supabase/ssr";
import type { BrowserContext } from "@playwright/test";
import { admin } from "./db";

/*
 * Owner-only pages (Admin → Staff) need the OWNER, and there is exactly one owner (the real
 * account). Tests borrow a short-lived session for it without knowing its password: a one-time
 * sign-in link is generated with the secret key (no email is sent) and exchanged for a session.
 * Nothing about the owner account changes; `end()` signs out only this one session.
 */
export async function ownerSession(context: BrowserContext, baseURL: string) {
  const sb = admin();
  const { data: owner } = await sb.from("staff").select("email").eq("role", "owner").single();
  if (!owner) throw new Error("No owner account");
  const { data: link, error } = await sb.auth.admin.generateLink({ type: "magiclink", email: owner.email });
  if (error) throw error;

  const jar = new Map<string, string>();
  const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (all) => all.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const { error: otpError } = await client.auth.verifyOtp({ type: "magiclink", token_hash: link.properties.hashed_token });
  if (otpError) throw otpError;

  const url = new URL(baseURL);
  await context.addCookies([...jar].map(([name, value]) => ({
    name, value, domain: url.hostname, path: "/", httpOnly: false, secure: false, sameSite: "Lax" as const,
  })));
  return { end: () => client.auth.signOut({ scope: "local" }) };
}
