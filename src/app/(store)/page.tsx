import type { Metadata } from "next";
import { HomeSections } from "@/components/store/home-sections";
import { getHomeBlocks } from "@/lib/home";
import { JsonLd, siteData } from "@/lib/seo/structured-data";
import { site } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

// Cached; rebuilt in the background at most once a minute after a change (ISR).
// Saving in Admin → Content → Home page shows within ~1 minute on Cloudflare (instant needs a tag cache, not set up).
export const revalidate = 60;

/** The home page: sections, words, photos and order come from Admin → Content → Home page (D35). */
export default async function Home() {
  const blocks = await getHomeBlocks();
  return (
    <>
      <JsonLd data={siteData()} />
      <HomeSections blocks={blocks} fallbackTitle={site.name} />
    </>
  );
}
