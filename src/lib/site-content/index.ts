import "server-only";
import { cache } from "react";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { DEFAULT_FOOTER, footerSchema, type FooterContent, type Menu } from "./schema";

/*
 * Header menu + footer for the website (D39). Reads ONLY the public views
 * storefront_menu_items (visible links, hidden categories/collections already left out) and
 * storefront_site_content.
 */

export interface MenuLink { id: string; label: string; href: string }

const duringBuild = () => process.env.NEXT_PHASE === "phase-production-build";

const loadMenus = cache(async (): Promise<Record<Menu, MenuLink[]>> => {
  const menus: Record<Menu, MenuLink[]> = { header: [], footer_1: [], footer_2: [] };
  const { data, error } = await createSupabasePublicClient()
    .from("storefront_menu_items").select("id, menu, label, href, sort_order").order("sort_order").limit(200);
  if (error) {
    if (duringBuild()) return menus; // CI builds have no database; pages fill in on first visit
    throw new Error(`Menu read failed: ${error.message}`);
  }
  for (const r of data ?? []) {
    if (r.menu in menus && typeof r.label === "string" && typeof r.href === "string") {
      menus[r.menu as Menu].push({ id: r.id, label: r.label, href: r.href });
    }
  }
  return menus;
});

export async function getMenu(menu: Menu) {
  return (await loadMenus())[menu];
}

export const getFooterContent = cache(async (): Promise<FooterContent> => {
  const { data, error } = await createSupabasePublicClient()
    .from("storefront_site_content").select("content").eq("key", "footer").maybeSingle();
  if (error) {
    if (duringBuild()) return DEFAULT_FOOTER;
    throw new Error(`Footer read failed: ${error.message}`);
  }
  if (!data) return DEFAULT_FOOTER;
  const parsed = footerSchema.safeParse(data.content);
  return parsed.success ? parsed.data : DEFAULT_FOOTER;
});
