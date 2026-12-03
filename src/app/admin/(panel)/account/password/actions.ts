"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/staff";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { withToast } from "@/lib/toasts";
import type { FormState } from "../../../actions";

const schema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters").max(128, "Keep it under 128 characters"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don’t match" });

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const staff = await requireStaff("dashboard.view", { allowPasswordChange: true });
  const parsed = schema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return { error: error.code === "same_password" ? "Choose a password you haven’t used here before." : "Couldn’t update the password. Please try again." };
  }

  if (staff.mustChangePassword) {
    const { error: flagError } = await createSupabaseAdminClient().from("staff").update({ must_change_password: false }).eq("id", staff.id);
    // The new password IS set; only the "must change" flag didn't clear. Retrying with the same
    // password would say "already used", so explain instead of sending them round in a loop.
    if (flagError) return { error: "Your password was changed, but we couldn’t finish setting up. Please sign out and sign in with your new password." };
  }
  redirect(withToast("/admin", "password-updated"));
}
