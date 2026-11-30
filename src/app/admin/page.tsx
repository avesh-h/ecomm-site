import type { Metadata } from "next";
import { connection } from "next/server";

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false },
};

/** Placeholder — the real admin (auth, roles, catalog) is built in Phase 2. */
export default async function AdminPage() {
  await connection(); // always dynamic: per-request nonce CSP
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-3 px-6">
      <p className="text-xs uppercase tracking-[0.3em] opacity-60">Admin</p>
      <h1 className="font-serif text-3xl">Coming in Phase 2</h1>
      <p className="opacity-70">Authentication, roles and the catalog manager will live here.</p>
    </main>
  );
}
