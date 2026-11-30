import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";

export default async function NoAccess() {
  await requireStaff("dashboard.view");
  return (
    <div className="max-w-lg">
      <p className="eyebrow">No access</p>
      <h1 className="mt-3 font-serif text-4xl font-light">This area isn’t part of your role.</h1>
      <p className="mt-4 text-ink-soft">If you need it, ask the owner to change your role.</p>
      <Link href="/admin" className="btn btn-ghost mt-8">Back to dashboard</Link>
    </div>
  );
}
