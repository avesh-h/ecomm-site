import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { loadLinkTargets, loadMenuItem } from "@/lib/admin/content";
import { requireStaff } from "@/lib/auth/staff";
import { ContentHeader } from "../../content-header";
import { LinkForm } from "../link-form";
import { MENU_PAGE, MENU_TITLE } from "../menu-names";

export const metadata: Metadata = { title: "Edit link" };

export default async function EditLinkPage({ params }: PageProps<"/admin/content/links/[id]">) {
  await requireStaff("catalog.manage");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [item, targets] = await Promise.all([loadMenuItem(id), loadLinkTargets()]);
  if (!item) notFound();
  return (
    <div className="max-w-5xl">
      <ContentHeader title="Edit link">In: {MENU_TITLE[item.menu]}</ContentHeader>
      <LinkForm menu={item.menu} targets={targets} cancelHref={MENU_PAGE[item.menu]}
        values={{ id: item.id, kind: item.kind, categoryId: item.category_id ?? "", editId: item.edit_id ?? "", label: item.label ?? "", href: item.href ?? "" }} />
    </div>
  );
}
