import { useEffect, useState } from "react";
import type { Lang } from "../types";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "motive_install_dismissed";

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafari(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/i.test(ua);
  const nonSafari = /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return ios && !nonSafari;
}

/**
 * Compact mobile PWA install banner:
 * - Android Chrome / Edge: triggers native `beforeinstallprompt` install sheet.
 * - iOS Safari: shows crisp 1-line "Share -> Add to Home Screen" tip.
 * Hidden automatically when already running as an installed app or dismissed.
 */
export function InstallBanner({ lang }: { lang: Lang }) {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosTip, setIosTip] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (isStandaloneMode() || dismissed) return;
    if (isIosSafari()) setIosTip(true);

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferred(null);
      setIosTip(false);
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [dismissed]);

  if (dismissed || isStandaloneMode() || (!deferred && !iosTip)) {
    return null;
  }

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* ignore storage errors */
    }
  };

  const installNow = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const res = await deferred.userChoice;
    if (res.outcome === "accepted") {
      setDeferred(null);
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-moss/25 bg-mossSoft/70 px-4 py-3 text-xs">
      <div className="min-w-0">
        <p className="font-bold text-ink">
          {lang === "ml" ? "ഫോണിൽ ആപ്പ് ആയി ഇൻസ്റ്റാൾ ചെയ്യുക" : "Install Motive on your phone"}
        </p>
        <p className="mt-0.5 leading-snug text-slate">
          {deferred
            ? lang === "ml"
              ? "ഹോം സ്ക്രീനിൽ ചേർത്താൽ ഫുൾ-സ്ക്രീനായും ഓഫ്‌ലൈനായും പ്രവർത്തിക്കും."
              : "Add to Home Screen for full-screen guided rehab & offline sessions."
            : lang === "ml"
            ? "Safari-ൽ താഴെയുള്ള Share ബട്ടൺ അമർത്തി 'Add to Home Screen' തിരഞ്ഞെടുക്കൂ."
            : "In Safari, tap Share then 'Add to Home Screen' for full-screen use."}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {deferred && (
          <button
            type="button"
            onClick={() => void installNow()}
            className="rounded-lg bg-moss px-3 py-1.5 text-xs font-bold text-white"
          >
            {lang === "ml" ? "ഇൻസ്റ്റാൾ" : "Install"}
          </button>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label={lang === "ml" ? "അടയ്ക്കുക" : "Dismiss install tip"}
          className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-slate"
        >
          {lang === "ml" ? "വേണ്ട" : "Hide"}
        </button>
      </div>
    </div>
  );
}
