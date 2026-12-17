"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { revalidateStorefront } from "@/lib/admin/revalidate";
import { marginPercent } from "@/lib/admin/pricing";
import { can } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/staff";
import { withToast } from "@/lib/toasts";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * 🔒 Category margin (D42): save the margin and re-price the products that follow it, all at once.
 * The database does the work in one transaction (apply_category_margin) with the user's own session,
 * so RLS checks the role again; it refuses if anything changed since the preview the user saw.
 */

const schema = z.object({
  id: z.uuid(),
  margin: marginPercent, // "" → null = use the parent category's margin
  fingerprint: z.string().regex(/^[0-9a-f]{32}$/),
});

export async function applyCategoryMargin(formData: FormData) {
  const staff = await requireStaff("sourcing.view");
  const parsed = schema.safeParse({
    id: formData.get("id"), margin: formData.get("margin") ?? "", fingerprint: formData.get("fingerprint"),
  });
  if (!parsed.success || !can(staff.role, "catalog.manage")) redirect(withToast("/admin/categories", "bad-request"));
  const { id, margin, fingerprint } = parsed.data;
  const page = `/admin/categories/${id}`;
  const preview = `${page}?margin=${margin ?? ""}`;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("apply_category_margin", { p_category: id, p_margin: margin, p_fingerprint: fingerprint });
  if (error) {
    if (error.message === "stale_preview") redirect(withToast(preview, "margin-stale"));
    if (error.message === "category_not_found") redirect(withToast("/admin/categories", "not-found"));
    redirect(withToast(preview, "margin-failed"));
  }

  revalidatePath("/admin/categories", "layout");
  revalidatePath("/admin/products", "layout");
  if (Number(data) > 0) revalidateStorefront();
  redirect(withToast(page, Number(data) > 0 ? "margin-applied" : "margin-saved"));
}
