/**
 * Staff roles and what each may do — the single source of truth for the admin UI and
 * server-side checks. The database enforces the same rules again with RLS
 * (supabase/migrations/…_initial_schema.sql), so a UI bug can never grant access.
 */
export const ROLES = ["owner", "admin", "catalog_manager", "sales_agent", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  catalog_manager: "Catalog manager",
  sales_agent: "Sales agent",
  viewer: "Viewer",
};

const CAPABILITIES = {
  "dashboard.view": ["owner", "admin", "catalog_manager", "sales_agent", "viewer"],
  "catalog.manage": ["owner", "admin", "catalog_manager"],
  "sourcing.view": ["owner", "admin", "catalog_manager"],
  "inquiries.manage": ["owner", "admin", "sales_agent"],
  "inquiries.delete": ["owner", "admin"],
  "analytics.view": ["owner", "admin", "catalog_manager", "sales_agent", "viewer"],
  "settings.manage": ["owner", "admin"],
  "audit.view": ["owner", "admin"],
  "staff.manage": ["owner"],
} as const satisfies Record<string, readonly Role[]>;

export type Capability = keyof typeof CAPABILITIES;

export function can(role: Role, capability: Capability): boolean {
  return (CAPABILITIES[capability] as readonly Role[]).includes(role);
}
