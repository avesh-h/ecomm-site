import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { loadStaffMember } from "@/lib/admin/staff";
import { formatIst } from "@/lib/admin/time";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/staff";
import { prettyPhone } from "@/lib/phone";
import { setStaffActive } from "../actions";
import { StaffForm } from "../staff-form";
import { ResetPassword } from "./reset-password";

export const metadata: Metadata = { title: "Staff member" };

export default async function StaffMemberPage({ params, searchParams }: PageProps<"/admin/staff/[id]">) {
  await requireStaff("staff.manage");
  const { id } = await params;
  const sp = await searchParams;
  const s = await loadStaffMember(id);
  if (!s || s.role === "owner") notFound(); // the owner's own account is managed under "Password"

  const notice = sp.access === "off" ? `${s.fullName} can no longer sign in.` : sp.access === "on" ? `${s.fullName} can sign in again.` : null;

  return (
    <div className="max-w-5xl">
      <Link href="/admin/staff" className="eyebrow link-quiet inline-flex min-h-11 items-center">← Staff</Link>
      <p className="eyebrow mt-4">{ROLE_LABELS[s.role]}{s.isActive ? "" : " · Access off"}</p>
      <h1 className="mt-3 font-serif text-4xl font-light lg:text-5xl">{s.fullName}</h1>
      <p className="mt-2 text-sm text-ink-faint">
        Added {formatIst(s.createdAt)} · {s.lastLoginAt ? `last signed in ${formatIst(s.lastLoginAt)}` : "never signed in"}
      </p>
      {notice && <p role="status" className="mt-8 border border-line px-4 py-3 text-sm">{notice}</p>}

      <div className="mt-10 grid items-start gap-12 lg:grid-cols-[1fr_20rem]">
        <StaffForm values={{
          id: s.id, fullName: s.fullName, email: s.email, phone: s.phone ? prettyPhone(s.phone) : "",
          role: s.role as Exclude<typeof s.role, "owner">,
        }} />

        <aside className="space-y-10">
          <section aria-labelledby="h-access" className="space-y-4">
            <h2 id="h-access" className="eyebrow">Access</h2>
            {s.isActive ? (
              <>
                <p className="text-sm text-ink-soft">Someone left or shouldn’t have access? This signs them out everywhere straight away. Their notes and history stay.</p>
                <form action={setStaffActive}>
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="active" value="false" />
                  <button type="submit" className="btn btn-ghost border-red-700/50 text-red-700 dark:text-red-400">Turn off access</button>
                </form>
              </>
            ) : (
              <>
                <p className="text-sm text-ink-soft">{s.fullName} can’t sign in. Turn access back on to let them in with their existing password.</p>
                <form action={setStaffActive}>
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="active" value="true" />
                  <button type="submit" className="btn btn-solid">Turn access back on</button>
                </form>
              </>
            )}
          </section>

          {s.isActive && (
            <section aria-labelledby="h-password" className="space-y-4">
              <h2 id="h-password" className="eyebrow">Password</h2>
              <ResetPassword id={s.id} name={s.fullName} />
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
