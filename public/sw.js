/* ExplorePangkep Service Worker — Mode Offline (PWA)
 * Menyimpan app shell, aset gambar, respons API (bootstrap, wilayah.id, jadwal kapal,
 * direktori UMKM), serta hasil fetch cuaca laut Open-Meteo ke Cache Browser.
 */
const VERSION = "explorepangkep-v11";
const SHELL_CACHE = `${VERSION}-shell`;
const DATA_CACHE = `${VERSION}-data`;
const EXTERNAL_CACHE = `${VERSION}-external`;

const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/manifest.json",
  "/logo.png",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-512-maskable.png",
  "/src/assets/images/rammang_rammang_hero_1797221897340.jpg",
  "/src/assets/images/pangkep_marine_island_1797221897512.jpg",
  "/src/assets/images/pangkep_geopark_heritage_1797221896664.jpg",
  "/src/assets/images/pangkep_kuliner_sop_saudara_1797221897812.jpg",
  "/src/assets/images/pangkep_umkm_dange_craft_1797221896093.jpg",
  "/src/assets/images/pangkep_kapoposang_underwater_1797221990002.jpg",
  "/src/assets/images/pangkep_leang_lonrong_1797221990001.jpg",
  "/src/assets/images/pangkep_sunset_tambak_1797221990003.jpg",
  "/src/assets/images/marine_hero_spermonde.jpg",
  "/src/assets/images/about_hero_pangkep.jpg",
  "/src/assets/images/pulau_cambang_1.jpg",
  "/src/assets/images/pulau_cambang_2.jpg",
  "/src/assets/images/saugi_1.jpg",
  "/src/assets/images/saugi_2.jpg",
  "/src/assets/images/langkadea_1.jpg",
  "/src/assets/images/langkadea_2.jpg",
  "/src/assets/images/kapoposang_1.jpg",
  "/src/assets/images/kapoposang_2.jpg",
];

const OFFLINE_DATA_URLS = [
  "/api/bootstrap",
  "/api/umkm",
  "/api/ship-schedules",
  "/api/wilayah/districts/73.10",
];

const WEATHER_HOSTS = [
  "marine-api.open-meteo.com",
  "api.open-meteo.com",
];

async function putInCache(cacheName, request, response) {
  if (!response || !response.ok) return;
  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response.clone());
  } catch {
    // Cache penuh atau respons tidak bisa disalin — abaikan.
  }
}

async function cacheFirst(request, cacheName = SHELL_CACHE) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  await putInCache(cacheName, request, response);
  return response;
}

async function networkFirst(request, cacheName) {
  try {
    const response = await fetch(request);
    await putInCache(cacheName, request, response);
    return response;
  } catch (err) {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(request);
    if (cached) return cached;
    throw err;
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      putInCache(cacheName, request, response);
      return response;
    })
    .catch(() => null);
  if (cached) return cached;
  const fresh = await network;
  if (fresh) return fresh;
  throw new Error("Offline dan tidak ada cache.");
}

