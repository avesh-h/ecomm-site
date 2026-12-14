import { Footer } from "@/components/store/footer";
import { Header } from "@/components/store/header";
import { RevealObserver } from "@/components/store/reveal-observer";
import { ThemeScript } from "@/components/theme-script";
import { PreloadResources } from "@/components/store/preload-resources";
import { RegisterServiceWorker } from "@/components/store/pwa";

export default function StoreLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <ThemeScript />
      <PreloadResources />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-paper focus:p-3">
        Skip to content
      </a>
      <Header />
      <main id="main" className="settle">{children}</main>
      <Footer />
      <RevealObserver />
      <RegisterServiceWorker />
    </>
  );
}
