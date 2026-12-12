import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

// Purge legacy cached low-poly 3D model bundles and reload cleanly once a fresh SW activates
if ("caches" in window) {
  void caches.delete("motive-3d-models").catch(() => {});
  void caches.delete("motive-3d-models-v4").catch(() => {});
}
if ("serviceWorker" in navigator) {
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  });
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
