import { site } from "@/lib/site";

/**
 * How the page may look in Google results. Google cuts titles around 60 characters and
 * descriptions around 160, so we show the same cut. Pure display — no data is sent anywhere.
 */
export function GooglePreview({ title, description, path }: { title: string; description: string; path: string }) {
  const fullTitle = `${title || "Untitled"} · ${site.name}`;
  const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
  const crumbs = path.split("/").filter(Boolean).join(" › ");
  return (
    <div aria-label="Google preview" className="rounded-sm border border-line bg-white p-4 font-sans text-left dark:bg-[#202124]">
      <p className="text-[12px] text-[#4d5156] dark:text-[#bdc1c6]">
        {site.name.toLowerCase()}.in{crumbs ? ` › ${crumbs}` : ""}
      </p>
      <p className="mt-1 text-[18px] leading-snug text-[#1a0dab] dark:text-[#8ab4f8]">{cut(fullTitle, 60)}</p>
      <p className="mt-1 text-[13px] leading-snug text-[#4d5156] dark:text-[#bdc1c6]">
        {description ? cut(description, 160) : <span className="italic">Google will pick text from the page.</span>}
      </p>
    </div>
  );
}
