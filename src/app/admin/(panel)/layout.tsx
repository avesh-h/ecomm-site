import Link from "next/link";
import { Suspense } from "react";
import { SubmitButton } from "@/components/admin/submit-button";
import { Toaster } from "@/components/toaster";
import { AutoCloseMenu } from "@/components/auto-close-menu";
import { BrandMark } from "@/components/brand-mark";
import { AdminNavLinks } from "@/components/admin/sidebar";
import { ADMIN_NAV } from "@/components/admin/nav";
import { InstallAdminApp } from "@/components/admin/install-app";
import { ThemeToggle } from "@/components/store/theme-toggle";
import { can, ROLE_LABELS } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/staff";
import { site } from "@/lib/site";
import { signOut } from "../actions";

/**
 * Admin shell. The layout reads the staff member only to DISPLAY the menu; every page and
 * action still calls requireStaff() itself, as layouts don't re-run on client navigation.
 */
export default async function PanelLayout({ children }: LayoutProps<"/admin">) {
  const staff = await requireStaff("dashboard.view", { allowPasswordChange: true });
  const allowed = staff.mustChangePassword ? [] : ADMIN_NAV.filter((i) => can(staff.role, i.capability)).map((i) => i.href);

  const account = (
    <div className="space-y-4 border-t border-line pt-5">
      <div>
        <p className="truncate text-sm">{staff.fullName}</p>
        <p className="eyebrow mt-1 text-[10px]">{ROLE_LABELS[staff.role]}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 whitespace-nowrap">
        <Link href="/admin/account/password" className="eyebrow link-quiet text-[10px]">Password</Link>
        <form action={signOut}>
          <SubmitButton className="eyebrow link-quiet cursor-pointer text-[10px]" pendingText="Signing out…">Sign out</SubmitButton>
        </form>
        <ThemeToggle />
        <InstallAdminApp />
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col justify-between border-r border-line px-5 py-8 lg:flex">
        <div>
          <Link href="/admin" className="flex items-center gap-2.5 px-3 font-serif text-2xl font-light tracking-[0.18em]"><BrandMark className="h-[17px] w-auto shrink-0" />{site.name.toUpperCase()}</Link>
          <p className="eyebrow mt-1 px-3 text-[10px]">Admin</p>
          <nav aria-label="Admin" className="mt-10"><AdminNavLinks allowed={allowed} /></nav>
        </div>
        <div className="px-3">
          <Link href="/" className="eyebrow link-quiet mb-6 inline-block text-[10px]" target="_blank">View website ↗</Link>
          {account}
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-paper/90 px-5 backdrop-blur lg:hidden">
        <Link href="/admin" className="flex items-center gap-2 font-serif text-xl font-light tracking-[0.18em]"><BrandMark className="h-[15px] w-auto shrink-0" />{site.name.toUpperCase()}</Link>
        <AutoCloseMenu className="group" backdrop="menu-backdrop absolute inset-x-0 top-14 h-[100dvh] bg-ink/25">
          <summary className="eyebrow -mr-3 flex min-h-11 min-w-11 cursor-pointer list-none items-center justify-end px-3 [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Menu</span>
            <span className="hidden group-open:inline">Close</span>
          </summary>
          <div className="absolute inset-x-0 top-14 z-10 max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-b border-line bg-paper px-5 pb-6 pt-4">
            <nav aria-label="Admin"><AdminNavLinks allowed={allowed} /></nav>
            <div className="mt-6">{account}</div>
          </div>
        </AutoCloseMenu>
      </header>

      <main className="settle min-w-0 px-5 py-10 sm:px-8 lg:px-14 lg:py-14">{children}</main>
      <Suspense><Toaster /></Suspense>
    </div>
  );
}
