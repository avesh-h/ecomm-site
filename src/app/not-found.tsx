import Link from "next/link";
import { ThemeScript } from "@/components/theme-script";

export default function NotFound() {
  return (
    <>
    <ThemeScript />
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-6 px-6 text-center">
      <p className="eyebrow">Not found</p>
      <h1 className="font-serif text-5xl font-light">This page has moved on.</h1>
      <p className="text-ink-soft">The piece you were looking for may no longer be in the catalogue.</p>
      <Link href="/" className="btn btn-ghost mt-4">Return home</Link>
    </main>
    </>
  );
}
