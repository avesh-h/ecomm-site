import type { Metadata } from "next";
import Link from "next/link";
import { loadStaffList } from "@/lib/admin/staff";
import { ROLE_SUMMARY } from "@/lib/admin/staff-options";
import { formatIst } from "@/lib/admin/time";
import { ROLES, ROLE_LABELS } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/staff";

export const metadata: Metadata = { title: "Staff" };

export default async function StaffPage() {
  const me = await requireStaff("staff.manage");
  const staff = await loadStaffList();

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="eyebrow">Team</p>
          <h1 className="mt-3 font-serif text-4xl font-light lg:text-5xl">Staff</h1>
        </div>
        <Link href="/admin/staff/new" className="btn btn-solid">Add staff</Link>
      </div>

      <ul className="mt-10 divide-y divide-line border-y border-line">
        {staff.map((s) => {
          const self = s.id === me.id;
          const body = (
            <>
              <div className="min-w-0 flex-1">
                <p className="font-serif text-lg">{s.fullName}{self && <span className="ml-2 text-sm text-ink-faint">(you)</span>}</p>
                <p className="truncate text-sm text-ink-soft">{s.email}</p>
                <p className="mt-1 text-xs text-ink-faint">
                  {!s.isActive ? "Access off" : s.mustChangePassword ? "Hasn’t set their own password yet"
                    : s.lastLoginAt ? `Last signed in ${formatIst(s.lastLoginAt)}` : "Never signed in"}
                </p>
              </div>
              <span className={`eyebrow shrink-0 px-2 py-1 text-[9px] ${s.isActive ? "bg-paper-deep text-ink" : "border border-line text-ink-faint line-through"}`}>
                {ROLE_LABELS[s.role]}
              </span>
            </>
          );
          return (
            <li key={s.id}>
              {s.role === "owner" ? (
                <div className="flex items-center gap-4 py-4 sm:px-2">{body}</div>
              ) : (
                <Link href={`/admin/staff/${s.id}`} className="flex items-center gap-4 py-4 transition-colors duration-500 hover:bg-paper-deep/50 sm:px-2">
                  {body}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {staff.length === 1 && (
        <p className="mt-6 text-sm text-ink-soft">It’s just you for now. Add a sales agent to handle inquiries, or a catalogue manager for products.</p>
      )}

      <section aria-labelledby="h-roles" className="mt-14">
        <h2 id="h-roles" className="eyebrow">What each role can do</h2>
        <dl className="mt-4 grid gap-px border border-line bg-line sm:grid-cols-2 sm:[&>*:last-child:nth-child(odd)]:col-span-2">
          {ROLES.map((r) => (
            <div key={r} className="bg-paper p-5">
              <dt className="text-sm text-ink">{ROLE_LABELS[r]}</dt>
              <dd className="mt-1 text-sm text-ink-soft">{ROLE_SUMMARY[r]}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
