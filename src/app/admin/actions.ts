"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type FormState = { error?: string; fieldErrors?: Record<string, string[]>; ok?: boolean } | undefined;

const loginSchema = z.object({
  email: z.email("Enter a valid email").max(254, "Enter a valid email").transform((v) => v.trim().toLowerCase()),
  password: z.string().min(1, "Enter your password").max(200, "Email or password is incorrect."),
});

// One generic message: never reveal whether an email exists or is staff.
const BAD_LOGIN = "Email or password is incorrect.";

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) {
    // Supabase applies its own per-IP rate limits to sign-in attempts.
    return { error: error?.status === 429 ? "Too many attempts. Please wait a few minutes." : BAD_LOGIN };
  }

  // Only ACTIVE STAFF may use the admin. Anyone else is signed straight back out.
  const { data: staff } = await supabase
    .from("staff")
    .select("id, is_active, must_change_password")
    .eq("auth_user_id", data.user.id)
    .maybeSingle();
  if (!staff?.is_active) {
    await supabase.auth.signOut();
    return { error: BAD_LOGIN };
  }

  await createSupabaseAdminClient()
    .from("staff")
    .update({ last_login_at: new Date().toISOString() })
    .eq("id", staff.id);

  redirect(staff.must_change_password ? "/admin/account/password" : "/admin");
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/admin/login");
}
