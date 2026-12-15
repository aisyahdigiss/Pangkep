/**
 * Cuaca laut real-time Pangkep & Kepulauan Spermonde via Open-Meteo.
 *
 * Lima titik perairan dapat dipilih pengguna. Setiap titik mengambil data
 * Marine API (gelombang) + Weather API (suhu, angin knot, kode cuaca WMO)
 * secara paralel dengan timeout 8 detik. Hasil sukses disimpan di
 * localStorage per titik; bila jaringan gagal/terputus, data terakhir
 * titik itu ditampilkan (fromCache) agar UI tidak pernah kosong.
 */

export interface SeaPoint {
  id: string;
  label: string;
  shortLabel: string;
  lat: number;
  lng: number;
  note: string;
}

export const SEA_POINTS: SeaPoint[] = [
  {
    id: "dekat-maccini-baji",
    label: "Pulau Dekat & Maccini Baji",
    shortLabel: "Pulau Dekat",
    lat: -4.8,
    lng: 119.45,
    note: "Cambang-Cambang, Saugi, Salemo, Sabangko",
  },
  {
    id: "panambungan",
    label: "Panambungan & Spermonde",
    shortLabel: "Panambungan",
    lat: -4.83,
    lng: 119.35,
    note: "Perairan Maccini Baji & Spermonde tengah",
  },
  {
    id: "kapoposang",
    label: "Pulau Kapoposang",
    shortLabel: "Kapoposang",
    lat: -4.69,
    lng: 118.96,
    note: "Taman Wisata Perairan Kapoposang",
  },
  {
    id: "tangaya-sabalana",
    label: "Kep. Tangaya / Sabalana",
    shortLabel: "Tangaya",
    lat: -6.75,
    lng: 118.85,
    note: "Sapuka, Sabalana & pulau terluar barat",
  },
  {
    id: "kalmas",
    label: "Kep. Kalmas",
    shortLabel: "Kalmas",
    lat: -5.05,
    lng: 117.15,
    note: "Kalukalukuang, Doang-Doangang Caddi, Kapoposang Bali",
  },
];

export const DEFAULT_SEA_POINT_ID = "panambungan";

export interface HourlyPoint {
  time: string;
  hour: number;
  label: string;
  waveM: number | null;
  tempC: number | null;
  weatherCode: number | null;
}

export interface MarineWeather {
  pointId: string;
  pointLabel: string;
  lat: number;
  lng: number;
  temperatureC: number | null;
  weatherCode: number | null;
  /** Angin dalam knot (wind_speed_unit=kn dari Open-Meteo). */
  windSpeedKn: number | null;
  windDirectionDeg: number | null;
  waveHeightM: number | null;
  waveDirectionDeg: number | null;
  wavePeriodS: number | null;
  hourly: HourlyPoint[];
  fetchedAtWita: string;
  fetchedAtMs: number;
  /** true bila data berasal dari cache lokal (offline/gagal fetch). */
  fromCache: boolean;
}

export type WaveSafetyLevel = "aman" | "waspada" | "tinggi";

export interface WaveSafety {
  level: WaveSafetyLevel;
  label: string;
  short: string;
  advice: string;
}

export function waveSafety(heightM: number | null): WaveSafety | null {
  if (heightM === null || !Number.isFinite(heightM)) return null;
  if (heightM < 0.75) {
    return {
      level: "aman",
      label: "Aman untuk Pelayaran",
      short: "Aman",
      advice: "Gelombang tenang. Aman untuk perahu rakyat, perahu wisata, dan speedboat.",
    };
  }
  if (heightM <= 1.5) {
    return {
      level: "waspada",
      label: "Waspada — Gelombang Sedang",
      short: "Waspada",
      advice:
        "Gelombang sedang. Hati-hati untuk perahu kecil, gunakan pelampung, dan ikuti arahan nakhoda/petugas dermaga.",
    };
  }
  return {
    level: "tinggi",
    label: "Gelombang Tinggi — Tunda Penyeberangan",
    short: "Gelombang Tinggi",
    advice:
      "Gelombang tinggi. Tunda penyeberangan ke pulau jauh dan pulau terluar sampai kondisi membaik.",
  };
}

const TIMEOUT_MS = 8000;
const memoryCache = new Map<string, MarineWeather>();

function cacheKey(pointId: string): string {
  return `explorepangkep.marine-weather.v2.${pointId}`;
}

export function getSeaPoint(pointId?: string | null): SeaPoint {
  return SEA_POINTS.find((p) => p.id === pointId) ?? SEA_POINTS[2];
}

function marineUrl(point: SeaPoint): string {
  return `https://marine-api.open-meteo.com/v1/marine?latitude=${point.lat}&longitude=${point.lng}&current=wave_height,wave_direction,wave_period&hourly=wave_height&forecast_days=1&timezone=Asia%2FMakassar`;
}

function forecastUrl(point: SeaPoint): string {
  return `https://api.open-meteo.com/v1/forecast?latitude=${point.lat}&longitude=${point.lng}&current=temperature_2m,wind_speed_10m,wind_direction_10m,weather_code&hourly=temperature_2m,weather_code&wind_speed_unit=kn&forecast_days=1&timezone=Asia%2FMakassar`;
}

/** Jam & tanggal WITA (Asia/Makassar) lengkap dengan detik, untuk HUD live. */
export function formatWitaClock(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Makassar",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(date);
  } catch {
    return date.toLocaleString("id-ID");
  }
}

/** Bagian jam/menit WITA sekarang untuk perhitungan status kapal. */
export function witaNowParts(date: Date = new Date()): { hour: number; minute: number } {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Makassar",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(date);
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return { hour: Number.isFinite(hour) ? hour : 0, minute: Number.isFinite(minute) ? minute : 0 };
  } catch {
    return { hour: date.getHours(), minute: date.getMinutes() };
  }
}

