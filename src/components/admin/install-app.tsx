"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * "Install app" in the admin menu (D41): installs the separate "Saar Admin" app.
 * - Android / desktop Chrome & Edge: opens the browser's own install prompt.
 * - iPhone / iPad (no prompt exists there): shows the two taps to do in Safari.
 * - Hidden when already running as the installed app, or when the browser can't install.
 */
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const noop = () => () => {};
const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
// iPadOS reports itself as a Mac, so also check for touch.
const isApple = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

export function InstallAdminApp() {
  const installed = useSyncExternalStore(noop, isInstalled, () => true);
  const apple = useSyncExternalStore(noop, isApple, () => false);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as InstallPrompt); };
    const onInstalled = () => setPrompt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || (!prompt && !apple)) return null;

  return (
    <div className="w-full">
      <button
        type="button"
        aria-expanded={prompt ? undefined : help}
        onClick={async () => {
          if (!prompt) return setHelp((h) => !h);
          await prompt.prompt();
          await prompt.userChoice;
          setPrompt(null); // a prompt can only be used once
        }}
        className="eyebrow link-quiet cursor-pointer text-[10px]"
      >
        Install app
      </button>
      {help && (
        <p className="mt-2 whitespace-normal text-xs leading-relaxed text-ink-soft">
          In Safari, tap <strong className="font-medium">Share</strong> (the square with an arrow), then{" "}
          <strong className="font-medium">Add to Home Screen</strong>. It opens straight to the admin.
        </p>
      )}
    </div>
  );
}
