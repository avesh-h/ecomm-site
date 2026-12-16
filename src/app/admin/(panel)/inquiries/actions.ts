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
 * Inquiry & order actions (owner/admin/sales_agent). They run with the staff member's OWN session, so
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
  // 23514 = the database refused a status that doesn't belong to this type (order vs inquiry).
  if (error?.code === "23514") redirect(withToast(page, "status-wrong-type"));
  if (error) redirect(withToast(page, "status-failed"));
  if (!data) redirect(withToast("/admin/inquiries", "not-found"));
  revalidatePath(page);
  revalidatePath("/admin/inquiries");
  redirect(withToast(page, "status-saved"));
}

/**
 * "Switch to order" (D34): the visitor asked a question, then decided to buy. One way only —
 * the database refuses order → inquiry. Notes and history stay; the switch is in the history.
 */
export async function switchToOrder(formData: FormData) {
  await requireStaff("inquiries.manage");
  const parsed = id.safeParse(formData.get("id"));
  if (!parsed.success) redirect(withToast("/admin/inquiries", "bad-request"));
  const page = `/admin/inquiries/${parsed.data}`;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("inquiries").update({ intent: "order", status: "confirmed" })
    .eq("id", parsed.data).eq("intent", "inquiry").select("id").maybeSingle();
  if (error) redirect(withToast(page, "status-failed"));
  if (!data) {
    // Either it was deleted, or someone already switched it (e.g. in another tab).
    const { data: still } = await supabase.from("inquiries").select("id").eq("id", parsed.data).maybeSingle();
    redirect(still ? withToast(page, "already-order") : withToast("/admin/inquiries", "not-found"));
  }
  revalidatePath(page);
  revalidatePath("/admin/inquiries");
  revalidatePath("/admin");
  redirect(withToast(page, "switched-to-order"));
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

/**
 * Where to go after a delete: the inquiries list with the same filters, back on page 1 (the
 * page you were on may now be empty). Anything else falls back to the plain list.
 */
function backTo(raw: FormDataEntryValue | null) {
  const ok = z.string().max(500).regex(/^\/admin\/inquiries(\?\S*)?$/).safeParse(raw);
  if (!ok.success) return "/admin/inquiries";
  const qs = new URLSearchParams(ok.data.split("?")[1] ?? "");
  qs.delete("page");
  qs.delete("toast");
  const s = qs.toString();
  return s ? `/admin/inquiries?${s}` : "/admin/inquiries";
}

/**
 * Delete one or many orders/inquiries (D40, Owner + Admin only — the database checks again).
 * Notes and status history go with them; a contact with no inquiries left is removed too.
 */
export async function deleteInquiries(formData: FormData) {
  await requireStaff("inquiries.delete");
  const back = backTo(formData.get("back"));
  const parsed = z.array(id).min(1).max(100).safeParse(formData.getAll("ids"));
  if (!parsed.success) redirect(withToast(back, "bad-request"));
  const ids = [...new Set(parsed.data)];

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("inquiries").delete().in("id", ids).select("id");
  if (error) redirect(withToast(back, "delete-failed"));
  if (!data?.length) redirect(withToast(back, "nothing-deleted"));

  revalidatePath("/admin/inquiries", "layout");
  revalidatePath("/admin");
  redirect(withToast(back, ids.length === 1 ? "inquiry-deleted" : "inquiries-deleted"));
}
