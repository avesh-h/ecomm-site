"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { INQUIRY_STATUSES } from "@/lib/admin/inquiry-options";
import { requireStaff } from "@/lib/auth/staff";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { withToast } from "@/lib/toasts";
import type { FormState } from "../../actions";

/*
 * Inquiry actions (owner/admin/sales_agent). They run with the staff member's OWN session, so
 * RLS applies and the database records who did it (status history + note author).
 */

const id = z.uuid();

export async function setInquiryStatus(formData: FormData) {
  await requireStaff("inquiries.manage");
  const parsed = z.object({ id, status: z.enum(INQUIRY_STATUSES) })
    .safeParse({ id: formData.get("id"), status: formData.get("status") });
  if (!parsed.success) redirect(withToast("/admin/inquiries", "bad-request"));
  const page = `/admin/inquiries/${parsed.data.id}`;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("inquiries").update({ status: parsed.data.status })
    .eq("id", parsed.data.id).select("id").maybeSingle();
  if (error) redirect(withToast(page, "status-failed"));
  if (!data) redirect(withToast("/admin/inquiries", "not-found"));
  revalidatePath(page);
  revalidatePath("/admin/inquiries");
  redirect(withToast(page, "status-saved"));
}

const noteSchema = z.object({
  id,
  body: z.string().trim().min(1, "Write a note first").max(2000, "Keep notes under 2,000 characters"),
});

export async function addInquiryNote(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff("inquiries.manage");
  const parsed = noteSchema.safeParse({ id: formData.get("id"), body: formData.get("body") ?? "" });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]> };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("inquiry_notes").insert({ inquiry_id: parsed.data.id, body: parsed.data.body });
  if (error?.code === "23503") return { error: "This inquiry no longer exists." };
  if (error) return { error: "Couldn't save the note. Please try again." };

  revalidatePath(`/admin/inquiries/${parsed.data.id}`);
  return { ok: true };
}
