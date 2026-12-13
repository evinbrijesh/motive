export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Listener = (prompt: BeforeInstallPromptEvent | null) => void;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let initialized = false;
const listeners = new Set<Listener>();

function notify() {
  for (const fn of listeners) fn(deferredPrompt);
}

/**
 * Registers `beforeinstallprompt` / `appinstalled` listeners once at startup so
 * the native Android install prompt is never missed during async DB bootstrap.
 */
export function initPwaInstallCapture(): void {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notify();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    notify();
  });
}

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  return deferredPrompt;
}

export function subscribeInstallPrompt(fn: Listener): () => void {
  listeners.add(fn);
  fn(deferredPrompt);
  return () => {
    listeners.delete(fn);
  };
}

export async function triggerInstallPrompt(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const promptEvent = deferredPrompt;
  if (!promptEvent) return "unavailable";
  try {
    await promptEvent.prompt();
    const res = await promptEvent.userChoice;
    return res.outcome;
  } finally {
    // Chrome permits only one prompt() call per BeforeInstallPromptEvent
    deferredPrompt = null;
    notify();
  }
}

initPwaInstallCapture();
