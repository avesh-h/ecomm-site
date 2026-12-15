import { z } from "zod";
import { linkHref } from "@/lib/home/schema";

/*
 * Header menu + footer (decision D39), edited in Admin → Content.
 * Shared by the admin (forms + saving) and the website (reading).
 */

export const MENUS = ["header", "footer_1", "footer_2"] as const;
export type Menu = (typeof MENUS)[number];

/** Same limits as the database trigger (menu_items_limit). */
export const MENU_MAX: Record<Menu, number> = { header: 10, footer_1: 20, footer_2: 20 };

export const MENU_KINDS = ["category", "edit", "link"] as const;
export type MenuKind = (typeof MENU_KINDS)[number];

export const MENU_KIND_LABEL: Record<MenuKind, string> = {
  category: "Category",
  edit: "Collection",
  link: "Custom link",
};

const text = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`);

/** Footer words. Empty fields are simply not shown. */
export const footerSchema = z.object({
  heading: text(120).default(""),
  text: text(300).default(""),
  column1: text(40).default(""),
  column2: text(40).default(""),
  note: text(160).default(""),
  small: text(60).default(""),
});
export type FooterContent = z.infer<typeof footerSchema>;

/** What the footer shows if its row is missing or broken (= the original footer). */
export const DEFAULT_FOOTER: FooterContent = {
  heading: "A considered catalogue of things worth keeping.",
  text: "Questions about sizing, fabric or availability? Every product has a WhatsApp button — hum jaldi reply karte hain.",
  column1: "Shop",
  column2: "Collections",
  note: "Prices in ₹, inclusive of all taxes.",
  small: "Made in India",
};

/** One link in the add/edit form. A label is optional for categories/collections (their name is used). */
export const menuItemSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("category"), categoryId: z.uuid("Choose a category"), label: text(40) }),
  z.object({ kind: z.literal("edit"), editId: z.uuid("Choose a collection"), label: text(40) }),
  z.object({
    kind: z.literal("link"),
    label: text(40).min(1, "Add the words to show"),
    href: linkHref.refine((v) => v !== "", "Add the address, e.g. /search or https://instagram.com/…"),
  }),
]);
export type MenuItemInput = z.infer<typeof menuItemSchema>;

/** Is this link outside our site? (opens in a new tab) */
export const isExternal = (href: string) => href.startsWith("https://");
