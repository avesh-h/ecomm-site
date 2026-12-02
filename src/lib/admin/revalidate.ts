import "server-only";
import { revalidatePath } from "next/cache";

/**
 * Call after any catalogue change in the admin: marks every cached storefront page as stale,
 * so the next visit shows the change. (On Cloudflare this needs a tag cache to be instant;
 * until then pages refresh by themselves within ~1 minute — see open-next.config.ts.)
 */
export function revalidateStorefront() {
  revalidatePath("/", "layout");
}
