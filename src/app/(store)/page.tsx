import type { Metadata } from "next";
import { HomeSections } from "@/components/store/home-sections";
import { getHomeBlocks } from "@/lib/home";
import { JsonLd, siteData } from "@/lib/seo/structured-data";
import { site } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

// Cached; rebuilt in the background at most once a minute after a change (ISR).
// Saving in Admin → Home page refreshes it straight away.
export const revalidate = 60;

/** The home page: sections, words, photos and order come from Admin → Home page (D35). */
export default async function Home() {
  const blocks = await getHomeBlocks();
  return (
    <>
      <JsonLd data={siteData()} />
      <HomeSections blocks={blocks} fallbackTitle={site.name} />
    </>
  );
}
