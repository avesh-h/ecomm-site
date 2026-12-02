import type { Metadata } from "next";
import { loadSiteDefaultWhatsapp } from "@/lib/admin/settings";
import { requireStaff } from "@/lib/auth/staff";
import { prettyPhone } from "@/lib/phone";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireStaff("settings.manage");
  const whatsapp = await loadSiteDefaultWhatsapp();
  return (
    <div className="max-w-5xl">
      <p className="eyebrow">Website</p>
      <h1 className="mt-3 font-serif text-4xl font-light lg:text-5xl">Settings</h1>
      <div className="mt-10">
        <SettingsForm whatsappDefault={whatsapp ? prettyPhone(whatsapp) : ""} />
      </div>
    </div>
  );
}
