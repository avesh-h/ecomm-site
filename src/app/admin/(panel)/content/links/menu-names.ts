import type { Menu } from "@/lib/site-content/schema";

export const MENU_TITLE: Record<Menu, string> = {
  header: "Header menu",
  footer_1: "Footer · column 1",
  footer_2: "Footer · column 2",
};

export const MENU_PAGE: Record<Menu, string> = {
  header: "/admin/content/header",
  footer_1: "/admin/content/footer",
  footer_2: "/admin/content/footer",
};
