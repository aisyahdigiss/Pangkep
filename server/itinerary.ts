export interface PlaceRow {
  id: number;
  slug: string;
  kind: "destination" | "culinary" | "umkm";
  category_slug: string;
  category_label: string;
  name: string;
  region: string;
  address: string;
  lat: number;
  lng: number;
  image_url: string;
  summary: string;
  opening_hours: string | null;
  hours_verified: number;
  ticket_info: string | null;
  ticket_verified: number;
  price_range: string | null;
  estimated_cost_idr: number;
  visit_duration_min: number;
  interests_json: string;
  is_popular: number;
  is_local_gem: number;
  is_demo: number;
}

export interface ItineraryStop {
  stopId: string;
  placeId: number;
  name: string;
  kind: "destination" | "culinary" | "umkm";
  categoryLabel: string;
  region: string;
  imageUrl: string;
  lat: number;
  lng: number;
  startTime: string;
  endTime: string;
  durationMin: number;
  distanceFromPrevKm: number;
  travelTimeFromPrevMin: number;
  estimatedCostIdr: number;
  costVerified: boolean;
  note: string;
}

export interface ItineraryDay {
  day: number;
  theme: string;
  stops: ItineraryStop[];
  totalDistanceKm: number;
  totalEstimatedCostIdr: number;
}

