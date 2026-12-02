import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Site settings the admin can change (keys in the `site_settings` table). */
export const SETTING_KEYS = { whatsappDefault: "inquiry.whatsapp_default" } as const;

export async function loadSiteDefaultWhatsapp(): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("site_settings").select("value").eq("key", SETTING_KEYS.whatsappDefault).maybeSingle();
  return typeof data?.value === "string" ? data.value : null;
}
