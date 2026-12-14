export const PANGKEP_CENTER = { lat: -4.845, lng: 119.56 };

export const DERMAGA_MACCINI_BAJI = {
  name: "Dermaga Wisata Maccini Baji, Pangkep",
  lat: -4.826,
  lng: 119.498,
};

export interface GeoTarget {
  lat: number;
  lng: number;
  name?: string;
  region?: string;
}

export function isIslandLocation(region?: string, name?: string): boolean {
  const r = (region || "").toLowerCase();
  const n = (name || "").toLowerCase();
  return r.includes("liukang") || n.includes("pulau ");
}

export function hasValidCoords(lat?: number, lng?: number): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) > 0.001 &&
    Math.abs(lng) > 0.001
  );
}

function formatGoogleMapsDirUrl(params: URLSearchParams): string {
  return `https://www.google.com/maps/dir/?${params
    .toString()
    .replace(/%2C/gi, ",")
    .replace(/%7C/gi, "|")}`;
}

/**
 * Generates an official Google Maps cross-platform Universal Navigation URL.
 * Uses dir_action=navigate so mobile Google Maps launches straight into turn-by-turn navigation,
 * and omits travelmode=driving for island coordinates so ocean points don't fail road routing.
 */
export function getGoogleMapsNavigateUrl(
  target: GeoTarget,
  origin?: { lat: number; lng: number } | null
): string {
  if (!hasValidCoords(target.lat, target.lng)) {
    const query = encodeURIComponent(
      `${target.name || "Kabupaten Pangkep"}, Pangkajene dan Kepulauan, Sulawesi Selatan`
    );
    return `https://www.google.com/maps/search/?api=1&query=${query}`;
  }

  const params = new URLSearchParams({
    api: "1",
    destination: `${target.lat},${target.lng}`,
    dir_action: "navigate",
  });

  if (origin && hasValidCoords(origin.lat, origin.lng)) {
    params.set("origin", `${origin.lat},${origin.lng}`);
  }

  if (!isIslandLocation(target.region, target.name)) {
    params.set("travelmode", "driving");
  }

  return formatGoogleMapsDirUrl(params);
}

export function getGoogleMapsPierNavigateUrl(
  origin?: { lat: number; lng: number } | null
): string {
  const params = new URLSearchParams({
    api: "1",
    destination: `${DERMAGA_MACCINI_BAJI.lat},${DERMAGA_MACCINI_BAJI.lng}`,
    travelmode: "driving",
    dir_action: "navigate",
  });
  if (origin && hasValidCoords(origin.lat, origin.lng)) {
    params.set("origin", `${origin.lat},${origin.lng}`);
  }
  return formatGoogleMapsDirUrl(params);
}

export function getGoogleMapsPlaceUrl(target: GeoTarget): string {
  if (!hasValidCoords(target.lat, target.lng)) {
    const query = encodeURIComponent(
      `${target.name || "Kabupaten Pangkep"}, Sulawesi Selatan`
    );
    return `https://www.google.com/maps/search/?api=1&query=${query}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${target.lat},${target.lng}`;
}

export function getGoogleMapsMultiStopUrl(
  stops: GeoTarget[],
  origin?: { lat: number; lng: number } | null
): string {
  const validStops = stops.filter((s) => hasValidCoords(s.lat, s.lng));
  if (validStops.length === 0) {
    return "https://www.google.com/maps/search/?api=1&query=Kabupaten+Pangkep+Sulawesi+Selatan";
  }
  if (validStops.length === 1) {
    return getGoogleMapsNavigateUrl(validStops[0], origin);
  }

  // Convert island coordinates to Dermaga Maccini Baji for multi-stop road driving routes
  const roadStops: GeoTarget[] = [];
  let addedPier = false;
  for (const s of validStops) {
    if (isIslandLocation(s.region, s.name)) {
      if (!addedPier) {
        roadStops.push(DERMAGA_MACCINI_BAJI);
        addedPier = true;
      }
    } else {
      roadStops.push(s);
    }
  }

  if (roadStops.length <= 1) {
    return getGoogleMapsNavigateUrl(roadStops[0] || validStops[0], origin);
  }

  const first = roadStops[0];
  const last = roadStops[roadStops.length - 1];
  const middle = roadStops.slice(1, -1).slice(0, 8);

  const params = new URLSearchParams({
    api: "1",
    destination: `${last.lat},${last.lng}`,
    travelmode: "driving",
  });

  if (origin && hasValidCoords(origin.lat, origin.lng)) {
    params.set("origin", `${origin.lat},${origin.lng}`);
    const allWaypoints = [first, ...middle]
      .slice(0, 8)
      .map((s) => `${s.lat},${s.lng}`)
      .join("|");
    if (allWaypoints) params.set("waypoints", allWaypoints);
  } else {
    params.set("origin", `${first.lat},${first.lng}`);
    if (middle.length > 0) {
      params.set(
        "waypoints",
        middle.map((s) => `${s.lat},${s.lng}`).join("|")
      );
    }
  }

  return formatGoogleMapsDirUrl(params);
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function formatTravelEstimate(distanceKm: number, isIsland: boolean): string {
  if (isIsland) {
    const min = Math.max(25, Math.round((distanceKm / 18) * 60));
    return min >= 60 ? `~${Math.round((min / 60) * 10) / 10} jam (perahu)` : `~${min} mnt (perahu)`;
  }
  const min = Math.max(5, Math.round((distanceKm / 38) * 60));
  return min >= 60 ? `~${Math.floor(min / 60)} jam ${min % 60} mnt` : `~${min} mnt`;
}
