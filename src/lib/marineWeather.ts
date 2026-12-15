/**
 * Marine weather for Pangkep waters (-4.83, 119.35) via Open-Meteo.
 *
 * Strategy: fetch forecast + marine in parallel with a 5s timeout each.
 * On success the result is cached in localStorage together with a WITA
 * (Asia/Makassar) timestamp. On any failure (offline, timeout, CORS is
 * not an issue for Open-Meteo but handled anyway) the last cached result
 * is returned so the UI never breaks.
 */

export interface MarineWeather {
  temperatureC: number | null;
  weatherCode: number | null;
  windSpeedKmh: number | null;
  windDirectionDeg: number | null;
  waveHeightM: number | null;
  waveDirectionDeg: number | null;
  wavePeriodS: number | null;
  fetchedAtWita: string;
  /** true when served from the local cache instead of a fresh fetch. */
  fromCache: boolean;
}

const CACHE_KEY = "explorepangkep.marine-weather.v1";
const TIMEOUT_MS = 5000;
const LAT = -4.83;
const LNG = 119.35;

const FORECAST_URL = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LNG}&current=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m&timezone=Asia%2FMakassar`;
const MARINE_URL = `https://marine-api.open-meteo.com/v1/marine?latitude=${LAT}&longitude=${LNG}&current=wave_height,wave_direction,wave_period,wind_wave_height&timezone=Asia%2FMakassar`;

function nowWita(): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Makassar",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString();
  }
}

function readCache(): MarineWeather | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MarineWeather;
    if (typeof parsed !== "object" || parsed === null) return null;
    return { ...parsed, fromCache: true };
  } catch {
    return null;
  }
}

function writeCache(data: MarineWeather): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ ...data, fromCache: false }));
  } catch {
    // storage blocked/full — the in-memory result still renders.
  }
}

async function fetchJson(url: string): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

function num(obj: unknown, key: string): number | null {
  if (!obj || typeof obj !== "object") return null;
  const v = (obj as Record<string, unknown>)[key];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export async function getMarineWeather(): Promise<MarineWeather | null> {
  try {
    const [forecast, marine] = await Promise.allSettled([
      fetchJson(FORECAST_URL),
      fetchJson(MARINE_URL),
    ]);

    const fc = forecast.status === "fulfilled" ? forecast.value : null;
    const mc = marine.status === "fulfilled" ? marine.value : null;
    if (!fc && !mc) throw new Error("Open-Meteo tidak merespons");

    const data: MarineWeather = {
      temperatureC: num(fc?.current, "temperature_2m"),
      weatherCode: num(fc?.current, "weather_code"),
      windSpeedKmh: num(fc?.current, "wind_speed_10m"),
      windDirectionDeg: num(fc?.current, "wind_direction_10m"),
      waveHeightM: num(mc?.current, "wave_height"),
      waveDirectionDeg: num(mc?.current, "wave_direction"),
      wavePeriodS: num(mc?.current, "wave_period"),
      fetchedAtWita: nowWita(),
      fromCache: false,
    };
    writeCache(data);
    return data;
  } catch {
    return readCache();
  }
}

export function weatherLabel(code: number | null): string {
  if (code === null) return "Tidak diketahui";
  if (code === 0) return "Cerah";
  if (code >= 1 && code <= 3) return "Berawan";
  if (code === 45 || code === 48) return "Berkabut";
  if (code >= 51 && code <= 67) return "Gerimis / Hujan ringan";
  if (code >= 71 && code <= 77) return "Hujan salju ringan";
  if (code >= 80 && code <= 82) return "Hujan lokal";
  if (code >= 95) return "Badai petir";
  return "Berawan";
}

export function windDirectionLabel(deg: number | null): string {
  if (deg === null) return "-";
  const dirs = ["Utara", "Timur Laut", "Timur", "Tenggara", "Selatan", "Barat Daya", "Barat", "Barat Laut"];
  return dirs[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}
