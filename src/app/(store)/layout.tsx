import { Footer } from "@/components/store/footer";
import { Header } from "@/components/store/header";
import { RevealObserver } from "@/components/store/reveal-observer";
import { ThemeScript } from "@/components/theme-script";

export default function StoreLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <ThemeScript />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-paper focus:p-3">
        Skip to content
      </a>
      <Header />
      <main id="main" className="settle">{children}</main>
      <Footer />
      <RevealObserver />
    </>
  );
}
