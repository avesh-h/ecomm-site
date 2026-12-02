/**
 * Shows a price like "₹2,899" in the big serif style, with the ₹ sign in the body font.
 * Why: the serif font's basic file has no ₹, so the browser would download an extra 33 KB font
 * file just for that one character — slow on mobile data. The body font's ₹ is tiny and shared.
 */
export function PriceText({ text }: { text: string }) {
  if (!text.startsWith("₹")) return <>{text}</>;
  return (
    <>
      <span className="font-sans text-[0.78em] font-light">₹</span>
      {text.slice(1)}
    </>
  );
}
