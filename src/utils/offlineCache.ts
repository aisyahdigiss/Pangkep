export interface CacheEnvelope<T> {
  savedAt: number;
  data: T;
}

export const OFFLINE_BANNER_TEXT =
  "Mode Offline — Menampilkan data tersimpan terakhir";

export const WILAYAH_DISTRICTS_CACHE_KEY =
  "explorepangkep.cache.wilayah.districts.73.10";

export function wilayahVillagesCacheKey(code: string): string {
  return `explorepangkep.cache.wilayah.villages.${code}`;
}

export const WEATHER_CACHE_KEY = "explorepangkep.cache.weather.perairan-pangkep.v1";

export const SHIP_SCHEDULES_CACHE_KEY = "explorepangkep.cache.ship-schedules.v1";

export function readCache<T>(key: string): CacheEnvelope<T> | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T> | null;
    if (!parsed || typeof parsed !== "object" || !("data" in parsed)) return null;
    return {
      savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : Date.now(),
      data: parsed.data,
    };
  } catch {
    return null;
  }
}

export function writeCache<T>(key: string, data: T): number {
  const savedAt = Date.now();
  try {
    localStorage.setItem(key, JSON.stringify({ savedAt, data }));
  } catch {
    // Storage can be full or blocked; in-memory/Service Worker cache still works.
  }
  return savedAt;
}

export function formatCacheTime(savedAt: number | null | undefined): string {
  if (!savedAt) return "-";
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) return "-";
  try {
    return date.toLocaleString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return date.toISOString();
  }
}
