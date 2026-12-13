function supportsWasmSimd(): boolean {
  try {
    return (
      typeof WebAssembly === "object" &&
      typeof WebAssembly.validate === "function" &&
      WebAssembly.validate(
        new Uint8Array([
          0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0,
          10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
        ])
      )
    );
  } catch {
    return false;
  }
}

async function waitForControllingSw(): Promise<boolean> {
  if (!("serviceWorker" in navigator)) return false;
  try {
    await navigator.serviceWorker.ready;
  } catch {
    return false;
  }
  if (navigator.serviceWorker.controller) return true;

  return new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => {
      navigator.serviceWorker.removeEventListener("controllerchange", onChange);
      resolve(Boolean(navigator.serviceWorker.controller));
    }, 5000);
    const onChange = () => {
      clearTimeout(timer);
      navigator.serviceWorker.removeEventListener("controllerchange", onChange);
      resolve(true);
    };
    navigator.serviceWorker.addEventListener("controllerchange", onChange);
  });
}

async function warmAssets(): Promise<void> {
  if (!navigator.onLine || !("caches" in window)) return;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  if (!(await waitForControllingSw())) return;

  const wasmBase = supportsWasmSimd()
    ? "/mediapipe/wasm/vision_wasm_internal"
    : "/mediapipe/wasm/vision_wasm_nosimd_internal";

  const urls = [
    "/models/ecorche-hd-rigged.glb",
    "/mediapipe/pose_landmarker_lite.task",
    `${wasmBase}.js`,
    `${wasmBase}.wasm`,
  ];

  for (const url of urls) {
    if (!navigator.onLine) break;
    try {
      if (await caches.match(url)) continue;
      const res = await fetch(url);
      if (res.ok) await res.arrayBuffer();
    } catch {
      /* ignore transient background cache warm-up failure */
    }
  }
}

/**
 * Quietly warms large 3D/MediaPipe assets into Workbox CacheFirst caches after
 * initial load so the lightweight SW installs fast without delaying PWA installability.
 */
export function scheduleOfflineWarmup(): void {
  const isProd = Boolean(
    (import.meta as ImportMeta & { env?: { PROD?: boolean } }).env?.PROD
  );
  if (!isProd || typeof window === "undefined") return;
  const start = () => {
    const idle = (window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void;
    }).requestIdleCallback;
    if (idle) {
      idle(() => {
        void warmAssets();
      }, { timeout: 5000 });
    } else {
      setTimeout(() => {
        void warmAssets();
      }, 3000);
    }
  };

  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
}
