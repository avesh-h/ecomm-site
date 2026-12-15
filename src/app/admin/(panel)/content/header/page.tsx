import type { Metadata } from "next";
import { loadMenuItems } from "@/lib/admin/content";
import { requireStaff } from "@/lib/auth/staff";
import { ContentHeader } from "../content-header";
import { MenuList } from "../menu-list";

export const metadata: Metadata = { title: "Header menu" };

export default async function HeaderMenuPage() {
  await requireStaff("catalog.manage");
  const items = await loadMenuItems(["header"]);
  return (
    <div className="max-w-5xl">
      <ContentHeader title="Header menu" view="/">
        The links at the top of every page, left to right (on phones: in the “Menu”, top to bottom).
        New categories are <strong className="font-normal text-ink">not</strong> added here by themselves: add them when you want them in the menu.
        The logo, search, WhatsApp and dark-mode buttons always stay.
      </ContentHeader>
      <MenuList menu="header" items={items} title="Links" empty="No links yet: the header shows just the logo and icons." />
    </div>
  );
}
