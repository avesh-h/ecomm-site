"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { loadStaffMember } from "@/lib/admin/staff";
import { ASSIGNABLE_ROLES, temporaryPassword } from "@/lib/admin/staff-options";
import { requireStaff } from "@/lib/auth/staff";
import { optionalPhone } from "@/lib/phone";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * Admin → Staff (OWNER ONLY: capability "staff.manage").
 *  - Login accounts (Supabase Auth) need the secret key → createSupabaseAdminClient(), only
 *    after requireStaff("staff.manage").
 *  - Staff-row changes run with the owner's own session where possible, so RLS applies and
 *    the activity log records who made them.
 *  - The owner's own row can't be changed here (no lock-outs, still exactly one owner).
 */

export type StaffFormState =
  | { error?: string; fieldErrors?: Record<string, string[]>; ok?: boolean; password?: string; message?: string }
  | undefined;

const BANNED_FOREVER = "876000h"; // ~100 years: blocks sign-in and session refresh

const details = {
  fullName: z.string().trim().min(1, "Enter their name").max(120, "Keep the name under 120 characters"),
  phone: optionalPhone,
  role: z.enum(ASSIGNABLE_ROLES, "Choose a role"),
};

const passwordField = z
  .string()
  .transform((v) => v.trim())
  .refine((v) => v === "" || (v.length >= 8 && v.length <= 128), "Use at least 8 characters (or leave empty to generate one)");

const addSchema = z.object({
  ...details,
  email: z.email("Enter a valid email").max(254).transform((v) => v.trim().toLowerCase()),
  password: passwordField,
});

export async function addStaff(_prev: StaffFormState, formData: FormData): Promise<StaffFormState> {
  await requireStaff("staff.manage");
  const parsed = addSchema.safeParse({
    fullName: formData.get("fullName") ?? "", email: String(formData.get("email") ?? "").trim(),
    phone: formData.get("phone") ?? "", role: formData.get("role") ?? "", password: formData.get("password") ?? "",
  });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]> };
  const { fullName, email, phone, role } = parsed.data;
  const password = parsed.data.password || temporaryPassword();

  const sb = createSupabaseAdminClient();
  const { data: existing } = await sb.from("staff").select("id").eq("email", email).maybeSingle();
  if (existing) return { fieldErrors: { email: ["Someone on your team already uses this email"] } };

  // email_confirm: true → no confirmation email is sent; they can sign in straight away.
  const { data: created, error: authError } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
  if (authError || !created.user) {
    if (authError?.code === "email_exists") return { fieldErrors: { email: ["This email already has a login account"] } };
    if (authError?.code === "weak_password") return { fieldErrors: { password: ["That password is too easy to guess"] } };
    return { error: "Couldn't create the login. Please try again." };
  }

  const { error } = await sb.from("staff").insert({
    auth_user_id: created.user.id, full_name: fullName, email, phone_e164: phone, role, must_change_password: true,
  });
  if (error) {
    await sb.auth.admin.deleteUser(created.user.id); // don't leave a half-made account behind
    return { error: "Couldn't add this person. Please try again." };
  }

  revalidatePath("/admin/staff");
  return { ok: true, password, message: `${fullName} can now sign in.` };
}

/** Loads the target and refuses the owner (and unknown ids). */
async function editableTarget(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return null;
  const member = await loadStaffMember(id.data);
  return member && member.role !== "owner" ? member : null;
}

const updateSchema = z.object(details);

export async function updateStaff(_prev: StaffFormState, formData: FormData): Promise<StaffFormState> {
  await requireStaff("staff.manage");
  const member = await editableTarget(formData);
  if (!member) return { error: "This person can't be changed here." };
  const parsed = updateSchema.safeParse({
    fullName: formData.get("fullName") ?? "", phone: formData.get("phone") ?? "", role: formData.get("role") ?? "",
  });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]> };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("staff")
    .update({ full_name: parsed.data.fullName, phone_e164: parsed.data.phone, role: parsed.data.role })
    .eq("id", member.id);
  if (error) return { error: "Couldn't save. Please try again." };

  revalidatePath("/admin/staff");
  revalidatePath(`/admin/staff/${member.id}`);
  return { ok: true, message: "Saved." };
}

/** Turn access off (signed out everywhere, can't sign in) or back on. */
export async function setStaffActive(formData: FormData) {
  await requireStaff("staff.manage");
  const member = await editableTarget(formData);
  if (!member) return;
  const active = formData.get("active") === "true";

  const sb = createSupabaseAdminClient();
  const { error } = await sb.auth.admin.updateUserById(member.authUserId, { ban_duration: active ? "none" : BANNED_FOREVER });
  if (error) return;
  const supabase = await createSupabaseServerClient();
  await supabase.from("staff").update({ is_active: active }).eq("id", member.id);

  revalidatePath("/admin/staff");
  redirect(`/admin/staff/${member.id}?access=${active ? "on" : "off"}`);
}

/** New temporary password, shown once to the owner; they must choose their own on next sign-in. */
export async function resetStaffPassword(_prev: StaffFormState, formData: FormData): Promise<StaffFormState> {
  await requireStaff("staff.manage");
  const member = await editableTarget(formData);
  if (!member) return { error: "This person can't be changed here." };

  const password = temporaryPassword();
  const sb = createSupabaseAdminClient();
  const { error } = await sb.auth.admin.updateUserById(member.authUserId, { password });
  if (error) return { error: "Couldn't reset the password. Please try again." };
  const supabase = await createSupabaseServerClient();
  await supabase.from("staff").update({ must_change_password: true }).eq("id", member.id);

  revalidatePath(`/admin/staff/${member.id}`);
  return { ok: true, password };
}
