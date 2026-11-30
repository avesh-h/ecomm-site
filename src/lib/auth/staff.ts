import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { can, type Capability, type Role } from "./roles";

export interface StaffMember {
  id: string;
  authUserId: string;
  fullName: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
}

/**
 * DATA ACCESS LAYER for admin auth. Every admin page, server action and route handler
 * calls `requireStaff()` itself (Next.js guidance: never rely on layouts or Proxy alone).
 *
 * The session JWT is verified by Supabase (`getClaims`), then the staff row is read with
 * the user's OWN session — RLS only lets a user read their own row, and only if active.
 */
export const getCurrentStaff = cache(async (): Promise<StaffMember | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || !userId) return null;

  const { data: row } = await supabase
    .from("staff")
    .select("id, auth_user_id, full_name, email, role, is_active, must_change_password")
    .eq("auth_user_id", userId)
    .maybeSingle();

  if (!row || !row.is_active) return null;
  return {
    id: row.id,
    authUserId: row.auth_user_id,
    fullName: row.full_name,
    email: row.email,
    role: row.role as Role,
    mustChangePassword: row.must_change_password,
  };
});

/**
 * Use at the top of every admin page and server action.
 *  - Not signed in / not active staff → login page.
 *  - Must change password → password page (unless `allowPasswordChange`).
 *  - Missing capability → "no access" page (stable alternative to the experimental forbidden()).
 */
export async function requireStaff(
  capability: Capability = "dashboard.view",
  { allowPasswordChange = false }: { allowPasswordChange?: boolean } = {},
): Promise<StaffMember> {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/admin/login");
  if (staff.mustChangePassword && !allowPasswordChange) redirect("/admin/account/password");
  if (!can(staff.role, capability)) redirect("/admin/no-access");
  return staff;
}
