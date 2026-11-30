import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/staff";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Password" };

export default async function PasswordPage() {
  const staff = await requireStaff("dashboard.view", { allowPasswordChange: true });
  return (
    <div className="max-w-sm">
      <p className="eyebrow">Account</p>
      <h1 className="mt-3 font-serif text-4xl font-light">
        {staff.mustChangePassword ? "Choose your password" : "Change password"}
      </h1>
      {staff.mustChangePassword && (
        <p className="mt-4 text-sm text-ink-soft">You’re signed in with a temporary password. Set your own to continue.</p>
      )}
      <div className="mt-10"><PasswordForm /></div>
    </div>
  );
}
