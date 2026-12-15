import type { Place, UmkmProfile } from "../types";

/**
 * Dynamic baseline counter for UMKM.
 *
 * The 135 figure is a fixed baseline distributed per district (below).
 * Extra (+1) counts come from two real sources and are deduplicated:
 * - real public listings: places kind culinary/umkm with is_demo !== 1
 * - approved UMKM registrations (umkm_profiles): new form registrations
 *   approved by Admin, excluding any profile already represented by a
 *   place listing (same place_id, or same business name + region) so a
 *   seeded demo store (e.g. Mandalle) is never double-counted.
 * Deleting/hiding an extra listing or deactivating a store removes it again.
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

function profileCoveredByPlace(profile: UmkmProfile, places: Place[]): boolean {
  if (profile.place_id != null) {
    return places.some(
      (p) =>
        p.id === profile.place_id &&
        (p.kind === "culinary" || p.kind === "umkm")
    );
  }
  const name = profile.business_name.trim().toLowerCase();
  const key = districtKey(profile.region);
  return places.some(
    (p) =>
      (p.kind === "culinary" || p.kind === "umkm") &&
      districtKey(p.region) === key &&
      p.name.trim().toLowerCase() === name
  );
}

/** Approved UMKM registrations not already represented by a place listing. */
export function extraUmkmProfiles(
  places: Place[],
  profiles: Pick<UmkmProfile, "business_name" | "region" | "place_id" | "status">[]
): Pick<UmkmProfile, "business_name" | "region" | "place_id" | "status">[] {
  return profiles.filter(
    (profile) => profile.status === "approved" && !profileCoveredByPlace(profile as UmkmProfile, places)
  );
}

export function totalUmkmCount(
  places: Place[],
  profiles: Pick<UmkmProfile, "business_name" | "region" | "place_id" | "status">[] = []
): number {
  return (
    DISTRICT_COUNT_BASELINE +
    realUmkmListings(places).length +
    extraUmkmProfiles(places, profiles).length
  );
}

export function districtUmkmCount(
  places: Place[],
  districtName: string,
  profiles: Pick<UmkmProfile, "business_name" | "region" | "place_id" | "status">[] = []
): number {
  const key = districtKey(districtName);
  const base = DISTRICT_BASELINES[key] ?? 0;
  const extraPlaces = realUmkmListings(places).filter(
    (p) => districtKey(p.region) === key
  ).length;
  const extraProfiles = extraUmkmProfiles(places, profiles).filter(
    (profile) => districtKey(profile.region) === key
  ).length;
  return base + extraPlaces + extraProfiles;
}

export function districtUmkmListings(places: Place[], districtName: string): Place[] {
  const key = districtKey(districtName);
  return places.filter(
    (p) => (p.kind === "culinary" || p.kind === "umkm") && districtKey(p.region) === key
  );
}
