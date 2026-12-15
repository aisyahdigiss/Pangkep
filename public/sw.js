/* ExplorePangkep service worker — Vercel-safe, network-first.
 *
 * - Navigations & HTML: network-first (fresh deploys are never blocked by
 *   a stale cache). Falls back to the last cached page only when offline
 *   so the app shell still opens; error pages are never cached.
 * - /api/* requests: network-only, never cached (data always fresh).
 * - Static hashed assets (js/css/images/fonts): cache-first with
 *   background refresh, scoped to successful (HTTP 200) responses only.
 * - A version bump of CACHE_VERSION purges previous caches on activate.
 */
const CACHE_VERSION = "explorepangkep-v2";
const STATIC_CACHE = CACHE_VERSION + "-static";
const SHELL_CACHE = CACHE_VERSION + "-shell";

const PRECACHE_URLS = ["/", "/index.html", "/manifest.json", "/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await cache.addAll(PRECACHE_URLS);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k !== STATIC_CACHE && k !== SHELL_CACHE)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

function isCacheableStatic(request) {
  const url = new URL(request.url);
  return (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/assets/") ||
      url.pathname.startsWith("/src/assets/") ||
      /\.(js|css|png|jpg|jpeg|webp|svg|woff2?)$/.test(url.pathname))
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // API: network-only, never cached.
  if (url.pathname.startsWith("/api/")) return;

  // Navigations (HTML): network-first, cached shell only as offline fallback.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          if (fresh.ok) {
            const cache = await caches.open(SHELL_CACHE);
            cache.put("/index.html", fresh.clone());
          }
          return fresh;
        } catch {
          const cache = await caches.open(SHELL_CACHE);
          const fallback = await cache.match("/index.html");
          if (fallback) return fallback;
          throw new Error("offline");
        }
      })()
    );
    return;
  }

  // Static assets: cache-first, refresh in background, only cache 200s.
  if (isCacheableStatic(request)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE);
        const cached = await cache.match(request);
        const network = fetch(request)
          .then((res) => {
            if (res.ok) cache.put(request, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || network;
      })()
    );
  }
});
