import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import {
  runSarvamStt,
  runSarvamTts,
  runVoiceAgent,
  type VoiceAgentRequest,
  type VoiceLang,
} from "./api/_sarvam";

interface IncomingReqLike {
  url?: string;
  method?: string;
  on?: (event: string, listener: (chunk?: unknown) => void) => void;
  destroy?: () => void;
}

class PayloadTooLargeError extends Error {}

const MAX_LOCAL_API_BYTES = 10 * 1024 * 1024;

interface ServerResLike {
  statusCode: number;
  setHeader: (k: string, v: string) => void;
  end: (body: string) => void;
}

function readJsonBody(req: IncomingReqLike): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    if (!req.on) {
      resolve({});
      return;
    }
    const decoder = new TextDecoder();
    let totalBytes = 0;
    let raw = "";
    let settled = false;
    req.on("data", (c: unknown) => {
      if (settled) return;
      const chunkBytes =
        typeof c === "string" ? c.length : c instanceof Uint8Array ? c.byteLength : 0;
      totalBytes += chunkBytes;
      if (totalBytes > MAX_LOCAL_API_BYTES) {
        settled = true;
        req.destroy?.();
        reject(new PayloadTooLargeError("Request body exceeds 10 MB limit."));
        return;
      }
      if (typeof c === "string") raw += c;
      else if (c instanceof Uint8Array) raw += decoder.decode(c, { stream: true });
    });
    req.on("end", () => {
      if (settled) return;
      raw += decoder.decode();
      try {
        settled = true;
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch (err) {
        settled = true;
        reject(err);
      }
    });
    req.on("error", (err: unknown) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

/**
 * Serves /api/voice-agent, /api/sarvam-tts, and /api/sarvam-stt directly inside
 * `vite dev` and `vite preview` using SARVAM_API_KEY from `.env` (never exposed
 * to client bundles). On Vercel, `api/*.ts` Serverless Functions handle the same paths.
 */
function sarvamLocalApiPlugin(getApiKey: () => string): Plugin {
  const attachMiddleware = (middlewares: {
    use: (fn: (req: unknown, res: unknown, next: () => void) => void) => void;
  }) => {
    middlewares.use(async (rawReq: unknown, rawRes: unknown, next: () => void) => {
      const req = rawReq as IncomingReqLike;
      const res = rawRes as ServerResLike;
      const path = (req.url || "").split("?")[0];
      if (
        path !== "/api/voice-agent" &&
        path !== "/api/sarvam-tts" &&
        path !== "/api/sarvam-stt"
      ) {
        next();
        return;
      }

      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");

      if (req.method !== "POST") {
        res.statusCode = 405;
        res.end(JSON.stringify({ error: "Method not allowed" }));
        return;
      }

      try {
        const body = await readJsonBody(req);
        const apiKey = getApiKey();
        const out =
          path === "/api/voice-agent"
            ? await runVoiceAgent(body as unknown as VoiceAgentRequest, apiKey)
            : path === "/api/sarvam-tts"
            ? await runSarvamTts(
                body as { text: string; lang?: VoiceLang },
                apiKey
              )
            : await runSarvamStt(
                body as {
                  audioBase64: string;
                  mimeType?: string;
                  lang?: VoiceLang;
                },
                apiKey
              );
        res.statusCode = out.status;
        res.end(JSON.stringify(out.data));
      } catch (err) {
        res.statusCode = err instanceof PayloadTooLargeError ? 413 : 500;
        res.end(
          JSON.stringify({
            error: err instanceof Error ? err.message : "Local API error",
          })
        );
      }
    });
  };

  return {
    name: "motive-sarvam-local-api",
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}

// HTTPS is required for camera access. For phone testing use the Manus
// forwarding URL, which terminates TLS for you, or run `vite --host` behind
// any https tunnel.
export default defineConfig(({ mode }) => {
  const proc = (globalThis as unknown as {
    process?: { cwd: () => string; env: Record<string, string | undefined> };
  }).process;
  const env = loadEnv(mode, proc?.cwd() ?? ".", "");
  const getApiKey = () => env.SARVAM_API_KEY || proc?.env?.SARVAM_API_KEY || "";

  return {
    plugins: [
      react(),
      sarvamLocalApiPlugin(getApiKey),
      VitePWA({
        registerType: "autoUpdate",
        manifest: false, // public/manifest.webmanifest is hand-written
        workbox: {
          // Precache only the lightweight app shell so the SW installs rapidly on mobile
          // networks; the 3D model and MediaPipe binaries cache on first use / idle warm-up.
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ["**/*.{js,css,html,svg,png,webmanifest,woff2}"],
          globIgnores: ["**/mediapipe/**"],
          navigateFallback: "/index.html",
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: /\/mediapipe\/.*/i,
              handler: "CacheFirst",
              options: {
                cacheName: "motive-mediapipe-v1",
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 90 },
              },
            },
            {
              urlPattern: /\/models\/.*\.glb$/i,
              handler: "CacheFirst",
              options: {
                cacheName: "motive-3d-models-v5",
                expiration: { maxEntries: 2, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
            {
              urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/npm\/@mediapipe\/.*/i,
              handler: "CacheFirst",
              options: {
                cacheName: "mediapipe-wasm",
                expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 60 },
              },
            },
            {
              urlPattern: /^https:\/\/storage\.googleapis\.com\/mediapipe-models\/.*/i,
              handler: "CacheFirst",
              options: {
                cacheName: "mediapipe-models",
                expiration: { maxEntries: 6, maxAgeSeconds: 60 * 60 * 24 * 60 },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
              handler: "CacheFirst",
              options: {
                cacheName: "fonts",
                expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
              },
            },
          ],
        },
      }),
    ],
    // Camera access needs HTTPS; on a phone we reach the dev server through a
    // tunnel (Manus forwarding URL, Cloudflare tunnel, etc.), so that host has
    // to be allowed explicitly.
    server: {
      host: true,
      port: 5173,
      allowedHosts: [".manus.computer", ".trycloudflare.com", ".ngrok-free.app"],
    },
    preview: { host: true, port: 4173, allowedHosts: true },
    optimizeDeps: { exclude: ["@mediapipe/tasks-vision"] },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            three: ["three", "@react-three/fiber"],
            charts: ["recharts"],
            pdf: ["jspdf"],
          },
        },
      },
    },
  };
});
