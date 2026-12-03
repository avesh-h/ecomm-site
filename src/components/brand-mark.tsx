/**
 * The Saar mark: two linked bangles. Drawn in the theme's accent colour (bronze on light,
 * soft gold on dark). Where the bangles cross, a thin page-coloured gap makes them look linked.
 * The full-colour app icon (emerald + gold) lives in src/app/icon.svg, favicon.ico, apple-icon.png.
 */
export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="60 116 392 280" aria-hidden focusable="false" className={`text-accent ${className}`}>
      <circle cx="202.00" cy="256" r="116" fill="none" stroke="currentColor" strokeWidth="26"/>
      <circle cx="310.00" cy="256" r="116" fill="none" stroke="currentColor" strokeWidth="26"/>
      <path d="M228.34 173.61 A116 116 0 0 1 288.38 142.03" fill="none" stroke="var(--paper)" strokeWidth="49"/><path d="M228.34 173.61 A116 116 0 0 1 288.38 142.03" fill="none" stroke="currentColor" strokeWidth="26"/>
      <path d="M283.66 338.39 A116 116 0 0 1 223.62 369.97" fill="none" stroke="var(--paper)" strokeWidth="49"/><path d="M283.66 338.39 A116 116 0 0 1 223.62 369.97" fill="none" stroke="currentColor" strokeWidth="26"/>
    </svg>
  );
}
