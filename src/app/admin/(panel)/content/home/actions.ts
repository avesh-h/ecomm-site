"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { revalidateStorefront } from "@/lib/admin/revalidate";
import { fixFieldsMessage } from "@/lib/admin/form-errors";
import { requireStaff } from "@/lib/auth/staff";
import {
  ADDABLE_TYPES, CONTENT_SCHEMA, MAX_PICKED, MAX_SECTIONS, parseContent, type PhotoSlot, type SectionType,
} from "@/lib/home/schema";
import { readImagePair, removeImagePairs, uploadImagePair } from "@/lib/images/upload";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { withToast } from "@/lib/toasts";
import type { FormState } from "../../../actions";

/*
 * Admin → Content → Home page actions (D35). Every action checks the role (requireStaff), validates with
 * Zod, and writes with the staff member's OWN session, so database RLS checks the role again.
 * Every change is recorded in the audit log by a database trigger.
 */

const LIST = "/admin/content/home";
const id = z.uuid();
type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};

/** The form's fields → the content object for this section type (photos are added separately). */
function rawContent(type: SectionType, fd: FormData): Record<string, unknown> {
  switch (type) {
    case "hero":
      return {
        eyebrow: str(fd, "eyebrow"), line1: str(fd, "line1"), line2: str(fd, "line2"), text: str(fd, "text"),
        primary: { label: str(fd, "primaryLabel"), href: str(fd, "primaryHref") },
        secondary: { label: str(fd, "secondaryLabel"), href: str(fd, "secondaryHref") },
      };
    case "categories":
      return { heading: str(fd, "heading"), mode: str(fd, "mode") || "all" };
    case "products":
      return {
        heading: str(fd, "heading"), text: str(fd, "text"), source: str(fd, "source") || "picked",
        categoryId: str(fd, "categoryId") || null, limit: Number.parseInt(str(fd, "limit") || "8", 10),
      };
    case "spotlight":
      return {
        eyebrow: str(fd, "eyebrow"), heading: str(fd, "heading"), text: str(fd, "text"),
        button: { label: str(fd, "buttonLabel"), href: str(fd, "buttonHref") },
      };
    case "quote":
      return { quote: str(fd, "quote"), caption: str(fd, "caption") };
  }
}

/** Zod's nested error paths ("primary.href") → the form's field names ("primaryHref"). */
const FIELD_NAME: Record<string, string> = {
  "primary.label": "primaryLabel", "primary.href": "primaryHref",
  "secondary.label": "secondaryLabel", "secondary.href": "secondaryHref",
  "button.label": "buttonLabel", "button.href": "buttonHref",
};

function fieldErrorsOf(error: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const path = issue.path.join(".");
    const name = FIELD_NAME[path] ?? String(issue.path[0] ?? "form");
    (out[name] ??= []).push(issue.message);
  }
  return out;
}

/** Fields that show their own error message in the form. */
const SHOWN_FIELDS = [
  "eyebrow", "line1", "line2", "text", "primaryLabel", "primaryHref", "secondaryLabel", "secondaryHref",
  "heading", "mode", "source", "categoryId", "limit", "buttonLabel", "buttonHref", "quote", "caption",
];

const idList = z.array(id).max(MAX_PICKED, `Pick up to ${MAX_PICKED}`);

