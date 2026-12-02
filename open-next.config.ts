import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import kvIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache";
import { withRegionalCache } from "@opennextjs/cloudflare/overrides/incremental-cache/regional-cache";
import memoryQueue from "@opennextjs/cloudflare/overrides/queue/memory-queue";

// https://opennext.js.org/cloudflare/caching
export default defineCloudflareConfig({
  // Pre-rendered / ISR pages live in Workers KV (binding NEXT_INC_CACHE_KV in wrangler.jsonc).
  // The regional layer keeps hot entries in each data centre's Cache API. Note: the Cache API is
  // inactive on *.workers.dev, so this starts helping once the custom domain is connected.
  incrementalCache: withRegionalCache(kvIncrementalCache, { mode: "long-lived" }),
  // Serve cached pages without booting the Next.js server (big latency + CPU win on the free plan).
  // Must be false if Partial Prerendering is ever enabled (we don't use it — cacheComponents is off).
  enableCacheInterception: true,
  // Rebuilds stale ISR pages in the background (storefront pages use `revalidate = 60`).
  // Uses the WORKER_SELF_REFERENCE service binding in wrangler.jsonc. Without a queue, pages would never refresh.
  // Note: instant refresh after an admin save (revalidatePath) would also need a tag cache (D1) — not set up yet.
  queue: memoryQueue,
});
