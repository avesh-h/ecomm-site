import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface AdminCategory {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  path: string;
  depth: number;
  description: string | null;
  imagePath: string | null;
  sortOrder: number;
  status: "active" | "inactive";
  seoTitle: string | null;
  seoDescription: string | null;
  inquiryWhatsapp: string | null;
  productCount: number;
  childCount: number;
}

/**
 * All categories as a flat list in TREE ORDER (parent, then its children…), read with the
 * signed-in staff member's session (RLS: staff may read). Includes product/child counts.
 */
export async function loadAdminCategories(): Promise<AdminCategory[]> {
  const supabase = await createSupabaseServerClient();
  const [{ data: rows, error }, { data: links, error: linkError }] = await Promise.all([
    supabase
      .from("categories")
      .select("id, parent_id, name, slug, path, depth, description, image_path, sort_order, status, seo_title, seo_description, inquiry_whatsapp"),
    supabase.from("product_categories").select("category_id"),
  ]);
  if (error) throw new Error(`Could not load categories: ${error.message}`);
  if (linkError) throw new Error(`Could not count category products: ${linkError.message}`);

  const productCounts = new Map<string, number>();
  for (const l of links ?? []) productCounts.set(l.category_id, (productCounts.get(l.category_id) ?? 0) + 1);

  const all: AdminCategory[] = (rows ?? []).map((r) => ({
    id: r.id, parentId: r.parent_id, name: r.name, slug: r.slug, path: r.path, depth: r.depth,
    description: r.description, imagePath: r.image_path, sortOrder: r.sort_order, status: r.status,
    seoTitle: r.seo_title, seoDescription: r.seo_description, inquiryWhatsapp: r.inquiry_whatsapp,
    productCount: productCounts.get(r.id) ?? 0, childCount: 0,
  }));
  const byParent = new Map<string | null, AdminCategory[]>();
  for (const c of all) byParent.set(c.parentId, [...(byParent.get(c.parentId) ?? []), c]);
  for (const c of all) c.childCount = byParent.get(c.id)?.length ?? 0;

  const ordered: AdminCategory[] = [];
  const walk = (parentId: string | null) => {
    const kids = (byParent.get(parentId) ?? []).toSorted((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    for (const k of kids) { ordered.push(k); walk(k.id); }
  };
  walk(null);
  return ordered;
}

/** IDs of a category and everything below it (used to stop moving a category into itself). */
export function subtreeIds(id: string, all: AdminCategory[]): Set<string> {
  const ids = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of all) if (c.parentId && ids.has(c.parentId) && !ids.has(c.id)) { ids.add(c.id); grew = true; }
  }
  return ids;
}
