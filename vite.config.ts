import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// HTTPS is required for camera access. For phone testing use the Manus
// forwarding URL, which terminates TLS for you, or run `vite --host` behind
// any https tunnel.
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg", "icons/*.png"],
      manifest: false, // public/manifest.webmanifest is hand-written
      workbox: {
        // The app shell, 3D model, icons, and bundled MediaPipe WASM/model so a
        // deployed HTTPS link works fully offline on mobile after first open.
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 15 * 1024 * 1024,
        globPatterns: ["**/*.{js,css,html,svg,png,webmanifest,woff2,glb,wasm,task}"],
        globIgnores: ["**/vision_wasm_nosimd_*"],
        navigateFallback: "/index.html",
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
});
