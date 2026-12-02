"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { revalidateStorefront } from "@/lib/admin/revalidate";
import { requireStaff } from "@/lib/auth/staff";
import { optionalPhone } from "@/lib/phone";
import { readImagePair, removeImagePairs, uploadImagePair } from "@/lib/images/upload";
import { SLUG_RE, slugify } from "@/lib/slug";
import { createSupabaseServerClient } from "@/lib/supabase/server";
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
  name: z.string().trim().min(1, "Enter a name").max(120),
  slug: z.string().trim().max(120),
  parentId: z.union([id, z.literal("")]).transform((v) => v || null),
  status: z.enum(["active", "inactive"]),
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
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const v = parsed.data;

  const slug = v.slug ? v.slug.toLowerCase() : slugify(v.name);
  if (!SLUG_RE.test(slug)) {
    return { fieldErrors: { slug: ["Use lowercase letters, numbers and single dashes (e.g. suit-materials)"] } };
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
    return { error: "Couldn't save the category. Please try again." };
  }

  if (imagePath !== undefined && previousImage && previousImage !== imagePath) await removeImagePairs(supabase, [previousImage]);

  revalidatePath("/admin/categories");
  revalidateStorefront();
  redirect(`/admin/categories?saved=${result.data.id}`);
}

async function nextSortOrder(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, parentId: string | null) {
  const q = supabase.from("categories").select("sort_order").order("sort_order", { ascending: false }).limit(1);
  const { data } = await (parentId ? q.eq("parent_id", parentId) : q.is("parent_id", null));
  return (data?.[0]?.sort_order ?? -1) + 1;
}

// ── Quick actions from the tree ──────────────────────────────────────────────────────

export async function toggleCategoryStatus(formData: FormData) {
  await requireStaff("catalog.manage");
  const catId = id.parse(formData.get("id"));
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("categories").select("status").eq("id", catId).maybeSingle();
  if (data) {
    await supabase.from("categories").update({ status: data.status === "active" ? "inactive" : "active" }).eq("id", catId);
  }
  revalidatePath("/admin/categories");
  revalidateStorefront();
}

/** Move a category one place up or down among its siblings. */
export async function moveCategory(formData: FormData) {
  await requireStaff("catalog.manage");
  const catId = id.parse(formData.get("id"));
  const direction = z.enum(["up", "down"]).parse(formData.get("direction"));
  const supabase = await createSupabaseServerClient();

  const { data: me } = await supabase.from("categories").select("parent_id").eq("id", catId).maybeSingle();
  if (!me) return;
  const q = supabase.from("categories").select("id, sort_order, name");
  const { data: siblings } = await (me.parent_id ? q.eq("parent_id", me.parent_id) : q.is("parent_id", null));
  const list = (siblings ?? []).toSorted((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));

  const i = list.findIndex((s) => s.id === catId);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];

  // Renumber 0..n so the order is always clean; only write rows whose position changed.
  await Promise.all(
    list.map((s, index) => (s.sort_order === index ? null : supabase.from("categories").update({ sort_order: index }).eq("id", s.id))),
  );
  revalidatePath("/admin/categories");
  revalidateStorefront();
}

export async function deleteCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff("catalog.manage");
  const catId = id.parse(formData.get("id"));
  const supabase = await createSupabaseServerClient();

  const [{ count: children }, { count: products }, { data: cat }] = await Promise.all([
    supabase.from("categories").select("id", { count: "exact", head: true }).eq("parent_id", catId),
    supabase.from("product_categories").select("id", { count: "exact", head: true }).eq("category_id", catId),
    supabase.from("categories").select("image_path").eq("id", catId).maybeSingle(),
  ]);
  if (!cat) return { error: "This category no longer exists." };
  if (children) return { error: `It still has ${children} sub-categor${children === 1 ? "y" : "ies"}. Move or delete those first.` };
  if (products) return { error: `It still has ${products} product${products === 1 ? "" : "s"}. Move them to another category first.` };

  const { error } = await supabase.from("categories").delete().eq("id", catId);
  if (error) return { error: "Couldn't delete the category. Please try again." };
  await removeImagePairs(supabase, [cat.image_path]);

  revalidatePath("/admin/categories");
  revalidateStorefront();
  redirect("/admin/categories?deleted=1");
}