export async function saveHomeSection(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireStaff("catalog.manage");
  const supabase = await createSupabaseServerClient();

  // 1. Which section (existing) or which type (new).
  const sectionId = str(fd, "id");
  let type: SectionType;
  let oldPhotos: PhotoSlot[] = [null, null];
  if (sectionId) {
    if (!id.safeParse(sectionId).success) return { error: "Something about that request wasn’t right. Please reload the page." };
    const { data: existing, error } = await supabase.from("home_sections").select("type, content").eq("id", sectionId).maybeSingle();
    if (error) return { error: "Couldn't load the section. Please try again." };
    if (!existing) return { error: "This section no longer exists. It may have been deleted in another tab." };
    type = existing.type as SectionType;
    const parsed = parseContent(type, existing.content);
    if (parsed && (parsed.type === "hero" || parsed.type === "spotlight")) oldPhotos = parsed.content.photos;
  } else {
    const t = ADDABLE_TYPES.find((x) => x === str(fd, "type"));
    if (!t) return { error: "Choose what kind of section to add." };
    type = t;
    const { count, error } = await supabase.from("home_sections").select("id", { count: "exact", head: true });
    if (error) return { error: "Couldn't save the section. Please try again." };
    if ((count ?? 0) >= MAX_SECTIONS) return { error: `The home page can have up to ${MAX_SECTIONS} sections. Delete one first.` };
  }

  // 2. Words + settings (checked before any photo is uploaded).
  const raw = rawContent(type, fd);
  const hasPhotos = type === "hero" || type === "spotlight";
  const check = CONTENT_SCHEMA[type].safeParse({ ...raw, ...(hasPhotos && { photos: [null, null] }) });
  if (!check.success) {
    const fieldErrors = fieldErrorsOf(check.error);
    return { fieldErrors, error: fixFieldsMessage(fieldErrors, SHOWN_FIELDS) };
  }

  // Hand-picked products / categories (in the order shown in the form).
  const products = idList.safeParse([...new Set(fd.getAll("productIds").filter((v) => typeof v === "string"))]);
  const categories = idList.safeParse([...new Set(fd.getAll("categoryIds").filter((v) => typeof v === "string"))]);
  if (!products.success) return { fieldErrors: { productIds: [products.error.issues[0].message] } };
  if (!categories.success) return { fieldErrors: { categoryIds: [categories.error.issues[0].message] } };
  if (type === "products" && check.data && "source" in check.data) {
    const c = check.data;
    if (c.source === "picked" && products.data.length === 0) return { fieldErrors: { productIds: ["Add at least one product"] } };
    if (c.source === "category" && !c.categoryId) return { fieldErrors: { categoryId: ["Choose a category"] } };
  }
  if (type === "categories" && check.data && "mode" in check.data && check.data.mode === "picked" && categories.data.length === 0) {
    return { fieldErrors: { categoryIds: ["Add at least one category"] } };
  }

  // 3. Photos: keep / none / a product's photo / a new upload.
  const uploaded: string[] = [];
  const photos: PhotoSlot[] = [null, null];
  if (hasPhotos) {
    for (const i of [0, 1] as const) {
      const kind = str(fd, `photo${i}Kind`);
      if (kind === "keep") photos[i] = oldPhotos[i] ?? null;
      else if (kind === "product") {
        const pid = id.safeParse(str(fd, `photo${i}ProductId`));
        if (!pid.success) return { fieldErrors: { [`photo${i}`]: ["Choose a product for this photo"] } };
        photos[i] = { kind: "product", productId: pid.data };
      } else if (kind === "upload") {
        const img = await readImagePair(fd, `photo${i}`);
        if (img.error || !img.files) {
          await removeImagePairs(supabase, uploaded);
          return { fieldErrors: { [`photo${i}`]: [img.error ?? "Choose a photo to upload"] } };
        }
        try {
          const path = await uploadImagePair(supabase, "home", img.files);
          uploaded.push(path);
          photos[i] = { kind: "upload", path, tone: img.tone ?? null };
        } catch {
          await removeImagePairs(supabase, uploaded);
          return { error: "Uploading the photo failed. Please try again." };
        }
      }
    }
  }

  const final = CONTENT_SCHEMA[type].safeParse({ ...raw, ...(hasPhotos && { photos }) });
  if (!final.success) {
    await removeImagePairs(supabase, uploaded);
    return { error: "Some details aren’t in the right format. Please check the fields and try again." };
  }

  // 4. Save the section, then its picked items (one all-or-nothing database call).
  let savedId = sectionId;
  if (sectionId) {
    const { data, error } = await supabase.from("home_sections").update({ content: final.data }).eq("id", sectionId).select("id").maybeSingle();
    if (error || !data) {
      await removeImagePairs(supabase, uploaded);
      return { error: error ? "Couldn't save the section. Please try again." : "This section no longer exists." };
    }
  } else {
    const { data: last } = await supabase.from("home_sections").select("sort_order").order("sort_order", { ascending: false }).limit(1);
    const { data, error } = await supabase.from("home_sections")
      .insert({ type, content: final.data, sort_order: (last?.[0]?.sort_order ?? 0) + 1 }).select("id").single();
    if (error || !data) {
      await removeImagePairs(supabase, uploaded);
      return { error: "Couldn't save the section. Please try again." };
    }
    savedId = data.id;
  }

  const usesItems = type === "products" || type === "categories";
  if (usesItems) {
    const { error } = await supabase.rpc("set_home_section_items", {
      p_section: savedId,
      p_products: type === "products" ? products.data : [],
      p_categories: type === "categories" ? categories.data : [],
    });
    if (error) {
      revalidatePath(LIST);
      revalidateStorefront();
      // 23503: a picked product/category was deleted meanwhile.
      return { error: error.code === "23503"
        ? "The section was saved, but one of the picked items no longer exists. Please check the list and save again."
        : "The section was saved, but the picked items weren’t. Please save again." };
    }
  }

  // 5. Clean up photos that were replaced or removed.
  const stillUsed = new Set(photos.flatMap((p) => (p?.kind === "upload" ? [p.path] : [])));
  await removeImagePairs(supabase, oldPhotos.flatMap((p) => (p?.kind === "upload" && !stillUsed.has(p.path) ? [p.path] : [])));

  revalidatePath(LIST);
  revalidateStorefront();
  redirect(withToast(LIST, "saved"));
}

