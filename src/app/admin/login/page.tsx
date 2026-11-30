import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentStaff } from "@/lib/auth/staff";
import { site } from "@/lib/site";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getCurrentStaff()) redirect("/admin");
  return (
    <main className="grid min-h-dvh place-items-center bg-paper px-5">
      <div className="settle w-full max-w-sm">
        <p className="text-center font-serif text-3xl font-light tracking-[0.18em]">{site.name.toUpperCase()}</p>
        <p className="eyebrow mt-3 text-center">Admin</p>
        <div className="mt-12">
          <LoginForm />
        </div>
        <p className="mt-10 text-center text-xs text-ink-faint">
          Staff accounts are created by the owner. Forgot your password? Ask the owner to reset it.
        </p>
      </div>
    </main>
  );
}
