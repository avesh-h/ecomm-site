import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadLinkTargets } from "@/lib/admin/content";
import { requireStaff } from "@/lib/auth/staff";
import { MENUS, type Menu } from "@/lib/site-content/schema";
import { ContentHeader } from "../../content-header";
import { LinkForm } from "../link-form";
import { MENU_PAGE, MENU_TITLE } from "../menu-names";

export const metadata: Metadata = { title: "Add link" };

export default async function NewLinkPage({ searchParams }: PageProps<"/admin/content/links/new">) {
  await requireStaff("catalog.manage");
  const menu = (await searchParams).menu;
  if (typeof menu !== "string" || !(MENUS as readonly string[]).includes(menu)) notFound();
  const m = menu as Menu;
  const targets = await loadLinkTargets();
  return (
    <div className="max-w-5xl">
      <ContentHeader title="Add link">Adding to: {MENU_TITLE[m]}</ContentHeader>
      <LinkForm menu={m} targets={targets} cancelHref={MENU_PAGE[m]}
        values={{ kind: "category", categoryId: "", editId: "", label: "", href: "" }} />
    </div>
  );
}