/** Save the new order (from drag & drop or the ↑/↓ buttons). The hero always stays first. */
export async function reorderHomeSections(ids: string[]): Promise<{ ok: true } | { error: string }> {
  await requireStaff("catalog.manage");
  const parsed = z.array(id).min(1).max(MAX_SECTIONS).safeParse(ids);
  if (!parsed.success || new Set(parsed.data).size !== parsed.data.length) return { error: "Couldn't save the new order. Please reload the page." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("reorder_home_sections", { p_ids: parsed.data });
  if (error) return { error: "Couldn't save the new order. Please try again." };
  revalidatePath(LIST);
  revalidateStorefront();
  return { ok: true };
}

/** Show or hide. The form sends the TARGET state, so a double-click can't flip it back. */
export async function setHomeSectionVisible(fd: FormData) {
  await requireStaff("catalog.manage");
  const parsed = z.object({ id, visible: z.enum(["1", "0"]) }).safeParse({ id: fd.get("id"), visible: fd.get("visible") });
  if (!parsed.success) redirect(withToast(LIST, "bad-request"));
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("home_sections").update({ is_visible: parsed.data.visible === "1" })
    .eq("id", parsed.data.id).select("id").maybeSingle();
  if (error) redirect(withToast(LIST, "status-failed"));
  if (!data) redirect(withToast(LIST, "not-found"));
  revalidatePath(LIST);
  revalidateStorefront();
  redirect(withToast(LIST, parsed.data.visible === "1" ? "section-shown" : "section-hidden"));
}

export async function deleteHomeSection(fd: FormData) {
  await requireStaff("catalog.manage");
  const parsed = id.safeParse(fd.get("id"));
  if (!parsed.success) redirect(withToast(LIST, "bad-request"));
  const supabase = await createSupabaseServerClient();
  const photos = await sectionPhotos(supabase, parsed.data);
  const { data, error } = await supabase.from("home_sections").delete().eq("id", parsed.data).select("id").maybeSingle();
  if (error) redirect(withToast(LIST, "delete-failed")); // includes "the hero can't be deleted" (database rule)
  if (!data) redirect(withToast(LIST, "not-found"));
  await removeImagePairs(supabase, photos);
  revalidatePath(LIST);
  revalidateStorefront();
  redirect(withToast(LIST, "section-deleted"));
}

async function sectionPhotos(supabase: Supabase, sectionId: string): Promise<string[]> {
  const { data } = await supabase.from("home_sections").select("type, content").eq("id", sectionId).maybeSingle();
  const s = data ? parseContent(data.type, data.content) : null;
  return s && (s.type === "hero" || s.type === "spotlight")
    ? s.content.photos.flatMap((p) => (p?.kind === "upload" ? [p.path] : []))
    : [];
}
