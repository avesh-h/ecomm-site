import type { Capability } from "@/lib/auth/roles";

/** Admin menu. Items appear only for roles that have the capability. `ready: false` = coming in a later step. */
export const ADMIN_NAV: { label: string; href: string; capability: Capability; ready: boolean }[] = [
  { label: "Dashboard", href: "/admin", capability: "dashboard.view", ready: true },
  { label: "Products", href: "/admin/products", capability: "catalog.manage", ready: true },
  { label: "Categories", href: "/admin/categories", capability: "catalog.manage", ready: true },
  // Website words and menus: Home page, Header menu, Footer (D39).
  { label: "Content", href: "/admin/content", capability: "catalog.manage", ready: true },
  { label: "Inquiries", href: "/admin/inquiries", capability: "inquiries.manage", ready: true },
  { label: "Analytics", href: "/admin/analytics", capability: "analytics.view", ready: false },
  { label: "Staff", href: "/admin/staff", capability: "staff.manage", ready: true },
  { label: "Settings", href: "/admin/settings", capability: "settings.manage", ready: true },
];
