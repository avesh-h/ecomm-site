import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";
import { StaffForm } from "../staff-form";

export const metadata: Metadata = { title: "Add staff" };

export default async function NewStaffPage() {
  await requireStaff("staff.manage");
  return (
    <div className="max-w-5xl">
      <Link href="/admin/staff" className="eyebrow link-quiet inline-flex min-h-11 items-center">← Staff</Link>
      <h1 className="mb-10 mt-4 font-serif text-4xl font-light lg:text-5xl">Add staff</h1>
      <StaffForm />
    </div>
  );
}
