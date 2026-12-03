import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/auth/roles";

/*
 * Admin → Staff loaders (owner only). Read with the owner's own session (RLS: owner/admin may
 * read every staff row). Login accounts themselves live in Supabase Auth.
 */

export interface StaffRow {
  id: string;
  authUserId: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: Role;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

const COLUMNS = "id, auth_user_id, full_name, email, phone_e164, role, is_active, must_change_password, last_login_at, created_at";

type Row = {
  id: string; auth_user_id: string; full_name: string; email: string; phone_e164: string | null; role: Role;
  is_active: boolean; must_change_password: boolean; last_login_at: string | null; created_at: string;
};

const toStaff = (r: Row): StaffRow => ({
  id: r.id, authUserId: r.auth_user_id, fullName: r.full_name, email: r.email, phone: r.phone_e164, role: r.role,
  isActive: r.is_active, mustChangePassword: r.must_change_password, lastLoginAt: r.last_login_at, createdAt: r.created_at,
});

const ROLE_ORDER: Role[] = ["owner", "admin", "catalog_manager", "sales_agent", "viewer"];

export async function loadStaffList(): Promise<StaffRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("staff").select(COLUMNS);
  if (error) throw new Error(`Couldn't load staff: ${error.message}`);
  return ((data ?? []) as Row[])
    .map(toStaff)
    .sort((a, b) => Number(b.isActive) - Number(a.isActive)
      || ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role)
      || a.fullName.localeCompare(b.fullName));
}

export async function loadStaffMember(id: string): Promise<StaffRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("staff").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not load staff member: ${error.message}`);
  return data ? toStaff(data as Row) : null;
}
