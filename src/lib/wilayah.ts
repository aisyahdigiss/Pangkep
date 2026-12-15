/**
 * Client for village data under Kabupaten Pangkep (73.10).
 *
 * Data comes from wilayah.id, fetched through the app server proxy
 * (/api/wilayah/villages/{kode}) because wilayah.id sends no CORS headers
 * that a browser needs for a direct call. The proxy fetches
 * https://wilayah.id/api/villages/{kode_kecamatan}.json upstream.
 * Village code segment 4 starts with 1 = Kelurahan, 2 = Desa.
 * Results are cached in memory and in sessionStorage so each district
 * is fetched only once per session.
 */

export interface Village {
  code: string;
  name: string;
  /** "Kelurahan" when segment 4 starts with 1, otherwise "Desa". */
  type: "Kelurahan" | "Desa";
}

const cache = new Map<string, Village[]>();
const SESSION_PREFIX = "explorepangkep.villages.";

function typeFromCode(code: string): Village["type"] {
  const last = code.split(".").pop() ?? "";
  return last.startsWith("1") ? "Kelurahan" : "Desa";
}

function readSession(code: string): Village[] | null {
  try {
    const raw = sessionStorage.getItem(SESSION_PREFIX + code);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Array<{ code: string; name: string }>;
    if (!Array.isArray(parsed)) return null;
    return parsed.map((v) => ({ code: v.code, name: v.name, type: typeFromCode(v.code) }));
  } catch {
    return null;
  }
}

function writeSession(code: string, villages: Village[]): void {
  try {
    sessionStorage.setItem(
      SESSION_PREFIX + code,
      JSON.stringify(villages.map((v) => ({ code: v.code, name: v.name })))
    );
  } catch {
    // sessionStorage full or unavailable — memory cache still applies.
  }
}

export async function fetchVillages(districtCode: string): Promise<Village[]> {
  const cached = cache.get(districtCode);
  if (cached) return cached;

  const fromSession = readSession(districtCode);
  if (fromSession && fromSession.length > 0) {
    cache.set(districtCode, fromSession);
    return fromSession;
  }

  const res = await fetch(`/api/wilayah/villages/${districtCode}`);
  if (!res.ok) throw new Error(`wilayah.id ${res.status}`);
  const json = (await res.json()) as {
    data?: Array<{ code: string; name: string }>;
  };
  const villages = (json.data ?? []).map((v) => ({
    code: v.code,
    name: v.name,
    type: typeFromCode(v.code),
  }));
  cache.set(districtCode, villages);
  writeSession(districtCode, villages);
  return villages;
}
