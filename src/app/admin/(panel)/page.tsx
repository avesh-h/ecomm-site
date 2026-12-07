import Link from "next/link";
import { can } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/staff";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function Dashboard() {
  const staff = await requireStaff("dashboard.view");
  const supabase = await createSupabaseServerClient();

  // Counts run as the signed-in user, so RLS decides what each role can see.
  const count = async (table: string, ...filters: [string, string][]) => {
    let q = supabase.from(table).select("id", { count: "exact", head: true });
    for (const [col, val] of filters) q = q.eq(col, val);
    const { count: n, error } = await q;
    if (error) throw new Error(`Could not count ${table}: ${error.message}`); // never show a false "0"
    return n ?? 0;
  };
  const sales = can(staff.role, "inquiries.manage");
  const [products, active, categories, newOrders, newInquiries] = await Promise.all([
    count("products"),
    count("products", ["status", "active"]),
    count("categories"),
    sales ? count("inquiries", ["intent", "order"], ["status", "new"]) : Promise.resolve(null),
    sales ? count("inquiries", ["intent", "inquiry"], ["status", "new"]) : Promise.resolve(null),
  ]);

  const tiles: { label: string; value: number; note: string; href?: string }[] = [
    { label: "Products", value: products, note: `${active} live on the website` },
    { label: "Categories", value: categories, note: "Across all levels" },
    ...(newOrders === null ? [] : [{ label: "New orders", value: newOrders, note: "Waiting to be confirmed", href: "/admin/inquiries?type=order&status=new" }]),
    ...(newInquiries === null ? [] : [{ label: "New inquiries", value: newInquiries, note: "Waiting for a reply", href: "/admin/inquiries?type=inquiry&status=new" }]),
  ];

  return (
    <div className="max-w-5xl">
      <p className="eyebrow">Dashboard</p>
      <h1 className="mt-3 font-serif text-4xl font-light lg:text-5xl">Hello, {staff.fullName.split(" ")[0]}.</h1>

      <div className={`mt-12 grid gap-px border border-line bg-line sm:grid-cols-2 ${tiles.length > 3 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        {tiles.map((t) => (
          <div key={t.label} className="bg-paper p-6">
            <p className="eyebrow text-[10px]">{t.label}</p>
            <p className="mt-3 font-serif text-5xl font-light">{t.value}</p>
            {t.href ? (
              <Link href={t.href} className="link-quiet mt-2 inline-block text-xs text-ink-faint">{t.note} →</Link>
            ) : (
              <p className="mt-2 text-xs text-ink-faint">{t.note}</p>
            )}
          </div>
        ))}
      </div>

      {products === 0 && can(staff.role, "catalog.manage") && (
        <div className="mt-12 border border-line p-8">
          <p className="font-serif text-2xl font-light">Your catalogue is empty.</p>
          <p className="mt-2 max-w-lg text-sm text-ink-soft">
            Add a category first, then your first product. They appear on the website within a minute.
          </p>
          <Link href="/admin/categories/new" className="btn btn-ghost mt-6">Add a category</Link>
        </div>
      )}
    </div>
  );
}
