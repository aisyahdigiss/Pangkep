import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// PWA: register the service worker (production only, never in dev where HMR
// would fight the cache). The worker is network-first for navigations so a
// fresh Vercel deploy is never blocked by a stale cache.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Registration failure must never break the app.
    });
  });
}

createRoot(document.getElementById("root")!).render(<App />);
