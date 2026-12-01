"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/staff";
import { IMAGE_BUCKET } from "@/lib/images/storage";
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
  removeImage: z.enum(["0", "1"]).default("0"),
});

// ── Images ───────────────────────────────────────────────────────────────────────────

const MAX_IMAGE_BYTES = 1.5 * 1024 * 1024;

/** True only for real WebP files (checks the file's bytes, not just its claimed type). */
async function isWebp(file: File) {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const ascii = (a: number, b: number) => String.fromCharCode(...head.slice(a, b));
  return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
}

async function readImages(formData: FormData): Promise<{ files?: [File, File]; error?: string }> {
  const small = formData.get("image600");
  const large = formData.get("image1200");
  if (!(small instanceof File) || !(large instanceof File) || small.size === 0 || large.size === 0) return {};
  for (const f of [small, large]) {
    if (f.size > MAX_IMAGE_BYTES || f.type !== "image/webp" || !(await isWebp(f))) {
      return { error: "The photo couldn't be processed. Please choose another image." };
    }
  }
  return { files: [small, large] };
}

async function uploadImages(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, files: [File, File]) {
  const base = `categories/${crypto.randomUUID()}`;
  const uploaded: string[] = [];
  for (const [w, file] of [[600, files[0]], [1200, files[1]]] as const) {
    const path = `${base}-${w}.webp`;
    const { error } = await supabase.storage.from(IMAGE_BUCKET).upload(path, file, {
      contentType: "image/webp",
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) {
      if (uploaded.length) await supabase.storage.from(IMAGE_BUCKET).remove(uploaded);
      throw new Error(error.message);
    }
    uploaded.push(path);
  }
  return base;
}

async function removeImages(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, base: string | null) {
  if (!base) return;
  await supabase.storage.from(IMAGE_BUCKET).remove([`${base}-600.webp`, `${base}-1200.webp`]);
}

// ── Save (create / edit) ─────────────────────────────────────────────────────────────

export async function saveCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff("catalog.manage");
  const parsed = schema.safeParse(Object.fromEntries(
    ["id", "name", "slug", "parentId", "status", "description", "seoTitle", "seoDescription", "removeImage"]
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

  const images = await readImages(formData);
  if (images.error) return { error: images.error };

  const supabase = await createSupabaseServerClient();
  let previousImage: string | null = null;
  if (v.id) {
    const { data: existing } = await supabase.from("categories").select("image_path").eq("id", v.id).maybeSingle();
    if (!existing) return { error: "This category no longer exists." };
    previousImage = existing.image_path;
  }

  let imagePath: string | null | undefined; // undefined = leave unchanged
  if (images.files) {
    try {
      imagePath = await uploadImages(supabase, images.files);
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
    ...(imagePath !== undefined && { image_path: imagePath }),
  };

  const result = v.id
    ? await supabase.from("categories").update(row).eq("id", v.id).select("id").maybeSingle()
    : await supabase.from("categories").insert({ ...row, sort_order: await nextSortOrder(supabase, v.parentId) }).select("id").maybeSingle();

  if (result.error || !result.data) {
    if (imagePath) await removeImages(supabase, imagePath); // don't leave orphaned files
    const e = result.error;
    if (e?.code === "23505") return { fieldErrors: { slug: ["Another category under the same parent already uses this web address"] } };
    if (e?.code === "P0001") return { fieldErrors: { parentId: [e.message] } }; // loop / too deep (DB trigger)
    return { error: "Couldn't save the category. Please try again." };
  }

  if (imagePath !== undefined && previousImage && previousImage !== imagePath) await removeImages(supabase, previousImage);

  revalidatePath("/admin/categories");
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
  await removeImages(supabase, cat.image_path);

  revalidatePath("/admin/categories");
  redirect("/admin/categories?deleted=1");
}
