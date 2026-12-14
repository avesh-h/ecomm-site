"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { revalidateStorefront } from "@/lib/admin/revalidate";
import { withToast } from "@/lib/toasts";
import { requireStaff } from "@/lib/auth/staff";
import { optionalPhone } from "@/lib/phone";
import { readImagePair, removeImagePairs, uploadImagePair } from "@/lib/images/upload";
import { SLUG_RE, slugify } from "@/lib/slug";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fixFieldsMessage } from "@/lib/admin/form-errors";
import type { FormState } from "../../actions";

/*
 * Category admin actions. Every action:
 *   1. checks the caller may manage the catalogue (requireStaff),
 *   2. validates input with Zod,
 *   3. writes with the caller's OWN session, so database RLS enforces the role again.
 * Every write is recorded in audit_log by a database trigger.
 */

const id = z.uuid();
const optionalText = (max: number) =>
  z.string().trim().max(max, `Keep it under ${max} characters`).transform((v) => v || null);

const schema = z.object({
  id: id.optional(),
  name: z.string().trim().min(1, "Enter a name").max(120, "Keep the name under 120 characters"),
  slug: z.string().trim().max(120, "Keep the web address under 120 characters"),
  parentId: z.union([id, z.literal("")]).transform((v) => v || null),
  status: z.enum(["active", "inactive"], "Choose whether it’s visible"),
  description: optionalText(1000),
  seoTitle: optionalText(70),
  seoDescription: optionalText(170),
  inquiryWhatsapp: optionalPhone,
  removeImage: z.enum(["0", "1"]).default("0"),
});

// ── Save (create / edit) ─────────────────────────────────────────────────────────────

export async function saveCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff("catalog.manage");
  const parsed = schema.safeParse(Object.fromEntries(
    ["id", "name", "slug", "parentId", "status", "description", "seoTitle", "seoDescription", "inquiryWhatsapp", "removeImage"]
      .map((k) => [k, formData.get(k) ?? undefined])
      .filter(([, v]) => v !== undefined),
  ));
  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors as Record<string, string[]>;
    return { fieldErrors, error: fixFieldsMessage(fieldErrors, ["name", "slug", "parentId", "description", "seoTitle", "seoDescription", "inquiryWhatsapp"]) };
  }
  const v = parsed.data;

  const slug = v.slug ? v.slug.toLowerCase() : slugify(v.name);
  if (!SLUG_RE.test(slug)) {
    return { fieldErrors: { slug: ["Use lowercase letters, numbers and single dashes (e.g. suit-materials)"] } };
  }
  // "/c/<path>/page/2" is a category's second page (D38), so "page" can't be a category's own address.
  if (slug === "page") {
    return { fieldErrors: { slug: ["“page” is reserved for page numbers. Try another web address, e.g. pages-notebooks"] } };
  }
  if (v.id && v.parentId === v.id) return { fieldErrors: { parentId: ["A category can't be inside itself"] } };

  const images = await readImagePair(formData, "image");
  if (images.error) return { error: images.error };

  const supabase = await createSupabaseServerClient();
  let previousImage: string | null = null;
  if (v.id) {
    const { data: existing } = await supabase.from("categories").select("image_path").eq("id", v.id).maybeSingle();
    if (!existing) return { error: "This category no longer exists." };
    previousImage = existing.image_path;
  }

  let imagePath: string | null | undefined; // undefined = leave unchanged
  let imageTone: string | null = null;
  if (images.files) {
    try {
      imagePath = await uploadImagePair(supabase, "categories", images.files);
      imageTone = images.tone ?? null;
    } catch {
      return { error: "Uploading the photo failed. Please try again." };
    }
  } else if (v.removeImage === "1") {
    imagePath = null;
  }

  const row = {
    name: v.name,
    slug,
    parent_id: v.parentId,
    status: v.status,
    description: v.description,
    seo_title: v.seoTitle,
    seo_description: v.seoDescription,
    inquiry_whatsapp: v.inquiryWhatsapp,
    ...(imagePath !== undefined && { image_path: imagePath, image_tone: imageTone }),
  };

  const result = v.id
    ? await supabase.from("categories").update(row).eq("id", v.id).select("id").maybeSingle()
    : await supabase.from("categories").insert({ ...row, sort_order: await nextSortOrder(supabase, v.parentId) }).select("id").maybeSingle();

  if (result.error || !result.data) {
    if (imagePath) await removeImagePairs(supabase, [imagePath]); // don't leave orphaned files
    const e = result.error;
    if (e?.code === "23505") return { fieldErrors: { slug: ["Another category under the same parent already uses this web address"] } };
    if (e?.code === "P0001") return { fieldErrors: { parentId: [e.message] } }; // loop / too deep (DB trigger)
    if (e?.code === "23503") return { fieldErrors: { parentId: ["That parent category no longer exists. Please choose another."] } };
    if (e?.code === "23514") return { error: "Some details aren’t in the right format. Please check the fields and try again." };
    return { error: "Couldn't save the category. Please try again." };
  }

  if (imagePath !== undefined && previousImage && previousImage !== imagePath) await removeImagePairs(supabase, [previousImage]);

  revalidatePath("/admin/categories");
  revalidateStorefront();
  redirect(withToast("/admin/categories", "saved"));
}

