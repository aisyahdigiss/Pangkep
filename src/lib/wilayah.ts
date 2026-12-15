/**
 * Client for village data under Kabupaten Pangkep (73.10).
 *
 * Priority order (never empty, never infinite-loading):
 *  1. In-memory cache
 *  2. sessionStorage, then localStorage (persisted across refreshes)
 *  3. Server proxy /api/wilayah/villages/{kode} (5s timeout) — upstream
 *     wilayah.id sends no CORS headers, so the browser cannot call it
 *     directly; the proxy is the live source of truth.
 *  4. Bundled local fallback for all 13 districts (103 desa/kelurahan)
 *     shipped in wilayah-fallback.json, used when the network/proxy
 *     fails, is slow, or the browser is offline.
 *
 * Village code segment 4 starts with 1 = Kelurahan, 2 = Desa.
 */

import fallbackData from "./wilayah-fallback.json";

export interface Village {
  code: string;
  name: string;
  /** "Kelurahan" when segment 4 starts with 1, otherwise "Desa". */
  type: "Kelurahan" | "Desa";
}

const cache = new Map<string, Village[]>();
const SESSION_PREFIX = "explorepangkep_wilayah_7310.session.";
const LOCAL_PREFIX = "explorepangkep_wilayah_7310.";
const FETCH_TIMEOUT_MS = 5000;

function typeFromCode(code: string): Village["type"] {
  const last = code.split(".").pop() ?? "";
  return last.startsWith("1") ? "Kelurahan" : "Desa";
}

function toVillages(rows: Array<{ code: string; name: string }>): Village[] {
  return rows.map((v) => ({ code: v.code, name: v.name, type: typeFromCode(v.code) }));
}

function readStored(storage: Storage, prefix: string, code: string): Village[] | null {
  try {
    const raw = storage.getItem(prefix + code);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Array<{ code: string; name: string }>;
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return toVillages(parsed);
  } catch {
    return null;
  }
}

function writeStored(storage: Storage, prefix: string, code: string, villages: Village[]): void {
  try {
    storage.setItem(prefix + code, JSON.stringify(villages.map((v) => ({ code: v.code, name: v.name }))));
  } catch {
    // storage full/blocked — memory cache still applies.
  }
}

export function fallbackVillages(districtCode: string): Village[] {
  const rows = (fallbackData as unknown as Record<string, Array<[string, string]>>)[districtCode];
  if (!rows) return [];
  return rows.map(([code, name]) => ({ code, name, type: typeFromCode(code) }));
}

/** Kecamatan display name -> wilayah.id district code (73.10.xx). */
export const DISTRICT_NAME_TO_CODE: Record<string, string> = {
  Pangkajene: "73.10.04",
  Balocci: "73.10.05",
  Minasatene: "73.10.10",
  Mandalle: "73.10.11",
  "Tondong Tallasa": "73.10.12",
  Labakkang: "73.10.07",
  "Ma'rang": "73.10.08",
  Segeri: "73.10.09",
  Bungoro: "73.10.06",
  "Liukang Tupabbiring": "73.10.03",
  "Liukang Tupabbiring Utara": "73.10.13",
  "Liukang Kalmas": "73.10.02",
  "Liukang Tangaya": "73.10.01",
};

export const PANGKEP_REGION_NAMES = Object.keys(DISTRICT_NAME_TO_CODE);

/** All 13 district codes with bundled fallback data (73.10.01-73.10.13). */
export const PANGKEP_DISTRICT_CODES = Object.keys(fallbackData as Record<string, unknown>).sort();

export async function fetchVillages(districtCode: string): Promise<Village[]> {
  const cached = cache.get(districtCode);
  if (cached && cached.length > 0) return cached;

  try {
    const fromSession = readStored(window.sessionStorage, SESSION_PREFIX, districtCode);
    if (fromSession) {
      cache.set(districtCode, fromSession);
      return fromSession;
    }
    const fromLocal = readStored(window.localStorage, LOCAL_PREFIX, districtCode);
    if (fromLocal) {
      cache.set(districtCode, fromLocal);
      return fromLocal;
    }
  } catch {
    // storage unavailable — continue to network/fallback.
  }

  try {
    const res = await fetch(`/api/wilayah/villages/${districtCode}`, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`wilayah.id ${res.status}`);
    const json = (await res.json()) as { data?: Array<{ code: string; name: string }> };
    const villages = toVillages(json.data ?? []);
    if (villages.length === 0) throw new Error("Data wilayah kosong");
    cache.set(districtCode, villages);
    try {
      writeStored(window.sessionStorage, SESSION_PREFIX, districtCode, villages);
      writeStored(window.localStorage, LOCAL_PREFIX, districtCode, villages);
    } catch {
      // ignore storage errors
    }
    return villages;
  } catch {
    // Offline / slow / CORS-proxy failure → bundled fallback (103 items).
    const local = fallbackVillages(districtCode);
    if (local.length > 0) cache.set(districtCode, local);
    return local;
  }
}
