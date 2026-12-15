import type { Metadata } from "next";
import { loadFooter, loadMenuItems } from "@/lib/admin/content";
import { requireStaff } from "@/lib/auth/staff";
import { ContentHeader } from "../content-header";
import { MenuList } from "../menu-list";
import { FooterForm } from "./footer-form";

export const metadata: Metadata = { title: "Footer" };

export default async function FooterPage() {
  await requireStaff("catalog.manage");
  const [footer, items] = await Promise.all([loadFooter(), loadMenuItems(["footer_1", "footer_2"])]);
  const col = (name: string) => name || "(no heading)";
  return (
    <div className="max-w-5xl">
      <ContentHeader title="Footer" view="/">
        The bottom of every page. Empty fields aren’t shown; a column with no links is left out.
      </ContentHeader>
      <FooterForm footer={footer} />
      <MenuList menu="footer_1" items={items.filter((i) => i.menu === "footer_1")}
        title={`Column 1 links · ${col(footer.column1)}`} empty="No links: this column is left out." />
      <MenuList menu="footer_2" items={items.filter((i) => i.menu === "footer_2")}
        title={`Column 2 links · ${col(footer.column2)}`} empty="No links: this column is left out." />
    </div>
  );
}