async function nextSortOrder(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, parentId: string | null) {
  const q = supabase.from("categories").select("sort_order").order("sort_order", { ascending: false }).limit(1);
  const { data } = await (parentId ? q.eq("parent_id", parentId) : q.is("parent_id", null));
  return (data?.[0]?.sort_order ?? -1) + 1;
}

// ── Quick actions from the tree ──────────────────────────────────────────────────────
// Plain forms (no client state), so problems are reported with a toast via redirect.

const LIST = "/admin/categories";

/** Show or hide. The form sends the TARGET status, so a double-click can't flip it back. */
export async function toggleCategoryStatus(formData: FormData) {
  await requireStaff("catalog.manage");
  const parsed = z.object({ id, status: z.enum(["active", "inactive"]) })
    .safeParse({ id: formData.get("id"), status: formData.get("status") });
  if (!parsed.success) redirect(withToast(LIST, "bad-request"));
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("categories").update({ status: parsed.data.status })
    .eq("id", parsed.data.id).select("id").maybeSingle();
  if (error) redirect(withToast(LIST, "status-failed"));
  if (!data) redirect(withToast(LIST, "not-found"));
  revalidatePath(LIST);
  revalidateStorefront();
}

/** Move a category one place up or down among its siblings. */
export async function moveCategory(formData: FormData) {
  await requireStaff("catalog.manage");
  const parsed = z.object({ id, direction: z.enum(["up", "down"]) })
    .safeParse({ id: formData.get("id"), direction: formData.get("direction") });
  if (!parsed.success) redirect(withToast(LIST, "bad-request"));
  const { id: catId, direction } = parsed.data;
  const supabase = await createSupabaseServerClient();

  const { data: me, error: meError } = await supabase.from("categories").select("parent_id").eq("id", catId).maybeSingle();
  if (meError) redirect(withToast(LIST, "move-failed"));
  if (!me) redirect(withToast(LIST, "not-found"));
  const q = supabase.from("categories").select("id, sort_order, name");
  const { data: siblings, error: sibError } = await (me.parent_id ? q.eq("parent_id", me.parent_id) : q.is("parent_id", null));
  if (sibError) redirect(withToast(LIST, "move-failed"));
  const list = (siblings ?? []).toSorted((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));

  const i = list.findIndex((s) => s.id === catId);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return; // already at the top / bottom
  [list[i], list[j]] = [list[j], list[i]];

  // Renumber 0..n so the order is always clean; only write rows whose position changed.
  const results = await Promise.all(
    list.map((s, index) => (s.sort_order === index ? null : supabase.from("categories").update({ sort_order: index }).eq("id", s.id))),
  );
  revalidatePath(LIST);
  revalidateStorefront();
  if (results.some((r) => r?.error)) redirect(withToast(LIST, "move-failed"));
}

export async function deleteCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff("catalog.manage");
  const parsedId = id.safeParse(formData.get("id"));
  if (!parsedId.success) return { error: "Something about that request wasn’t right. Please reload the page." };
  const catId = parsedId.data;
  const supabase = await createSupabaseServerClient();

  const [{ count: children, error: e1 }, { count: products, error: e2 }, { data: cat, error: e3 }] = await Promise.all([
    supabase.from("categories").select("id", { count: "exact", head: true }).eq("parent_id", catId),
    supabase.from("product_categories").select("id", { count: "exact", head: true }).eq("category_id", catId),
    supabase.from("categories").select("image_path").eq("id", catId).maybeSingle(),
  ]);
  if (e1 || e2 || e3) return { error: "Couldn't check this category. Please try again." };
  if (!cat) return { error: "This category no longer exists." };
  if (children) return { error: `It still has ${children} sub-categor${children === 1 ? "y" : "ies"}. Move or delete those first.` };
  if (products) return { error: `It still has ${products} product${products === 1 ? "" : "s"}. Move them to another category first.` };

  const { error } = await supabase.from("categories").delete().eq("id", catId);
  if (error?.code === "23503") return { error: "Something was just added to this category. Reload the page to see it, then move it first." };
  if (error) return { error: "Couldn't delete the category. Please try again." };
  await removeImagePairs(supabase, [cat.image_path]);

  revalidatePath("/admin/categories");
  revalidateStorefront();
  redirect(withToast(LIST, "category-deleted"));
}
