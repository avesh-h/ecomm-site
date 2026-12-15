import "server-only";
import { storageImageBase } from "@/lib/images/storage";
import { parseContent, sectionTitle, type SectionContent, type SectionType } from "@/lib/home/schema";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * Admin → Content → Home page loaders (D35). Read with the staff member's own session (RLS: staff may read).
 */

export interface AdminHomeSection {
  id: string;
  type: SectionType;
  isVisible: boolean;
  sortOrder: number;
  /** Parsed content; null if the stored content is unreadable (shown as "needs fixing"). */
  section: SectionContent | null;
  title: string;
  itemCount: number;
}

export async function loadHomeSections(): Promise<AdminHomeSection[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("home_sections")
    .select("id, type, is_visible, sort_order, content, home_section_items(count)")
    .order("sort_order").order("created_at");
  if (error) throw new Error(`Could not load home sections: ${error.message}`);
  return (data ?? []).map((r) => {
    const section = parseContent(r.type, r.content);
    const count = (r.home_section_items as unknown as { count: number }[] | null)?.[0]?.count ?? 0;
    return {
      id: r.id, type: r.type as SectionType, isVisible: r.is_visible, sortOrder: r.sort_order,
      section, title: section ? sectionTitle(section) : "(content needs fixing)", itemCount: count,
    };
  });
}

export interface AdminHomeSectionDetail extends AdminHomeSection {
  productIds: string[];
  categoryIds: string[];
}

export async function loadHomeSection(id: string): Promise<AdminHomeSectionDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createSupabaseServerClient();
  const { data: r, error } = await supabase.from("home_sections")
    .select("id, type, is_visible, sort_order, content, home_section_items(product_id, category_id, sort_order)")
    .eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not load the section: ${error.message}`);
  if (!r) return null;
  const items = ((r.home_section_items ?? []) as { product_id: string | null; category_id: string | null; sort_order: number }[])
    .toSorted((a, b) => a.sort_order - b.sort_order);
  const section = parseContent(r.type, r.content);
  return {
    id: r.id, type: r.type as SectionType, isVisible: r.is_visible, sortOrder: r.sort_order,
    section, title: section ? sectionTitle(section) : "", itemCount: items.length,
    productIds: items.map((i) => i.product_id).filter((x): x is string => !!x),
    categoryIds: items.map((i) => i.category_id).filter((x): x is string => !!x),
  };
}

/** Every product for the pickers (name, status, small photo). */
export interface PickerProduct { id: string; name: string; status: string; thumb: string | null; featured: boolean }

export async function loadPickerProducts(): Promise<PickerProduct[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("products")
    .select("id, name, status, is_featured, product_images(storage_path, sort_order)")
    .order("name")
    .order("sort_order", { referencedTable: "product_images", ascending: true })
    .limit(1, { referencedTable: "product_images" })
    .limit(2000);
  if (error) throw new Error(`Could not load products: ${error.message}`);
  return (data ?? []).map((p) => {
    const img = (p.product_images as { storage_path: string }[] | null)?.[0];
    return { id: p.id, name: p.name, status: p.status, featured: p.is_featured, thumb: img ? `${storageImageBase(img.storage_path)}-600.webp` : null };
  });
}

export interface PickerCategory { id: string; name: string; path: string; depth: number; status: string }

export async function loadPickerCategories(): Promise<PickerCategory[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("categories").select("id, name, path, depth, status").order("path");
  if (error) throw new Error(`Could not load categories: ${error.message}`);
  return (data ?? []) as PickerCategory[];
}
