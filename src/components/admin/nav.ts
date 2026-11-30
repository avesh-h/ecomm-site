import type { Capability } from "@/lib/auth/roles";

/** Admin menu. Items appear only for roles that have the capability. `ready: false` = coming in a later step. */
export const ADMIN_NAV: { label: string; href: string; capability: Capability; ready: boolean }[] = [
  { label: "Dashboard", href: "/admin", capability: "dashboard.view", ready: true },
  { label: "Products", href: "/admin/products", capability: "catalog.manage", ready: false },
  { label: "Categories", href: "/admin/categories", capability: "catalog.manage", ready: false },
  { label: "Collections", href: "/admin/collections", capability: "catalog.manage", ready: false },
  { label: "Inquiries", href: "/admin/inquiries", capability: "inquiries.manage", ready: false },
  { label: "Analytics", href: "/admin/analytics", capability: "analytics.view", ready: false },
  { label: "Staff", href: "/admin/staff", capability: "staff.manage", ready: false },
  { label: "Settings", href: "/admin/settings", capability: "settings.manage", ready: false },
];
