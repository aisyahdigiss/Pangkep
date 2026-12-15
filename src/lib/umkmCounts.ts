import type { Place } from "../types";

/**
 * Dynamic baseline counter for UMKM.
 *
 * The 135 figure is a fixed baseline distributed per district (below).
 * A real listing counts as +1 only when it is not the pre-seeded demo set
 * (is_demo !== 1). So the seeded catalog keeps the total at exactly 135,
 * and each genuinely new registration via the form or admin adds +1 to
 * the total and to its district. Deleting an extra listing removes it again.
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

export function isExtraUmkmListing(p: Place): boolean {
  return (p.kind === "culinary" || p.kind === "umkm") && p.is_demo !== 1;
}

export function realUmkmListings(places: Place[]): Place[] {
  return places.filter(isExtraUmkmListing);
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
  return places.filter(
    (p) => (p.kind === "culinary" || p.kind === "umkm") && districtKey(p.region) === key
  );
}