function nowWitaShort(): string {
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

function readCache(pointId: string): MarineWeather | null {
  try {
    const raw = localStorage.getItem(cacheKey(pointId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MarineWeather;
    if (!parsed || typeof parsed !== "object" || parsed.pointId !== pointId) return null;
    return { ...parsed, fromCache: true };
  } catch {
    return null;
  }
}

function writeCache(data: MarineWeather): void {
  memoryCache.set(data.pointId, data);
  try {
    localStorage.setItem(cacheKey(data.pointId), JSON.stringify({ ...data, fromCache: false }));
  } catch {
    // Penyimpanan penuh/diblokir — hasil di memori tetap tampil.
  }
}

async function fetchJson(url: string): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

function num(obj: unknown, key: string): number | null {
  if (!obj || typeof obj !== "object") return null;
  const v = (obj as Record<string, unknown>)[key];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function numArray(obj: unknown, key: string): Array<number | null> {
  if (!obj || typeof obj !== "object") return [];
  const v = (obj as Record<string, unknown>)[key];
  if (!Array.isArray(v)) return [];
  return v.map((x) => (typeof x === "number" && Number.isFinite(x) ? x : null));
}

function strArray(obj: unknown, key: string): string[] {
  if (!obj || typeof obj !== "object") return [];
  const v = (obj as Record<string, unknown>)[key];
  if (!Array.isArray(v)) return [];
  return v.map((x) => (typeof x === "string" ? x : ""));
}

export async function getMarineWeather(
  pointId: string = DEFAULT_SEA_POINT_ID,
  options?: { forceRefresh?: boolean }
): Promise<MarineWeather | null> {
  const point = getSeaPoint(pointId);

  if (!options?.forceRefresh) {
    const mem = memoryCache.get(point.id);
    if (mem) return mem;
  }

  try {
    const [forecast, marine] = await Promise.allSettled([
      fetchJson(forecastUrl(point)),
      fetchJson(marineUrl(point)),
    ]);

    const fc = forecast.status === "fulfilled" ? forecast.value : null;
    const mc = marine.status === "fulfilled" ? marine.value : null;
    if (!fc && !mc) throw new Error("Open-Meteo tidak merespons");

    // Gabungkan data per jam dari dua API berdasarkan stempel waktu.
    const marineTimes = strArray(mc?.hourly, "time");
    const marineWaves = numArray(mc?.hourly, "wave_height");
    const fcTimes = strArray(fc?.hourly, "time");
    const fcTemps = numArray(fc?.hourly, "temperature_2m");
    const fcCodes = numArray(fc?.hourly, "weather_code");
    const fcTempByTime = new Map<string, { temp: number | null; code: number | null }>();
    fcTimes.forEach((t, i) => {
      fcTempByTime.set(t, { temp: fcTemps[i] ?? null, code: fcCodes[i] ?? null });
    });

    const hourly: HourlyPoint[] = marineTimes.map((time, i) => {
      const hour = Number(time.slice(11, 13));
      const extra = fcTempByTime.get(time);
      return {
        time,
        hour: Number.isFinite(hour) ? hour : 0,
        label: time.slice(11, 16),
        waveM: marineWaves[i] ?? null,
        tempC: extra?.temp ?? null,
        weatherCode: extra?.code ?? null,
      };
    });

    const data: MarineWeather = {
      pointId: point.id,
      pointLabel: point.label,
      lat: point.lat,
      lng: point.lng,
      temperatureC: num(fc?.current, "temperature_2m"),
      weatherCode: num(fc?.current, "weather_code"),
      windSpeedKn: num(fc?.current, "wind_speed_10m"),
      windDirectionDeg: num(fc?.current, "wind_direction_10m"),
      waveHeightM: num(mc?.current, "wave_height"),
      waveDirectionDeg: num(mc?.current, "wave_direction"),
      wavePeriodS: num(mc?.current, "wave_period"),
      hourly,
      fetchedAtWita: nowWitaShort(),
      fetchedAtMs: Date.now(),
      fromCache: false,
    };
    writeCache(data);
    return data;
  } catch {
    return readCache(point.id) ?? memoryCache.get(point.id) ?? null;
  }
}

/** Label cuaca Bahasa Indonesia dari kode cuaca WMO Open-Meteo. */
export function weatherLabel(code: number | null): string {
  if (code === null) return "Tidak diketahui";
  if (code === 0) return "Cerah";
  if (code === 1) return "Cerah Berawan";
  if (code === 2) return "Berawan Sebagian";
  if (code === 3) return "Mendung";
  if (code === 45 || code === 48) return "Berkabut";
  if (code >= 51 && code <= 57) return "Gerimis";
  if (code >= 61 && code <= 67) return "Hujan";
  if (code >= 71 && code <= 77) return "Hujan Salju";
  if (code >= 80 && code <= 82) return "Hujan Lokal";
  if (code >= 85 && code <= 86) return "Hujan Salju Lokal";
  if (code >= 95) return "Badai Petir";
  return "Berawan";
}

export function windDirectionLabel(deg: number | null): string {
  if (deg === null) return "-";
  const dirs = ["Utara", "Timur Laut", "Timur", "Tenggara", "Selatan", "Barat Daya", "Barat", "Barat Laut"];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

/** Nama periode harian dari jam (untuk ringkasan Pagi/Siang/Sore). */
export function dayPeriodLabel(hour: number): "Pagi" | "Siang" | "Sore" | "Malam" {
  if (hour >= 5 && hour < 11) return "Pagi";
  if (hour >= 11 && hour < 15) return "Siang";
  if (hour >= 15 && hour < 19) return "Sore";
  return "Malam";
}
