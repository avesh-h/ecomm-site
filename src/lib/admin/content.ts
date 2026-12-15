import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DEFAULT_FOOTER, footerSchema, type FooterContent, type Menu, type MenuKind } from "@/lib/site-content/schema";

/** Admin → Content (D39): header menu + footer, read with the staff member's own session (RLS). */

export interface AdminMenuItem {
  id: string;
  menu: Menu;
  kind: MenuKind;
  categoryId: string | null;
  editId: string | null;
  label: string | null;
  href: string | null;
  isVisible: boolean;
  /** What the website shows, e.g. "Fashion" → /c/fashion. */
  shownLabel: string;
  shownHref: string;
  /** Why it isn't on the website even though it's switched on (hidden/deleted category…). */
  problem: string | null;
}

type Row = {
  id: string; menu: Menu; kind: MenuKind; category_id: string | null; edit_id: string | null;
  label: string | null; href: string | null; is_visible: boolean;
  categories: { name: string; path: string; status: string } | null;
  edits: { name: string; slug: string; status: string } | null;
};

export async function loadMenuItems(menus: Menu[]): Promise<AdminMenuItem[]> {
  const supabase = await createSupabaseServerClient();
  const [{ data, error }, { data: live, error: liveError }] = await Promise.all([
    supabase.from("menu_items")
      .select("id, menu, kind, category_id, edit_id, label, href, is_visible, categories(name, path, status), edits(name, slug, status)")
      .in("menu", menus).order("sort_order").order("created_at"),
    // A category is only on the website if it AND all its parents are active: ask the public view.
    supabase.from("storefront_categories").select("id"),
  ]);
  if (error || liveError) throw new Error(`Could not load the menu: ${(error ?? liveError)!.message}`);
  const liveCats = new Set((live ?? []).map((c) => c.id as string));

  return ((data ?? []) as unknown as Row[]).map((r) => {
    const target = r.kind === "category" ? r.categories : r.kind === "edit" ? r.edits : null;
    const shownHref = r.kind === "category" ? `/c/${r.categories?.path ?? ""}`
      : r.kind === "edit" ? `/edits/${r.edits?.slug ?? ""}` : r.href ?? "";
    let problem: string | null = null;
    if (r.kind === "category" && !(r.category_id && liveCats.has(r.category_id))) {
      problem = "Not on the website: this category (or one above it) is hidden.";
    } else if (r.kind === "edit" && r.edits?.status !== "active") {
      problem = "Not on the website: this collection is hidden.";
    }
    return {
      id: r.id, menu: r.menu, kind: r.kind, categoryId: r.category_id, editId: r.edit_id,
      label: r.label, href: r.href, isVisible: r.is_visible,
      shownLabel: r.label ?? target?.name ?? "", shownHref, problem,
    };
  });
}

export async function loadMenuItem(id: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("menu_items")
    .select("id, menu, kind, category_id, edit_id, label, href").eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not load the link: ${error.message}`);
  return data as { id: string; menu: Menu; kind: MenuKind; category_id: string | null; edit_id: string | null; label: string | null; href: string | null } | null;
}

export async function loadFooter(): Promise<FooterContent> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("site_content").select("content").eq("key", "footer").maybeSingle();
  if (error) throw new Error(`Could not load the footer: ${error.message}`);
  const parsed = footerSchema.safeParse(data?.content ?? DEFAULT_FOOTER);
  return parsed.success ? parsed.data : DEFAULT_FOOTER;
}

/** Choices for the "Link to" pickers (all categories + collections, hidden ones marked). */
export async function loadLinkTargets() {
  const supabase = await createSupabaseServerClient();
  const [cats, edits] = await Promise.all([
    supabase.from("categories").select("id, name, path, status, depth").order("path"),
    supabase.from("edits").select("id, name, status").order("sort_order"),
  ]);
  if (cats.error || edits.error) throw new Error(`Could not load categories: ${(cats.error ?? edits.error)!.message}`);
  return {
    categories: (cats.data ?? []).map((c) => ({ id: c.id as string, name: c.name as string, path: c.path as string, depth: c.depth as number, hidden: c.status !== "active" })),
    edits: (edits.data ?? []).map((e) => ({ id: e.id as string, name: e.name as string, hidden: e.status !== "active" })),
  };
}
