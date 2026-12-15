import type { Place } from "../types";

/**
 * Dynamic baseline counter for UMKM.
 *
 * Baseline 135 registrants is distributed per district below.
 * Total displayed = baseline + real culinary/UMKM listings in the database.
 * Each new user/admin registration adds +1 to the total and to its district.
 * If an extra listing is removed, the count drops again automatically.
 */

export const DISTRICT_BASELINES: Record<string, number> = {
  pangkajene: 24,
  marang: 18,
  bungoro: 15,
  labakkang: 14,
  balocci: 14,
  minasatene: 12,
  segeri: 10,
  "tondong tallasa": 8,
  mandalle: 6,
  "liukang tupabbiring": 6,
  "liukang tupabbiring utara": 4,
  "liukang tangaya": 2,
  "liukang kalmas": 2,
};

export const DISTRICT_COUNT_BASELINE = 135;

export function districtKey(raw: string | null | undefined): string {
  return (raw ?? "")
    .toLowerCase()
    .replace(/kec\.?\s*/g, "")
    .replace(/ma'rang|marang/g, "marang")
    .replace(/minasate'ne|minasate ne/g, "minasatene")
    .replace(/\s+/g, " ")
    .trim();
}

export function realUmkmListings(places: Place[]): Place[] {
  return places.filter((p) => p.kind === "culinary" || p.kind === "umkm");
}

export function totalUmkmCount(places: Place[]): number {
  return DISTRICT_COUNT_BASELINE + realUmkmListings(places).length;
}

export function districtUmkmCount(places: Place[], districtName: string): number {
  const key = districtKey(districtName);
  const base = DISTRICT_BASELINES[key] ?? 0;
  const extra = realUmkmListings(places).filter((p) => districtKey(p.region) === key).length;
  return base + extra;
}

export function districtUmkmListings(places: Place[], districtName: string): Place[] {
  const key = districtKey(districtName);
  return realUmkmListings(places).filter((p) => districtKey(p.region) === key);
}
