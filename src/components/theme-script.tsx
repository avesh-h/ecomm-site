/**
 * Runs before first paint: applies the saved theme (or the OS preference) and marks that JS
 * is available so scroll-reveal animations can start hidden. Static, no user data.
 *
 * Storefront: rendered without a nonce (its CSP allows inline scripts on static pages).
 * Admin: rendered WITH the per-request nonce (strict CSP, see src/proxy.ts).
 */
const code = `(function(){try{var d=document.documentElement,t=localStorage.getItem("theme");if(t!=="light"&&t!=="dark"){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}d.dataset.theme=t;d.classList.add("js")}catch(e){}})()`;

export function ThemeScript({ nonce }: { nonce?: string }) {
  return <script nonce={nonce} dangerouslySetInnerHTML={{ __html: code }} />;
}
