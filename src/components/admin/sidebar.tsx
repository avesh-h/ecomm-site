"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ADMIN_NAV } from "./nav";

export function AdminNavLinks({ allowed }: { allowed: string[] }) {
  const pathname = usePathname();
  return (
    <ul className="space-y-1">
      {ADMIN_NAV.filter((i) => allowed.includes(i.href)).map((item) => {
        const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        return (
          <li key={item.href}>
            {item.ready ? (
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center justify-between px-3 py-2.5 text-sm transition-colors duration-500 ${
                  active ? "bg-paper-deep text-ink" : "text-ink-soft hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            ) : (
              <span className="flex cursor-default items-center justify-between px-3 py-2.5 text-sm text-ink-faint" title="Coming in a later step">
                {item.label}
                <span className="text-[10px] uppercase tracking-[0.18em]">Soon</span>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