async function warmOfflineData() {
  // 1. Data utama: wisata, UMKM, jadwal kapal, kecamatan.
  await Promise.allSettled(
    OFFLINE_DATA_URLS.map(async (url) => {
      const response = await fetch(url);
      await putInCache(DATA_CACHE, url, response);
    })
  );

  // 2. Semua desa & kelurahan untuk 13 kecamatan Pangkep.
  try {
    const districtsResponse = await fetch("/api/wilayah/districts/73.10");
    await putInCache(DATA_CACHE, "/api/wilayah/districts/73.10", districtsResponse);
    if (districtsResponse.ok) {
      const payload = await districtsResponse.clone().json();
      const codes = Array.isArray(payload?.data)
        ? payload.data.map((d) => d.code).filter(Boolean)
        : [];
      await Promise.allSettled(
        codes.map(async (code) => {
          const url = `/api/wilayah/villages/${encodeURIComponent(code)}`;
          const response = await fetch(url);
          await putInCache(DATA_CACHE, url, response);
        })
      );
    }
  } catch {
    // Data wilayah akan di-cache saat dibuka pertama kali.
  }

  // 3. Cuaca laut real-time terakhir: kelima titik perairan (Marine + Weather API).
  const seaCoords = [
    [-4.8, 119.45],
    [-4.83, 119.35],
    [-4.69, 118.96],
    [-6.75, 118.85],
    [-5.05, 117.15],
  ];
  const weatherUrls = seaCoords.flatMap(([lat, lng]) => [
    `https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lng}&current=wave_height,wave_direction,wave_period&hourly=wave_height&forecast_days=1&timezone=Asia%2FMakassar`,
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,wind_speed_10m,wind_direction_10m,weather_code&hourly=temperature_2m,weather_code&wind_speed_unit=kn&forecast_days=1&timezone=Asia%2FMakassar`,
  ]);
  await Promise.allSettled(
    weatherUrls.map(async (url) => {
      const response = await fetch(url);
      await putInCache(EXTERNAL_CACHE, url, response);
    })
  );
}

async function precacheAppShell() {
  const cache = await caches.open(SHELL_CACHE);
  const urls = new Set(PRECACHE_URLS);

  // Ambil index.html terbaru lalu ikut simpan seluruh bundle JS/CSS ber-hash
  // yang direferensikan, agar kunjungan pertama sudah bisa dibuka offline.
  try {
    const response = await fetch("/", { cache: "reload" });
    if (response.ok) {
      const html = await response.clone().text();
      await cache.put("/", response.clone());
      await cache.put("/index.html", response.clone());
      const assetMatches = html.match(/\/assets\/[A-Za-z0-9._-]+/g) || [];
      for (const assetUrl of assetMatches) urls.add(assetUrl);
    }
  } catch {
    // Bila gagal, aset akan di-cache saat kunjungan online berikutnya.
  }

  await Promise.allSettled(
    Array.from(urls).map(async (url) => {
      try {
        const existing = await cache.match(url);
        if (existing && !url.startsWith("/assets/")) return;
        const response = await fetch(url, { cache: "reload" });
        if (response.ok) await cache.put(url, response);
      } catch {
        // Lewati aset yang gagal diambil saat pemasangan.
      }
    })
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      await precacheAppShell();
      await warmOfflineData();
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
          .filter((key) => key.startsWith("explorepangkep-") && !key.startsWith(VERSION))
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return;
  if (request.headers.has("range")) return;

  // Halaman aplikasi (navigasi SPA): network-first, fallback app shell.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          await putInCache(SHELL_CACHE, "/index.html", response);
          return response;
        } catch {
          const cache = await caches.open(SHELL_CACHE);
          const cached =
            (await cache.match("/index.html")) ||
            (await cache.match("/")) ||
            (await cache.match(request));
          if (cached) return cached;
          return new Response(
            "<!doctype html><html lang=\"id\"><meta charset=\"utf-8\"><title>ExplorePangkep — Offline</title><body style=\"font-family:sans-serif;padding:2rem;text-align:center\"><h1>ExplorePangkep</h1><p>Mode Offline — buka aplikasi sekali saat online agar data tersimpan.</p></body></html>",
            { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
          );
        }
      })()
    );
    return;
  }

  // Cek koneksi harus selalu langsung ke jaringan (tidak boleh memakai cache),
  // supaya banner Mode Offline akurat.
  if (url.origin === self.location.origin && url.pathname === "/api/health") {
    event.respondWith(fetch(request));
    return;
  }

  // API aplikasi (bootstrap, wilayah, jadwal kapal, UMKM): network-first + cache.
  if (url.origin === self.location.origin && url.pathname.startsWith("/api/")) {
    event.respondWith(
      (async () => {
        try {
          return await networkFirst(request, DATA_CACHE);
        } catch {
          return new Response(
            JSON.stringify({
              error: "Mode offline — data tersimpan terakhir belum tersedia untuk permintaan ini.",
            }),
            {
              status: 503,
              headers: { "Content-Type": "application/json; charset=utf-8" },
            }
          );
        }
      })()
    );
    return;
  }

  // API cuaca laut Open-Meteo: network-first + cache eksternal.
  if (WEATHER_HOSTS.includes(url.hostname)) {
    event.respondWith(networkFirst(request, EXTERNAL_CACHE));
    return;
  }

  // Aset statis & gambar same-origin: cache-first.
  if (url.origin === self.location.origin) {
    event.respondWith(
      cacheFirst(request, SHELL_CACHE).catch(
        () => new Response("", { status: 504 })
      )
    );
    return;
  }

  // Font & aset eksternal lain: stale-while-revalidate.
  if (
    url.hostname === "fonts.googleapis.com" ||
    url.hostname === "fonts.gstatic.com"
  ) {
    event.respondWith(staleWhileRevalidate(request, EXTERNAL_CACHE));
  }
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
