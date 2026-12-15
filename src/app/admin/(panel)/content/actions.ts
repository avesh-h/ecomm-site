"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { revalidateStorefront } from "@/lib/admin/revalidate";
import { requireStaff } from "@/lib/auth/staff";
import { MENUS, MENU_MAX, footerSchema, menuItemSchema, type Menu } from "@/lib/site-content/schema";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cleanLine, cleanMultiline } from "@/lib/text";
import { withToast } from "@/lib/toasts";
import type { FormState } from "../../actions";

/*
 * Admin → Content → Header menu / Footer (D39). Catalog roles only (requireStaff + RLS on
 * menu_items / site_content). Every change refreshes the website's saved pages.
 */

const id = z.uuid();
const menu = z.enum(MENUS);
/** The page each menu is edited on. */
const pageOf = (m: Menu) => (m === "header" ? "/admin/content/header" : "/admin/content/footer");

function refresh(m: Menu) {
  revalidatePath(pageOf(m));
  revalidateStorefront();
}

/** Add or edit one link (useActionState form). On success → back to its menu page with a toast. */
export async function saveMenuItem(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff("catalog.manage");
  const str = (k: string) => String(formData.get(k) ?? "");
  const ids = z.object({ id: id.optional(), menu }).safeParse({ id: str("id") || undefined, menu: str("menu") });
  if (!ids.success) return { error: "Something about that request wasn’t right. Please reload the page." };

  const parsed = menuItemSchema.safeParse({
    kind: str("kind"),
    categoryId: str("categoryId"),
    editId: str("editId"),
    label: cleanLine(str("label")),
    href: str("href").trim(),
  });
  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors as Record<string, string[]>;
    return { fieldErrors, error: fieldErrors.kind ? "Choose what the link goes to." : undefined };
  }
  const v = parsed.data;
  const row = {
    kind: v.kind,
    category_id: v.kind === "category" ? v.categoryId : null,
    edit_id: v.kind === "edit" ? v.editId : null,
    label: v.label || null,
    href: v.kind === "link" ? v.href : null,
  };

  const supabase = await createSupabaseServerClient();
  const m = ids.data.menu;
  if (ids.data.id) {
    const { data, error } = await supabase.from("menu_items").update(row).eq("id", ids.data.id).select("id").maybeSingle();
    if (error) return { error: "Couldn’t save the link. Please try again." };
    if (!data) return { error: "That link no longer exists. It may have been deleted in another tab." };
  } else {
    // New links go to the end of the list.
    const { data: last, error: lastError } = await supabase.from("menu_items").select("sort_order")
      .eq("menu", m).order("sort_order", { ascending: false }).limit(1).maybeSingle();
    if (lastError) return { error: "Couldn’t save the link. Please try again." };
    const { error } = await supabase.from("menu_items").insert({ ...row, menu: m, sort_order: (last?.sort_order ?? -1) + 1 });
    if (error?.message.includes("menu_full")) {
      return { error: `This menu already has the most links allowed (${MENU_MAX[m]}). Delete or hide one first.` };
    }
    if (error) return { error: "Couldn’t save the link. Please try again." };
  }
  refresh(m);
  redirect(withToast(pageOf(m), "link-saved"));
}

/** Move a link one place up or down within its menu. */
export async function moveMenuItem(formData: FormData) {
  await requireStaff("catalog.manage");
  const parsed = z.object({ id, menu, direction: z.enum(["up", "down"]) })
    .safeParse({ id: formData.get("id"), menu: formData.get("menu"), direction: formData.get("direction") });
  if (!parsed.success) redirect(withToast("/admin/content", "bad-request"));
  const { id: itemId, menu: m, direction } = parsed.data;
  const supabase = await createSupabaseServerClient();

  const { data: list, error } = await supabase.from("menu_items").select("id, sort_order")
    .eq("menu", m).order("sort_order").order("created_at");
  if (error) redirect(withToast(pageOf(m), "link-move-failed"));
  const items = list ?? [];
  const i = items.findIndex((x) => x.id === itemId);
  if (i < 0) redirect(withToast(pageOf(m), "not-found"));
  const j = direction === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= items.length) return; // already at the top / bottom
  [items[i], items[j]] = [items[j], items[i]];

  // Renumber 0..n; only write rows whose position changed.
  const results = await Promise.all(
    items.map((x, index) => (x.sort_order === index ? null : supabase.from("menu_items").update({ sort_order: index }).eq("id", x.id))),
  );
  refresh(m);
  if (results.some((r) => r?.error)) redirect(withToast(pageOf(m), "link-move-failed"));
}

export async function toggleMenuItem(formData: FormData) {
  await requireStaff("catalog.manage");
  const parsed = z.object({ id, menu, visible: z.enum(["true", "false"]) })
    .safeParse({ id: formData.get("id"), menu: formData.get("menu"), visible: formData.get("visible") });
  if (!parsed.success) redirect(withToast("/admin/content", "bad-request"));
  const { id: itemId, menu: m, visible } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("menu_items").update({ is_visible: visible === "true" })
    .eq("id", itemId).select("id").maybeSingle();
  if (error) redirect(withToast(pageOf(m), "status-failed"));
  if (!data) redirect(withToast(pageOf(m), "not-found"));
  refresh(m);
  redirect(withToast(pageOf(m), visible === "true" ? "link-shown" : "link-hidden"));
}

export async function deleteMenuItem(formData: FormData) {
  await requireStaff("catalog.manage");
  const parsed = z.object({ id, menu }).safeParse({ id: formData.get("id"), menu: formData.get("menu") });
  if (!parsed.success) redirect(withToast("/admin/content", "bad-request"));
  const { id: itemId, menu: m } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("menu_items").delete().eq("id", itemId).select("id").maybeSingle();
  if (error) redirect(withToast(pageOf(m), "delete-failed"));
  if (!data) redirect(withToast(pageOf(m), "not-found"));
  refresh(m);
  redirect(withToast(pageOf(m), "link-deleted"));
}

/** The footer's words (useActionState form). */
export async function saveFooter(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff("catalog.manage");
  const str = (k: string) => String(formData.get(k) ?? "");
  const parsed = footerSchema.safeParse({
    heading: cleanLine(str("heading")),
    text: cleanMultiline(str("text")),
    column1: cleanLine(str("column1")),
    column2: cleanLine(str("column2")),
    note: cleanLine(str("note")),
    small: cleanLine(str("small")),
  });
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>, error: "Please fix the highlighted fields." };
  }
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("site_content")
    .upsert({ key: "footer", content: parsed.data }, { onConflict: "key" }).select("key").maybeSingle();
  if (error || !data) return { error: "Couldn’t save the footer. Please try again." };
  revalidatePath("/admin/content/footer");
  revalidateStorefront();
  return { ok: true };
}