export interface ItineraryInput {
  durationDays: number;
  interests: string[];
  budgetTier: "hemat" | "menengah" | "fleksibel";
  pace: "santai" | "seimbang" | "eksploratif";
  mustVisitIds: number[];
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function estimateTravelMinutes(from: { lat: number; lng: number; region?: string }, to: { lat: number; lng: number; region?: string }): number {
  const dist = haversineKm(from.lat, from.lng, to.lat, to.lng);
  const isIslandCrossing =
    (from.region?.includes("Liukang") && !to.region?.includes("Liukang")) ||
    (!from.region?.includes("Liukang") && to.region?.includes("Liukang")) ||
    (from.region?.includes("Liukang") && to.region?.includes("Liukang"));
  if (isIslandCrossing) {
    return Math.max(25, Math.round((dist / 22) * 60) + 20);
  }
  return Math.max(10, Math.round((dist / 36) * 60) + 5);
}

function formatClock(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function parseJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function buildSmartItinerary(
  allPlaces: PlaceRow[],
  input: ItineraryInput
): { days: ItineraryDay[]; totalEstimatedCostIdr: number } {
  const daysCount = Math.min(Math.max(Number(input.durationDays) || 1, 1), 5);
  const interests = input.interests.length > 0 ? input.interests : ["alam", "kuliner"];
  const isCombo = interests.includes("kombinasi");

  const maxCostByTier =
    input.budgetTier === "hemat"
      ? 60000
      : input.budgetTier === "menengah"
        ? 180000
        : 1000000;

  const destinationsPerDay = input.pace === "santai" ? 1 : input.pace === "seimbang" ? 2 : 3;

  const scorePlace = (p: PlaceRow): number => {
    let score = 0;
    if (input.mustVisitIds.includes(p.id)) score += 100;
    const tags = parseJsonArray(p.interests_json);
    if (isCombo) {
      score += 10;
    } else {
      for (const i of interests) {
        if (tags.includes(i) || p.category_slug.includes(i)) score += 20;
      }
    }
    if (p.estimated_cost_idr <= maxCostByTier) score += 12;
    else score -= 18;
    if (p.is_popular) score += 6;
    if (p.is_local_gem) score += 5;
    return score;
  };

  const destinations = allPlaces
    .filter((p) => p.kind === "destination")
    .sort((a, b) => scorePlace(b) - scorePlace(a));

  const culinaryList = allPlaces
    .filter((p) => p.kind === "culinary")
    .sort((a, b) => scorePlace(b) - scorePlace(a));

  const umkmList = allPlaces
    .filter((p) => p.kind === "umkm")
    .sort((a, b) => scorePlace(b) - scorePlace(a));

  const usedDestIds = new Set<number>();
  const usedCulinaryIds = new Set<number>();
  const usedUmkmIds = new Set<number>();

  // Base starting point: Pusat Kota Pangkajene
  const pangkajeneCenter = { lat: -4.8372, lng: 119.5528, region: "Pangkajene" };

  const days: ItineraryDay[] = [];
  let grandTotalCost = 0;

  for (let d = 1; d <= daysCount; d++) {
    const dayDestinations: PlaceRow[] = [];

    // Pick first anchor destination (prefer must-visit unused, then highest scored unused)
    const availableDests = destinations.filter((p) => !usedDestIds.has(p.id));
    if (availableDests.length > 0) {
      const anchor = availableDests[0];
      dayDestinations.push(anchor);
      usedDestIds.add(anchor.id);

      // Fill remaining destination slots for the day using nearest-neighbor from anchor
      while (dayDestinations.length < destinationsPerDay) {
        const last = dayDestinations[dayDestinations.length - 1];
        const remaining = destinations.filter((p) => !usedDestIds.has(p.id));
        if (remaining.length === 0) break;

        // Avoid mixing distant deep-sea island Kapoposang with inland mountains on same day
        const candidates = remaining.filter((cand) => {
          if (last.slug === "pulau-kapoposang" || cand.slug === "pulau-kapoposang") {
            return false;
          }
          return true;
        });

        const pool = candidates.length > 0 ? candidates : [];
        if (pool.length === 0) break;

        pool.sort(
          (a, b) =>
            haversineKm(last.lat, last.lng, a.lat, a.lng) -
            haversineKm(last.lat, last.lng, b.lat, b.lng)
        );
        const nextDest = pool[0];
        dayDestinations.push(nextDest);
        usedDestIds.add(nextDest.id);
      }
    }

    // Pick nearest culinary stop
    const refPoint = dayDestinations[0] ?? pangkajeneCenter;
    const availCulinary = culinaryList.filter((c) => !usedCulinaryIds.has(c.id));
    const culinaryPool = availCulinary.length > 0 ? availCulinary : culinaryList;
    const chosenCulinary = [...culinaryPool].sort(
      (a, b) =>
        haversineKm(refPoint.lat, refPoint.lng, a.lat, a.lng) -
        haversineKm(refPoint.lat, refPoint.lng, b.lat, b.lng)
    )[0];
    if (chosenCulinary) usedCulinaryIds.add(chosenCulinary.id);

    // Pick nearest UMKM stop
    const lastDest = dayDestinations[dayDestinations.length - 1] ?? refPoint;
    const availUmkm = umkmList.filter((u) => !usedUmkmIds.has(u.id));
    const umkmPool = availUmkm.length > 0 ? availUmkm : umkmList;
    const chosenUmkm = [...umkmPool].sort(
      (a, b) =>
        haversineKm(lastDest.lat, lastDest.lng, a.lat, a.lng) -
        haversineKm(lastDest.lat, lastDest.lng, b.lat, b.lng)
    )[0];
    if (chosenUmkm) usedUmkmIds.add(chosenUmkm.id);

    // Order day sequence: Morning Dest -> Lunch Culinary -> Afternoon Dest(s) -> Late Afternoon UMKM
    const orderedSequence: Array<{ place: PlaceRow; roleNote: string }> = [];
    if (dayDestinations[0]) {
      orderedSequence.push({
        place: dayDestinations[0],
        roleNote: "Kunjungan pagi untuk pencahayaan & cuaca terbaik"
      });
    }
    if (chosenCulinary) {
      orderedSequence.push({
        place: chosenCulinary,
        roleNote: "Istirahat makan siang & mencicipi kuliner khas Pangkep"
      });
    }
    for (let i = 1; i < dayDestinations.length; i++) {
      orderedSequence.push({
        place: dayDestinations[i],
        roleNote: "Eksplorasi destinasi lanjutan searah rute"
      });
    }
    if (chosenUmkm) {
      orderedSequence.push({
        place: chosenUmkm,
        roleNote: "Dukung ekonomi lokal & belanja oleh-oleh UMKM Pangkep"
      });
    }

    let currentClockMin = 8 * 60 + 30; // 08:30 WITA
    let prevPoint: { lat: number; lng: number; region?: string } = pangkajeneCenter;
    let totalDistanceKm = 0;
    let dayCost = 0;

    const stops: ItineraryStop[] = orderedSequence.map((entry, idx) => {
      const p = entry.place;
      const dist = idx === 0 ? haversineKm(prevPoint.lat, prevPoint.lng, p.lat, p.lng) : haversineKm(prevPoint.lat, prevPoint.lng, p.lat, p.lng);
      const travelMin = estimateTravelMinutes(prevPoint, p);
      if (idx > 0) {
        currentClockMin += travelMin;
      }
      const startTime = formatClock(currentClockMin);
      const visitDur = Math.min(Math.max(p.visit_duration_min || 60, 30), 240);
      currentClockMin += visitDur;
      const endTime = formatClock(currentClockMin);

      totalDistanceKm = Math.round((totalDistanceKm + dist) * 10) / 10;
      dayCost += p.estimated_cost_idr || 0;
      prevPoint = p;

      return {
        stopId: `d${d}-s${idx + 1}-${p.id}`,
        placeId: p.id,
        name: p.name,
        kind: p.kind,
        categoryLabel: p.category_label,
        region: p.region,
        imageUrl: p.image_url,
        lat: p.lat,
        lng: p.lng,
        startTime,
        endTime,
        durationMin: visitDur,
        distanceFromPrevKm: dist,
        travelTimeFromPrevMin: travelMin,
        estimatedCostIdr: p.estimated_cost_idr || 0,
        costVerified: Boolean(p.ticket_verified),
        note: entry.roleNote
      };
    });

    const regions = Array.from(new Set(stops.map((s) => s.region)));
    const theme =
      regions.length > 0
        ? `Eksplorasi ${regions.slice(0, 2).join(" & ")}`
        : `Perjalanan Hari ${d}`;

    grandTotalCost += dayCost;
    days.push({
      day: d,
      theme,
      stops,
      totalDistanceKm,
      totalEstimatedCostIdr: dayCost
    });
  }

  return {
    days,
    totalEstimatedCostIdr: grandTotalCost
  };
}
