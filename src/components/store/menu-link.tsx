import Link from "next/link";
import type { ReactNode } from "react";
import { isExternal } from "@/lib/site-content/schema";

/** A header/footer menu link (D39): pages on our site use <Link>; https:// links open in a new tab. */
export function MenuLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return isExternal(href) ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>
  ) : (
    <Link href={href} className={className}>{children}</Link>
  );
}
