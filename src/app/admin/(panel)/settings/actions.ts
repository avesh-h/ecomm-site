"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { revalidateStorefront } from "@/lib/admin/revalidate";
import { SETTING_KEYS } from "@/lib/admin/settings";
import { requireStaff } from "@/lib/auth/staff";
import { E164_RE, normalizePhone } from "@/lib/phone";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { FormState } from "../../actions";

/** Site settings — owner/admin only (capability "settings.manage" + RLS on site_settings). */
const schema = z.object({
  whatsappDefault: z
    .string()
    .transform(normalizePhone)
    .refine((v) => E164_RE.test(v), "Enter a WhatsApp number like 98123 45678 or +91 98123 45678"),
});

export async function saveSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStaff("settings.manage");
  const parsed = schema.safeParse({ whatsappDefault: formData.get("whatsappDefault") ?? "" });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]> };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("site_settings")
    .upsert({ key: SETTING_KEYS.whatsappDefault, value: parsed.data.whatsappDefault }, { onConflict: "key" });
  if (error) return { error: "Couldn't save the settings. Please try again." };

  revalidatePath("/admin/settings");
  revalidateStorefront();
  return { ok: true };
}
