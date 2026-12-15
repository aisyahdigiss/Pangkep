/**
 * Suhu live per kecamatan Pangkep dari Open-Meteo Weather API.
 *
 * Satu request batch (13 koordinat, `comma-separated` latitude/longitude)
 * dengan timeout 8 detik. Hasil disimpan di localStorage
 * (`explorepangkep.district-temp.v1`) dan dipakai sebagai fallback saat
 * jaringan gagal, agar badge suhu di kartu kecamatan tidak pernah kosong
 * tanpa keterangan.
 */

export interface DistrictCoord {
  code: string;
  lat: number;
  lng: number;
}

/**
 * Koordinat ibu kota kecamatan (kantor camat) per kode wilayah.id 73.10.
 * Sumber: titik Wikipedia/Wikidata kecamatan & listing Google Kantor Camat.
 */
export const DISTRICT_COORDS: DistrictCoord[] = [
  { code: "73.10.01", lat: -7.0906, lng: 118.1629 }, // Liukang Tangaya (Sapuka)
  { code: "73.10.02", lat: -5.193, lng: 117.6551 }, // Liukang Kalmas (Kalukalukuang)
  { code: "73.10.03", lat: -4.9447, lng: 119.3986 }, // Liukang Tupabbiring (Balang Lompo)
  { code: "73.10.04", lat: -4.839, lng: 119.5534 }, // Pangkajene (Tumampua)
  { code: "73.10.05", lat: -4.9169, lng: 119.6932 }, // Balocci (Balleangin)
  { code: "73.10.06", lat: -4.8106, lng: 119.5427 }, // Bungoro (Samalewa)
  { code: "73.10.07", lat: -4.776, lng: 119.5434 }, // Labakkang
  { code: "73.10.08", lat: -4.6995, lng: 119.5521 }, // Ma'rang (Bonto-Bonto)
  { code: "73.10.09", lat: -4.6425, lng: 119.5833 }, // Segeri
  { code: "73.10.10", lat: -4.8314, lng: 119.5745 }, // Minasate'ne
  { code: "73.10.11", lat: -4.5879, lng: 119.5985 }, // Mandalle (Tamarupa)
  { code: "73.10.12", lat: -4.8432, lng: 119.7274 }, // Tondong Tallasa (Bantimurung)
  { code: "73.10.13", lat: -4.7511, lng: 119.4319 }, // Liukang Tupabbiring Utara (Sabutung)
];

const CACHE_KEY = "explorepangkep.district-temp.v1";
const TIMEOUT_MS = 8000;

export type DistrictTempMap = Record<string, number>;

function readTempCache(): DistrictTempMap {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as DistrictTempMap;
    if (!parsed || typeof parsed !== "object") return {};
    const out: DistrictTempMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function writeTempCache(temps: DistrictTempMap): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(temps));
  } catch {
    // Penyimpanan penuh/diblokir — badge tetap tampil dari memori.
  }
}

/**
 * Ambil suhu saat ini (current.temperature_2m) untuk semua kecamatan.
 * Mengembalikan map kode kecamatan -> °C. Bila fetch gagal, memakai cache
 * terakhir; bila cache kosong, mengembalikan map kosong.
 */
export async function fetchDistrictTemps(): Promise<DistrictTempMap> {
  const lats = DISTRICT_COORDS.map((c) => c.lat).join(",");
  const lngs = DISTRICT_COORDS.map((c) => c.lng).join(",");
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lngs}&current=temperature_2m&forecast_days=1&timezone=Asia%2FMakassar`;
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
    const json = (await res.json()) as unknown;
    const rows = Array.isArray(json) ? json : [json];
    const temps: DistrictTempMap = {};
    DISTRICT_COORDS.forEach((coord, i) => {
      const row = rows[i] as { current?: { temperature_2m?: unknown } } | undefined;
      const v = row?.current?.temperature_2m;
      if (typeof v === "number" && Number.isFinite(v)) temps[coord.code] = v;
    });
    if (Object.keys(temps).length === 0) throw new Error("Suhu kosong");
    writeTempCache(temps);
    return temps;
  } catch {
    return readTempCache();
  }
}

/** Jarak haversine (km) antara dua titik koordinat. */
export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}
