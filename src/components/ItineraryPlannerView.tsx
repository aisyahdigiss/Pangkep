import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  ArrowDown,
  AlertTriangle,
  ArrowUp,
  Backpack,
  Calculator,
  CheckCircle2,
  Cloud,
  CloudRain,
  Sparkles,
  Sun,
  Thermometer,
  Umbrella,
  Wand2,
  Wind,
  Calendar,
  Car,
  Check,
  ChevronDown,
  Clock,
  Edit3,
  Landmark,
  LayoutGrid,
  Mountain,
  Navigation,
  Plus,
  Route,
  Save,
  Share2,
  SlidersHorizontal,
  Trash2,
  Users,
  Utensils,
  Wallet,
  Waves,
  X,
} from "lucide-react";
import { api } from "../api";
import type {
  ItineraryDay,
  ItineraryPreset,
  ItineraryStop,
  Place,
  SavedItinerary,
  UserProfile,
} from "../types";
import {
  getGoogleMapsMultiStopUrl,
  getGoogleMapsNavigateUrl,
  haversineKm,
} from "../utils/maps";

interface ItineraryPlannerViewProps {
  places: Place[];
  user: UserProfile | null;
  pendingPlaceToAdd: Place | null;
  pendingPreset?: ItineraryPreset | null;
  onClearPendingPlace: () => void;
  onClearPendingPreset?: () => void;
  onSelectPlace: (place: Place) => void;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

const INTEREST_TILES = [
  {
    id: "alam",
    label: "Alam",
    icon: Mountain,
    bg: "bg-[#EAF4EF]",
    fg: "text-[#075B43]",
    ring: "ring-[#075B43]",
  },
  {
    id: "bahari",
    label: "Bahari",
    icon: Waves,
    bg: "bg-[#E0F2FE]",
    fg: "text-[#0284C7]",
    ring: "ring-[#0284C7]",
  },
  {
    id: "kuliner",
    label: "Kuliner",
    icon: Utensils,
    bg: "bg-[#FEF3C7]",
    fg: "text-[#D97706]",
    ring: "ring-[#D97706]",
  },
  {
    id: "budaya",
    label: "Budaya",
    icon: Landmark,
    bg: "bg-[#CCFBF1]",
    fg: "text-[#0F766E]",
    ring: "ring-[#0F766E]",
  },
  {
    id: "keluarga",
    label: "Keluarga",
    icon: Users,
    bg: "bg-[#FCE7F3]",
    fg: "text-[#BE185D]",
    ring: "ring-[#BE185D]",
  },
  {
    id: "kombinasi",
    label: "Semua",
    icon: LayoutGrid,
    bg: "bg-[#F5F5F0]",
    fg: "text-[#075B43]",
    ring: "ring-[#075B43]",
  },
];

function formatDayDate(startDateStr: string, dayOffsetZeroBased: number): string | null {
  if (!startDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(startDateStr)) return null;
  const [y, m, d] = startDateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d + dayOffsetZeroBased);
  return dt.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function recalculateDayMetrics(day: ItineraryDay): ItineraryDay {
  const base = { lat: -4.8372, lng: 119.5528 };
  let totalDist = 0;
  let totalCost = 0;
  let prev = base;
  const stops = day.stops.map((s) => {
    const dist = haversineKm(prev.lat, prev.lng, s.lat, s.lng);
    const travelMin = Math.max(10, Math.round((dist / 35) * 60) + 5);
    totalDist = Math.round((totalDist + dist) * 10) / 10;
    totalCost += s.estimatedCostIdr || 0;
    prev = { lat: s.lat, lng: s.lng };
    return {
      ...s,
      distanceFromPrevKm: dist,
      travelTimeFromPrevMin: travelMin,
    };
  });
  return {
    ...day,
    stops,
    totalDistanceKm: totalDist,
    totalEstimatedCostIdr: totalCost,
  };
}

interface WeatherSlot {
  local_datetime: string;
  t: number;
  hu: number;
  weather_desc: string;
  tp: number | null;
  image?: string;
}

interface WeatherDaySummary {
  date: string;
  slots: WeatherSlot[];
  minTemp: number;
  maxTemp: number;
  dominantDesc: string;
  needUmbrella: boolean;
  hasHeavyRain: boolean;
}

function addDaysToDate(dateStr: string, offset: number): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d + offset);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate()
  ).padStart(2, "0")}`;
}

function summarizeWeatherSlots(slots: WeatherSlot[]): WeatherDaySummary[] {
  const byDate = new Map<string, WeatherSlot[]>();
  for (const slot of slots) {
    const date = String(slot.local_datetime || "").slice(0, 10);
    if (!date) continue;
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date)!.push(slot);
  }
  const summaries: WeatherDaySummary[] = [];
  for (const [date, daySlots] of byDate) {
    const temps = daySlots.map((s) => Number(s.t)).filter((n) => !Number.isNaN(n));
    const minTemp = temps.length ? Math.min(...temps) : 0;
    const maxTemp = temps.length ? Math.max(...temps) : 0;
    const counts = new Map<string, number>();
    for (const s of daySlots) {
      const key = s.weather_desc || "Berawan";
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const dominantDesc =
      [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "Berawan";
    const needUmbrella = daySlots.some(
      (s) =>
        /hujan/i.test(s.weather_desc || "") ||
        (typeof s.tp === "number" && s.tp > 0.3)
    );
    const hasHeavyRain = daySlots.some(
      (s) =>
        /lebat|badai/i.test(s.weather_desc || "") ||
        (typeof s.tp === "number" && s.tp > 5)
    );
    summaries.push({
      date,
      slots: daySlots,
      minTemp,
      maxTemp,
      dominantDesc,
      needUmbrella,
      hasHeavyRain,
    });
  }
  return summaries.sort((a, b) => a.date.localeCompare(b.date));
}

export function ItineraryPlannerView({
  places,
  user,
  pendingPlaceToAdd,
  pendingPreset,
  onClearPendingPlace,
  onClearPendingPreset,
  onSelectPlace,
  onNotify,
}: ItineraryPlannerViewProps) {
  const [durationMode, setDurationMode] = useState<"1" | "2" | "3" | "custom">("1");
  const [customDays, setCustomDays] = useState<number>(2);
  const [startDate, setStartDate] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")}`;
  });
  const [interests, setInterests] = useState<string[]>(["alam", "kuliner"]);
  const [budgetTier, setBudgetTier] = useState<"hemat" | "menengah" | "fleksibel">("menengah");
  const [pace, setPace] = useState<"santai" | "seimbang" | "eksploratif">("seimbang");
  const [mustVisitIds, setMustVisitIds] = useState<number[]>([]);
  const [tripTitle, setTripTitle] = useState<string>("ExplorePangkep 1 Hari");

  // Travel Budget Estimator state
  const [plannerTab, setPlannerTab] = useState<"timeline" | "budget">("timeline");
  const [travelers, setTravelers] = useState<number>(2);
  const [transportMode, setTransportMode] = useState<"motor" | "mobil" | "sewa">("mobil");
  const [extraMealPerDay, setExtraMealPerDay] = useState<number>(35000);
  const [otherNeedsIdr, setOtherNeedsIdr] = useState<number>(25000);

  const [days, setDays] = useState<ItineraryDay[]>([]);
  const [activeDay, setActiveDay] = useState<number>(1);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [prefsOpen, setPrefsOpen] = useState<boolean>(false);
  const [generating, setGenerating] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [lastShareCode, setLastShareCode] = useState<string | null>(null);
  const [savedList, setSavedList] = useState<SavedItinerary[]>([]);
  const [showAddPicker, setShowAddPicker] = useState<boolean>(false);
  const [shareLookupCode, setShareLookupCode] = useState<string>("");
  const [planningMode, setPlanningMode] = useState<"auto" | "manual">("auto");
  const [autoUpdate, setAutoUpdate] = useState<boolean>(false);
  const timelineSectionRef = useRef<HTMLDivElement | null>(null);

  // Prakiraan cuaca resmi BMKG (Kab. Pangkep)
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [weatherDays, setWeatherDays] = useState<WeatherDaySummary[]>([]);
  const [packed, setPacked] = useState<Record<string, boolean>>({});

  const routeMapRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<L.Map | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);

  const effectiveDays = durationMode === "custom" ? customDays : Number(durationMode);

  useEffect(() => {
    if (places.length > 0 && days.length === 0 && !pendingPreset) {
      handleGenerate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places.length, pendingPreset]);

  useEffect(() => {
    if (!pendingPreset || places.length === 0) return;
    const applyPreset = async () => {
      setDurationMode(String(pendingPreset.durationDays) as "1" | "2" | "3");
      setInterests(pendingPreset.interests);
      setBudgetTier(pendingPreset.budgetTier);
      setPace(pendingPreset.pace);
      setMustVisitIds(pendingPreset.placeIds);
      setTripTitle(pendingPreset.title);
      setPlannerTab("timeline");
      setGenerating(true);
      setLastShareCode(null);
      try {
        const res = await api.generateItinerary({
          durationDays: pendingPreset.durationDays,
          interests: pendingPreset.interests,
          budgetTier: pendingPreset.budgetTier,
          pace: pendingPreset.pace,
          mustVisitIds: pendingPreset.placeIds,
        });
        setDays(res.days);
        setActiveDay(1);
        onNotify(`Rute "${pendingPreset.title}" siap digunakan dan disesuaikan.`, "success");
      } catch (err) {
        onNotify(
          err instanceof Error ? err.message : "Gagal memuat inspirasi itinerary",
          "error"
        );
      } finally {
        setGenerating(false);
        onClearPendingPreset?.();
      }
    };
    applyPreset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPreset, places.length]);

  useEffect(() => {
    if (!user) {
      setSavedList([]);
      return;
    }
    api
      .getMyItineraries()
      .then((res) => setSavedList(res.itineraries))
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    setWeatherLoading(true);
    setWeatherError(null);
    fetch("/api/weather/pangkep")
      .then(async (res) => {
        if (!res.ok) throw new Error("Gagal memuat cuaca BMKG");
        const data = await res.json();
        const slots = (data?.data?.[0]?.cuaca || []).flat() as WeatherSlot[];
        if (!cancelled) setWeatherDays(summarizeWeatherSlots(slots));
      })
      .catch((err) => {
        if (!cancelled)
          setWeatherError(
            err instanceof Error ? err.message : "Gagal memuat cuaca BMKG"
          );
      })
      .finally(() => {
        if (!cancelled) setWeatherLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!pendingPlaceToAdd) return;
    if (days.length === 0) {
      setMustVisitIds((prev) =>
        prev.includes(pendingPlaceToAdd.id) ? prev : [...prev, pendingPlaceToAdd.id]
      );
      onNotify(`${pendingPlaceToAdd.name} dipilih sebagai destinasi wajib.`, "success");
      onClearPendingPlace();
      return;
    }

    appendPlaceToDay(pendingPlaceToAdd, activeDay);
    onNotify(`${pendingPlaceToAdd.name} ditambahkan ke Hari ${activeDay}.`, "success");
    onClearPendingPlace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPlaceToAdd]);

  const currentDayObj = useMemo(
    () => days.find((d) => d.day === activeDay) || days[0] || null,
    [days, activeDay]
  );

  // Kuliner UMKM terdekat dari titik awal rute hari yang aktif
  const nearbyUmkm = useMemo(() => {
    if (!currentDayObj || currentDayObj.stops.length === 0) return [];
    const routeIds = new Set(currentDayObj.stops.map((s) => s.placeId));
    const anchor = currentDayObj.stops[0];
    return places
      .filter((p) => (p.kind === "umkm" || p.kind === "culinary") && !routeIds.has(p.id))
      .map((p) => ({
        place: p,
        distanceKm: haversineKm(anchor.lat, anchor.lng, p.lat, p.lng),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 3);
  }, [places, currentDayObj]);

  const handleOrderViaDraiv = async (place: Place) => {
    const payload = `${place.name} — ${place.address}, Kec. ${place.region}`;
    const info =
      "Pengantaran diproses lewat aplikasi Draiv Pangkep bersama kurir lokal. Pesanan tidak diproses di dalam ExplorePangkep.";
    try {
      await navigator.clipboard.writeText(payload);
      onNotify(`Nama usaha dan alamat disalin. ${info}`, "success");
    } catch {
      onNotify(`${payload}. ${info}`, "success");
    }
  };

  const grandTotalCost = useMemo(
    () => days.reduce((sum, d) => sum + d.totalEstimatedCostIdr, 0),
    [days]
  );

  const totalDistanceAllDays = useMemo(
    () => Math.round(days.reduce((sum, d) => sum + d.totalDistanceKm, 0) * 10) / 10,
    [days]
  );

  const budgetBreakdown = useMemo(() => {
    const allStops = days.flatMap((d) => d.stops);
    const ticketStops = allStops.filter((s) => s.kind === "destination");
    const culinaryStops = allStops.filter((s) => s.kind === "culinary");
    const umkmStops = allStops.filter((s) => s.kind === "umkm");

    const ticketsTotal =
      ticketStops.reduce((sum, s) => sum + (s.estimatedCostIdr || 0), 0) * travelers;
    const culinaryStopsTotal =
      culinaryStops.reduce((sum, s) => sum + (s.estimatedCostIdr || 0), 0) * travelers;
    const extraMealsTotal = extraMealPerDay * Math.max(days.length, 1) * travelers;
    const mealsTotal = culinaryStopsTotal + extraMealsTotal;

    const hasIslandStop = allStops.some((s) => s.region.toLowerCase().includes("liukang"));
    const roadRatePerKm = transportMode === "motor" ? 1200 : transportMode === "mobil" ? 2500 : 0;
    const roadCost =
      transportMode === "sewa"
        ? 450000 * Math.max(days.length, 1)
        : Math.round(totalDistanceAllDays * roadRatePerKm);
    const boatCrossingCost = hasIslandStop ? 250000 : 0;
    const transportTotal = roadCost + boatCrossingCost;

    const umkmShoppingTotal = umkmStops.reduce((sum, s) => sum + (s.estimatedCostIdr || 0), 0);
    const miscTotal = umkmShoppingTotal + otherNeedsIdr;

    const verifiedTicketCount = ticketStops.filter((s) => s.costVerified).length;
    const grandEstimate = ticketsTotal + mealsTotal + transportTotal + miscTotal;

    return {
      ticketStops,
      culinaryStops,
      umkmStops,
      ticketsTotal,
      culinaryStopsTotal,
      extraMealsTotal,
      mealsTotal,
      hasIslandStop,
      roadCost,
      boatCrossingCost,
      transportTotal,
      umkmShoppingTotal,
      miscTotal,
      verifiedTicketCount,
      grandEstimate,
      perPerson: Math.round(grandEstimate / Math.max(travelers, 1)),
    };
  }, [days, travelers, transportMode, extraMealPerDay, otherNeedsIdr, totalDistanceAllDays]);

  const packingItems = useMemo(() => {
    const items = new Set<string>();
    items.add("Sepatu nyaman & sandal cadangan");
    items.add("Air minum, camilan, dan obat pribadi");
    items.add("Power bank & charger");
    items.add("Uang tunai & e-wallet");
    if (weatherDays.some((w) => w.needUmbrella))
      items.add("Payung / jas hujan (prakiraan hujan)");
    if (weatherDays.some((w) => w.maxTemp >= 31))
      items.add("Topi, kacamata hitam, dan sunscreen");
    if (days.some((d) => d.stops.some((s) => /liukang/i.test(s.region))))
      items.add("Jaket ringan untuk penyeberangan pulau");
    if (budgetBreakdown.hasIslandStop)
      items.add("Tiket penyeberangan & dokumen identitas");
    if (days.some((d) => d.stops.some((s) => s.kind === "umkm")))
      items.add("Tas belanja untuk oleh-oleh UMKM");
    return Array.from(items);
  }, [weatherDays, days, budgetBreakdown.hasIslandStop]);

  const weatherForDay = (dayNum: number): WeatherDaySummary | null => {
    if (!startDate) return null;
    const target = addDaysToDate(startDate, dayNum - 1);
    return weatherDays.find((w) => w.date === target) || null;
  };

  useEffect(() => {
    const el = routeMapRef.current;
    if (!el || plannerTab !== "timeline") return;
    if (leafletRef.current) {
      leafletRef.current.remove();
      leafletRef.current = null;
      routeLayerRef.current = null;
    }
    const map = L.map(el, {
      center: [-4.845, 119.56],
      zoom: 11,
      scrollWheelZoom: false,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);
    const layer = L.layerGroup().addTo(map);
    leafletRef.current = map;
    routeLayerRef.current = layer;

    const timer = setTimeout(() => map.invalidateSize(), 120);
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(el);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
      map.remove();
      leafletRef.current = null;
      routeLayerRef.current = null;
    };
  }, [days.length, plannerTab]);

  useEffect(() => {
    const map = leafletRef.current;
    const layer = routeLayerRef.current;
    if (!map || !layer || !currentDayObj || plannerTab !== "timeline") return;

    layer.clearLayers();
    const coords: [number, number][] = [];

    currentDayObj.stops.forEach((stop, index) => {
      coords.push([stop.lat, stop.lng]);
      const safeImg = (stop.imageUrl || "/src/assets/images/rammang_rammang_hero_1797221897340.jpg")
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;");
      const safeName = stop.name.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const icon = L.divIcon({
        className: "pangkep-custom-marker",
        html: `<div style="position:relative;width:40px;height:40px;border-radius:12px;border:2.5px solid #ffffff;box-shadow:0 6px 14px rgba(7,91,67,0.28);overflow:hidden;background:#075B43;">
          <img src="${safeImg}" alt="${safeName}" style="width:100%;height:100%;object-fit:cover;display:block;" />
          <span style="position:absolute;top:-2px;right:-2px;width:18px;height:18px;border-radius:9999px;background:#075B43;border:2px solid #ffffff;color:#ffffff;font-size:10px;font-weight:800;display:flex;align-items:center;justify-content:center;">${index + 1}</span>
        </div>`,
        iconSize: [40, 40],
        iconAnchor: [20, 20],
      });
      L.marker([stop.lat, stop.lng], { icon })
        .bindPopup(`<div style="padding:10px;font-size:12px;"><strong>${index + 1}. ${safeName}</strong><br/>${stop.startTime} – ${stop.endTime} WITA</div>`)
        .addTo(layer);
    });

    if (coords.length > 1) {
      L.polyline(coords, {
        color: "#059669",
        weight: 3.5,
        dashArray: "7 7",
        opacity: 0.9,
      }).addTo(layer);
    }

    if (coords.length > 0) {
      const bounds = L.latLngBounds(coords);
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 13 });
      setTimeout(() => map.invalidateSize(), 80);
    }
  }, [currentDayObj, plannerTab]);

  const toggleInterest = (id: string) => {
    if (id === "kombinasi") {
      setInterests(["kombinasi"]);
      return;
    }
    setInterests((prev) => {
      const clean = prev.filter((item) => item !== "kombinasi");
      if (clean.includes(id)) {
        const next = clean.filter((item) => item !== id);
        return next.length > 0 ? next : ["alam"];
      }
      return [...clean, id];
    });
  };

  const toggleMustVisit = (id: number) => {
    setMustVisitIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setLastShareCode(null);
    try {
      const res = await api.generateItinerary({
        durationDays: effectiveDays,
        interests,
        budgetTier,
        pace,
        mustVisitIds,
      });
      setDays(res.days);
      setActiveDay(1);
      setTripTitle(`ExplorePangkep ${effectiveDays} Hari`);
      setPrefsOpen(false);
      setTimeout(() => {
        timelineSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Gagal menyusun itinerary",
        "error"
      );
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => {
    if (!autoUpdate) return;
    if (places.length === 0) return;
    handleGenerate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoUpdate, effectiveDays, interests, budgetTier, pace, mustVisitIds, places.length]);

  const appendPlaceToDay = (p: Place, targetDay: number) => {
    setDays((prev) =>
      prev.map((d) => {
        if (d.day !== targetDay) return d;
        const lastStop = d.stops[d.stops.length - 1];
        const nextStop: ItineraryStop = {
          stopId: `d${d.day}-custom-${Date.now()}-${p.id}`,
          placeId: p.id,
          name: p.name,
          kind: p.kind,
          categoryLabel: p.category_label,
          region: p.region,
          imageUrl: p.image_url,
          lat: p.lat,
          lng: p.lng,
          startTime: lastStop ? lastStop.endTime : "09:00",
          endTime: lastStop ? "17:00" : "10:30",
          durationMin: p.visit_duration_min || 60,
          distanceFromPrevKm: 0,
          travelTimeFromPrevMin: 15,
          estimatedCostIdr: p.estimated_cost_idr || 0,
          costVerified: Boolean(p.ticket_verified),
          note: "Ditambahkan manual ke rencana perjalanan",
        };
        return recalculateDayMetrics({ ...d, stops: [...d.stops, nextStop] });
      })
    );
  };

  const removeStop = (dayNum: number, stopId: string) => {
    setDays((prev) =>
      prev.map((d) => {
        if (d.day !== dayNum) return d;
        return recalculateDayMetrics({
          ...d,
          stops: d.stops.filter((s) => s.stopId !== stopId),
        });
      })
    );
  };

  const moveStop = (dayNum: number, index: number, direction: -1 | 1) => {
    setDays((prev) =>
      prev.map((d) => {
        if (d.day !== dayNum) return d;
        const targetIdx = index + direction;
        if (targetIdx < 0 || targetIdx >= d.stops.length) return d;
        const copy = [...d.stops];
        const [item] = copy.splice(index, 1);
        copy.splice(targetIdx, 0, item);
        return recalculateDayMetrics({ ...d, stops: copy });
      })
    );
  };

  const buildSavePayload = () => ({
    title: tripTitle.trim() || `ExplorePangkep ${days.length} Hari`,
    durationDays: days.length,
    startDate: startDate || null,
    budgetTier,
    interests,
    days,
    totalEstimatedCostIdr: budgetBreakdown.grandEstimate || grandTotalCost,
  });

  const handleSaveTrip = async () => {
    if (days.length === 0) return;
    setSaving(true);
    try {
      const res = await api.saveItinerary(buildSavePayload());
      setLastShareCode(res.shareCode);
      onNotify(`${res.message} Kode berbagi: ${res.shareCode}`, "success");
      if (user) {
        const list = await api.getMyItineraries();
        setSavedList(list.itineraries);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menyimpan perjalanan", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleShareTrip = async () => {
    let code = lastShareCode;
    if (!code && days.length > 0) {
      try {
        const res = await api.saveItinerary(buildSavePayload());
        code = res.shareCode;
        setLastShareCode(code);
      } catch {
        // Fallback to plain text copy
      }
    }

    const summaryLines = [
      `Rencana Perjalanan: ${tripTitle}`,
      startDate ? `Tanggal Mulai: ${formatDayDate(startDate, 0)}` : "",
      `Estimasi Total (${travelers} orang): Rp${budgetBreakdown.grandEstimate.toLocaleString("id-ID")}`,
      code ? `Kode Berbagi ExplorePangkep: ${code}` : "",
      ...days.map((d, i) => {
        const date = formatDayDate(startDate, i);
        return (
          `\nHari ${d.day}${date ? ` · ${date}` : ""} (${d.theme}):\n` +
          d.stops.map((s, idx) => `${idx + 1}. ${s.startTime} - ${s.name} (Kec. ${s.region})`).join("\n")
        );
      }),
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await navigator.clipboard.writeText(summaryLines);
      onNotify(
        code
          ? `Itinerary disalin! Bagikan kode ${code} kepada teman perjalanan Anda.`
          : "Ringkasan itinerary disalin ke papan klip.",
        "success"
      );
    } catch {
      onNotify(
        code ? `Kode berbagi Anda: ${code}` : "Itinerary siap dibagikan.",
        "success"
      );
    }
  };

  const handleLoadShared = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shareLookupCode.trim()) return;
    try {
      const res = await api.getSharedItinerary(shareLookupCode.trim().toUpperCase());
      setDays(res.itinerary.days);
      setTripTitle(res.itinerary.title);
      if (res.itinerary.start_date) setStartDate(res.itinerary.start_date);
      setLastShareCode(res.itinerary.share_code);
      setActiveDay(1);
      onNotify(`Berhasil memuat itinerary "${res.itinerary.title}".`, "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Kode tidak ditemukan", "error");
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="space-y-4">
        <div>
          <span className="text-[11px] font-bold tracking-wide text-[#047857] uppercase">
            Fitur Unggulan · ExplorePangkep
          </span>
          <h1 className="mt-1 text-xl font-extrabold tracking-tight text-[#172B25] sm:text-2xl md:text-3xl">
            Itinerary &amp; Estimasi Anggaran
          </h1>
          <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-[#64748B] sm:text-sm">
            Atur durasi dan minat wisata, lalu lihat rute serta perkiraan biaya perjalanan Anda.
          </p>
        </div>

        <form onSubmit={handleLoadShared} className="flex w-full items-center gap-2 sm:w-auto">
          <input
            type="text"
            value={shareLookupCode}
            onChange={(e) => setShareLookupCode(e.target.value)}
            placeholder="Buka kode berbagi (PKP-...)"
            className="h-11 min-w-0 flex-1 rounded-xl border border-[#172B25]/12 bg-white px-3.5 text-xs font-medium text-[#172B25] focus:border-[#075B43] focus:outline-none sm:w-52 sm:flex-none"
          />
          <button
            type="submit"
            className="h-11 shrink-0 rounded-xl border border-[#172B25]/12 bg-white px-4 text-xs font-semibold text-[#172B25] transition-colors hover:bg-[#EAF4EF]"
          >
            Buka
          </button>
        </form>
      </div>

      <div className="space-y-6">
        {/* Ringkasan perjalanan yang wow */}
        {days.length > 0 && (
          <section className="overflow-hidden rounded-3xl border border-[#172B25]/8 bg-gradient-to-br from-[#075B43] to-[#047857] p-5 text-white shadow-lg sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[11px] font-bold tracking-wide text-emerald-100 uppercase">
                  Ringkasan Perjalanan
                </p>
                <h2 className="mt-1 text-xl font-extrabold sm:text-2xl">{tripTitle}</h2>
                <p className="mt-1 text-xs text-emerald-100">
                  {days.length} Hari · {days.reduce((s, d) => s + d.stops.length, 0)} titik ·{" "}
                  {totalDistanceAllDays} km · Est. Rp{budgetBreakdown.grandEstimate.toLocaleString("id-ID")}
                </p>
                {weatherForDay(activeDay) && (
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                    {weatherForDay(activeDay)!.needUmbrella ? (
                      <Umbrella className="h-3.5 w-3.5" />
                    ) : (
                      <Sun className="h-3.5 w-3.5" />
                    )}
                    Hari ini: {weatherForDay(activeDay)!.dominantDesc} ·{" "}
                    {weatherForDay(activeDay)!.minTemp}–{weatherForDay(activeDay)!.maxTemp}°C
                    {weatherForDay(activeDay)!.needUmbrella ? " · bawa payung" : ""}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPlannerTab("budget")}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white/15 px-4 text-xs font-bold text-white transition-colors hover:bg-white/25"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  Anggaran
                </button>
                <button
                  type="button"
                  onClick={handleShareTrip}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white px-4 text-xs font-bold text-[#075B43] transition-colors hover:bg-emerald-50"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Bagikan
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Mode perencanaan */}
        <section className="grid grid-cols-1 gap-3 rounded-3xl border border-[#172B25]/8 bg-white p-4 sm:grid-cols-2 sm:p-5">
          <button
            type="button"
            onClick={() => {
              setPlanningMode("auto");
              setPrefsOpen(true);
            }}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors ${
              planningMode === "auto"
                ? "border-[#075B43] bg-[#EAF4EF]"
                : "border-[#172B25]/8 bg-[#F8FAF9] hover:bg-white"
            }`}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#075B43] text-white">
              <Sparkles className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-sm font-bold text-[#172B25]">Otomatis</span>
              <span className="mt-0.5 block text-xs text-[#64748B]">
                Isi minat &amp; durasi, rute disusun otomatis. Bisa diperbarui otomatis saat filter berubah.
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPlanningMode("manual");
              setShowAddPicker(true);
            }}
            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors ${
              planningMode === "manual"
                ? "border-[#075B43] bg-[#EAF4EF]"
                : "border-[#172B25]/8 bg-[#F8FAF9] hover:bg-white"
            }`}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#059669] text-white">
              <Wand2 className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-sm font-bold text-[#172B25]">Manual</span>
              <span className="mt-0.5 block text-xs text-[#64748B]">
                Susun sendiri: tambah destinasi, kuliner, UMKM, dan atur urutan.
              </span>
            </span>
          </button>
        </section>

        {planningMode === "auto" && (
          <div className="flex items-center justify-between rounded-2xl border border-[#172B25]/8 bg-white px-4 py-3">
            <div>
              <p className="text-xs font-bold text-[#172B25]">Perbarui otomatis</p>
              <p className="text-[11px] text-[#64748B]">
                Rute dibuat ulang saat minat, durasi, atau budget berubah.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAutoUpdate((v) => !v)}
              className={`relative h-7 w-12 rounded-full transition-colors ${
                autoUpdate ? "bg-[#075B43]" : "bg-[#CBD5E1]"
              }`}
            >
              <span
                className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform ${
                  autoUpdate ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        )}

        {/* Collapsible Preferences */}
        <section className="overflow-hidden rounded-3xl border border-[#172B25]/8 bg-white">
          <button
            type="button"
            onClick={() => setPrefsOpen((v) => !v)}
            aria-expanded={prefsOpen}
            className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left transition-colors hover:bg-[#FAFAFC] sm:px-6"
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#047857]">
                <SlidersHorizontal className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-[#172B25]">
                  Atur Filter / Preferensi
                </span>
                <span className="mt-0.5 block truncate text-xs text-[#64748B]">
                  {effectiveDays} Hari ·{" "}
                  {interests
                    .map((id) => INTEREST_TILES.find((t) => t.id === id)?.label ?? id)
                    .join(", ")}{" "}
                  · Budget {budgetTier} · {pace}
                </span>
              </span>
            </span>
            <ChevronDown
              className={`h-5 w-5 shrink-0 text-[#64748B] transition-transform ${
                prefsOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {!prefsOpen && (
            <div className="flex flex-col gap-3 border-t border-[#172B25]/8 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="grid grid-cols-3 gap-1.5 sm:flex sm:gap-2">
                {["1", "2", "3"].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setDurationMode(opt as "1" | "2" | "3")}
                    className={`min-h-[40px] rounded-full px-4 text-xs font-bold transition-colors ${
                      durationMode === opt
                        ? "bg-[#075B43] text-white"
                        : "bg-[#F5F5F0] text-[#64748B] hover:text-[#172B25]"
                    }`}
                  >
                    {opt} Hari
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={generating}
                onClick={handleGenerate}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#075B43] px-6 text-sm font-bold text-white transition-colors hover:bg-[#047857] disabled:opacity-60 sm:w-auto"
              >
                <Route className="h-4 w-4" />
                <span>{generating ? "Menyusun Rute..." : "Buat Itinerary"}</span>
              </button>
            </div>
          )}

          {prefsOpen && (
          <div className="space-y-5 border-t border-[#172B25]/8 px-4 py-5 sm:px-6">
          <div>
            <label className="text-xs font-bold text-[#172B25]">Judul Perjalanan</label>
            <input
              type="text"
              value={tripTitle}
              onChange={(e) => setTripTitle(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F5F5F0] px-3.5 text-sm font-medium text-[#172B25] focus:border-[#075B43] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:max-w-xs">
            <div>
              <label htmlFor="trip-start-date" className="text-xs font-bold text-[#172B25]">
                Tanggal Mulai
              </label>
              <input
                id="trip-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F5F5F0] px-3.5 text-sm font-medium text-[#172B25] focus:border-[#075B43] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <span className="text-xs font-bold text-[#172B25]">Durasi Perjalanan</span>
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {[
                { id: "1", label: "1 Hari" },
                { id: "2", label: "2 Hari" },
                { id: "3", label: "3 Hari" },
                { id: "custom", label: "Custom" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDurationMode(opt.id as "1" | "2" | "3" | "custom")}
                  className={`min-h-[40px] rounded-full text-xs font-bold transition-colors ${
                    durationMode === opt.id
                      ? "bg-[#075B43] text-white"
                      : "bg-[#F5F5F0] text-[#64748B] hover:text-[#172B25]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {durationMode === "custom" && (
              <div className="mt-2.5 flex items-center justify-between rounded-xl bg-[#F5F5F0] px-3 py-2 text-xs">
                <span className="text-[#64748B]">Jumlah hari (1–5):</span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={customDays}
                  onChange={(e) =>
                    setCustomDays(Math.min(5, Math.max(1, Number(e.target.value) || 1)))
                  }
                  className="h-8 w-16 rounded-lg border border-[#172B25]/15 bg-white px-2 text-center font-bold text-[#172B25]"
                />
              </div>
            )}
          </div>

          {/* Minat Wisata tiles */}
          <div>
            <span className="text-xs font-bold text-[#172B25]">Minat Wisata</span>
            <div className="mt-2.5 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
              {INTEREST_TILES.map((tile) => {
                const Icon = tile.icon;
                const active = interests.includes(tile.id);
                return (
                  <button
                    key={tile.id}
                    type="button"
                    onClick={() => toggleInterest(tile.id)}
                    className="flex flex-col items-center gap-1.5 rounded-2xl p-1.5 transition-colors hover:bg-[#F5F5F0]"
                  >
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-2xl transition-all ${tile.bg} ${tile.fg} ${
                        active ? `ring-2 ${tile.ring} ring-offset-2` : "opacity-80 hover:opacity-100"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span
                      className={`text-[11px] font-semibold ${
                        active ? "text-[#172B25]" : "text-[#64748B]"
                      }`}
                    >
                      {tile.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:max-w-md">
            <div>
              <label className="text-xs font-bold text-[#172B25]">Budget</label>
              <select
                value={budgetTier}
                onChange={(e) =>
                  setBudgetTier(e.target.value as "hemat" | "menengah" | "fleksibel")
                }
                className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F5F5F0] px-3 text-xs font-semibold text-[#172B25]"
              >
                <option value="hemat">Hemat</option>
                <option value="menengah">Menengah</option>
                <option value="fleksibel">Fleksibel</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-[#172B25]">Tempo</label>
              <select
                value={pace}
                onChange={(e) =>
                  setPace(e.target.value as "santai" | "seimbang" | "eksploratif")
                }
                className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F5F5F0] px-3 text-xs font-semibold text-[#172B25]"
              >
                <option value="santai">Santai</option>
                <option value="seimbang">Seimbang</option>
                <option value="eksploratif">Eksploratif</option>
              </select>
            </div>
          </div>

          <div>
            <span className="text-xs font-bold text-[#172B25]">
              Destinasi Pilihan Wajib (Opsional)
            </span>
            <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto pr-1">
              {places
                .filter((p) => p.kind === "destination")
                .map((dest) => {
                  const checked = mustVisitIds.includes(dest.id);
                  return (
                    <button
                      key={dest.id}
                      type="button"
                      onClick={() => toggleMustVisit(dest.id)}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                        checked
                          ? "bg-[#EAF4EF] font-semibold text-[#075B43]"
                          : "bg-[#F5F5F0] text-[#64748B] hover:text-[#172B25]"
                      }`}
                    >
                      <span className="truncate">{dest.name}</span>
                      {checked && <Check className="h-3.5 w-3.5 shrink-0 text-[#075B43]" />}
                    </button>
                  );
                })}
            </div>
          </div>

          <button
            type="button"
            disabled={generating}
            onClick={handleGenerate}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#075B43] px-5 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#047857] disabled:opacity-60 sm:w-auto sm:px-8"
          >
            <Route className="h-4 w-4" />
            <span>{generating ? "Menyusun Rute..." : "Buat Itinerary"}</span>
          </button>
          </div>
          )}
        </section>

        {/* Timeline, Route & Travel Budget Estimator */}
        <div className="space-y-5">
          {/* Sub-navigation Tabs: Rute & Jadwal vs Kalkulator Anggaran */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-[#172B25]/8 bg-white p-1.5">
            <button
              type="button"
              onClick={() => setPlannerTab("timeline")}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-2 text-xs font-bold transition-colors ${
                plannerTab === "timeline"
                  ? "bg-[#075B43] text-white"
                  : "text-[#64748B] hover:text-[#172B25]"
              }`}
            >
              <Route className="h-4 w-4 shrink-0" />
              <span className="truncate">
                Rute &amp; Jadwal
                <span className="hidden sm:inline"> ({days.length} Hari)</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPlannerTab("budget")}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-2 text-xs font-bold transition-colors ${
                plannerTab === "budget"
                  ? "bg-[#075B43] text-white"
                  : "text-[#64748B] hover:text-[#172B25]"
              }`}
            >
              <Calculator className="h-4 w-4 shrink-0" />
              <span className="truncate">
                Anggaran
                <span className="hidden sm:inline">
                  {" "}(Rp{budgetBreakdown.grandEstimate.toLocaleString("id-ID")})
                </span>
              </span>
            </button>
          </div>

          {plannerTab === "budget" ? (
            <section className="space-y-6 rounded-3xl border border-[#172B25]/8 bg-white p-6 md:p-8">
              <div className="flex flex-col justify-between gap-3 border-b border-[#172B25]/8 pb-5 sm:flex-row sm:items-end">
                <div>
                  <span className="text-xs font-semibold text-[#075B43]">
                    Travel Budget Estimator
                  </span>
                  <h2 className="mt-0.5 text-xl font-extrabold text-[#172B25] md:text-2xl">
                    Estimasi Anggaran Perjalanan
                  </h2>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Dihitung otomatis dari jarak rute ({totalDistanceAllDays} km), jumlah hari ({days.length} hari), dan titik persinggahan Anda.
                  </p>
                </div>
                <div className="rounded-2xl bg-[#EAF4EF] px-4 py-3 text-right">
                  <p className="text-[11px] font-semibold text-[#075B43]">
                    Total Perkiraan ({travelers} Orang)
                  </p>
                  <p className="font-mono-num text-xl font-extrabold text-[#075B43] tabular-nums">
                    Rp{budgetBreakdown.grandEstimate.toLocaleString("id-ID")}
                  </p>
                  <p className="font-mono-num text-[11px] text-[#64748B] tabular-nums">
                    ~Rp{budgetBreakdown.perPerson.toLocaleString("id-ID")} / orang
                  </p>
                </div>
              </div>

              {/* Estimator Controls */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="text-xs font-bold text-[#172B25]">Jumlah Wisatawan</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={travelers}
                    onChange={(e) =>
                      setTravelers(Math.min(20, Math.max(1, Number(e.target.value) || 1)))
                    }
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F5F5F0] px-3 text-sm font-bold text-[#172B25]"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#172B25]">Transportasi Darat</label>
                  <select
                    value={transportMode}
                    onChange={(e) =>
                      setTransportMode(e.target.value as "motor" | "mobil" | "sewa")
                    }
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F5F5F0] px-3 text-xs font-semibold text-[#172B25]"
                  >
                    <option value="motor">Motor (Rp1.200/km)</option>
                    <option value="mobil">Mobil Pribadi (Rp2.500/km)</option>
                    <option value="sewa">Carter/Rental (Rp450rb/hari)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-[#172B25]">Makan Tambahan/Org/Hari</label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={extraMealPerDay}
                    onChange={(e) => setExtraMealPerDay(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F5F5F0] px-3 text-sm font-bold text-[#172B25]"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#172B25]">Parkir &amp; Lainnya (Rombongan)</label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={otherNeedsIdr}
                    onChange={(e) => setOtherNeedsIdr(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F5F5F0] px-3 text-sm font-bold text-[#172B25]"
                  />
                </div>
              </div>

              {/* 4 Breakdown Cards */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-[#172B25]/8 bg-[#F5F5F0]/70 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#172B25]">1. Tiket &amp; Aktivitas</span>
                    <span className="font-mono text-[10px] font-semibold text-[#075B43]">
                      {budgetBreakdown.verifiedTicketCount > 0
                        ? `${budgetBreakdown.verifiedTicketCount} TERVERIFIKASI`
                        : "ESTIMASI"}
                    </span>
                  </div>
                  <p className="font-mono-num mt-1 text-lg font-extrabold text-[#075B43] tabular-nums">
                    Rp{budgetBreakdown.ticketsTotal.toLocaleString("id-ID")}
                  </p>
                  <ul className="mt-2.5 space-y-1 text-xs text-[#64748B]">
                    {budgetBreakdown.ticketStops.map((s) => (
                      <li key={s.stopId} className="flex justify-between gap-2">
                        <span className="truncate">
                          {s.name} ({s.costVerified ? "Terverifikasi" : "Estimasi"})
                        </span>
                        <span className="font-mono-num shrink-0 font-semibold text-[#172B25] tabular-nums">
                          Rp{(s.estimatedCostIdr * travelers).toLocaleString("id-ID")}
                        </span>
                      </li>
                    ))}
                    {budgetBreakdown.ticketStops.length === 0 && (
                      <li>Belum ada destinasi wisata di rute Anda.</li>
                    )}
                  </ul>
                </div>

                <div className="rounded-2xl border border-[#172B25]/8 bg-[#F5F5F0]/70 p-4">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#172B25]">
                      <Car className="h-3.5 w-3.5 text-[#075B43]" />
                      2. Transportasi &amp; Rute
                    </span>
                    <span className="font-mono text-[10px] font-semibold text-[#64748B]">ESTIMASI</span>
                  </div>
                  <p className="font-mono-num mt-1 text-lg font-extrabold text-[#075B43] tabular-nums">
                    Rp{budgetBreakdown.transportTotal.toLocaleString("id-ID")}
                  </p>
                  <ul className="mt-2.5 space-y-1 text-xs text-[#64748B]">
                    <li className="flex justify-between gap-2">
                      <span>Transportasi darat ({totalDistanceAllDays} km)</span>
                      <span className="font-mono-num font-semibold text-[#172B25] tabular-nums">
                        Rp{budgetBreakdown.roadCost.toLocaleString("id-ID")}
                      </span>
                    </li>
                    {budgetBreakdown.hasIslandStop && (
                      <li className="flex justify-between gap-2">
                        <span>Perkiraan perahu penyeberangan pulau PP</span>
                        <span className="font-mono-num font-semibold text-[#172B25] tabular-nums">
                          Rp{budgetBreakdown.boatCrossingCost.toLocaleString("id-ID")}
                        </span>
                      </li>
                    )}
                  </ul>
                </div>

                <div className="rounded-2xl border border-[#172B25]/8 bg-[#F5F5F0]/70 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#172B25]">3. Konsumsi &amp; Kuliner</span>
                    <span className="font-mono text-[10px] font-semibold text-[#64748B]">ESTIMASI</span>
                  </div>
                  <p className="font-mono-num mt-1 text-lg font-extrabold text-[#075B43] tabular-nums">
                    Rp{budgetBreakdown.mealsTotal.toLocaleString("id-ID")}
                  </p>
                  <ul className="mt-2.5 space-y-1 text-xs text-[#64748B]">
                    <li className="flex justify-between gap-2">
                      <span>Persinggahan kuliner ({budgetBreakdown.culinaryStops.length} tempat)</span>
                      <span className="font-mono-num font-semibold text-[#172B25] tabular-nums">
                        Rp{budgetBreakdown.culinaryStopsTotal.toLocaleString("id-ID")}
                      </span>
                    </li>
                    <li className="flex justify-between gap-2">
                      <span>Cadangan makan &amp; minum harian</span>
                      <span className="font-mono-num font-semibold text-[#172B25] tabular-nums">
                        Rp{budgetBreakdown.extraMealsTotal.toLocaleString("id-ID")}
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="rounded-2xl border border-[#172B25]/8 bg-[#F5F5F0]/70 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#172B25]">4. Belanja UMKM &amp; Kebutuhan Lain</span>
                    <span className="font-mono text-[10px] font-semibold text-[#64748B]">ESTIMASI</span>
                  </div>
                  <p className="font-mono-num mt-1 text-lg font-extrabold text-[#075B43] tabular-nums">
                    Rp{budgetBreakdown.miscTotal.toLocaleString("id-ID")}
                  </p>
                  <ul className="mt-2.5 space-y-1 text-xs text-[#64748B]">
                    <li className="flex justify-between gap-2">
                      <span>Oleh-oleh UMKM ({budgetBreakdown.umkmStops.length} gerai)</span>
                      <span className="font-mono-num font-semibold text-[#172B25] tabular-nums">
                        Rp{budgetBreakdown.umkmShoppingTotal.toLocaleString("id-ID")}
                      </span>
                    </li>
                    <li className="flex justify-between gap-2">
                      <span>Parkir &amp; kebutuhan darurat</span>
                      <span className="font-mono-num font-semibold text-[#172B25] tabular-nums">
                        Rp{otherNeedsIdr.toLocaleString("id-ID")}
                      </span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="rounded-2xl bg-[#EAF4EF] p-4 text-xs leading-relaxed text-[#075B43]">
                <strong>Catatan:</strong> Tarif yang belum bertanda verifikasi pengelola, termasuk ongkos bahan bakar dan penyeberangan pulau, merupakan perkiraan untuk membantu perencanaan anggaran.
              </div>
            </section>
          ) : (
            <div ref={timelineSectionRef} className="space-y-5">
              {/* Compact Summary Preview Card */}
              {currentDayObj && currentDayObj.stops.length > 0 && (
                <div className="flex flex-col gap-4 rounded-3xl border border-[#172B25]/8 bg-white p-5 sm:flex-row sm:items-center">
                  <img
                    src={currentDayObj.stops[0].imageUrl}
                    alt={currentDayObj.stops[0].name}
                    referrerPolicy="no-referrer"
                    className="h-28 w-full rounded-2xl object-cover sm:w-40"
                  />
                  <div className="flex-1 space-y-1.5">
                    <p className="text-xs font-bold text-[#075B43]">
                      Ringkasan Hari {currentDayObj.day}
                      {formatDayDate(startDate, currentDayObj.day - 1)
                        ? ` · ${formatDayDate(startDate, currentDayObj.day - 1)}`
                        : ""}{" "}
                      · {currentDayObj.theme}
                    </p>
                    {weatherForDay(currentDayObj.day) && (
                      <p className="text-[11px] font-semibold text-[#075B43]">
                        {weatherForDay(currentDayObj.day)!.dominantDesc} ·{" "}
                        {weatherForDay(currentDayObj.day)!.minTemp}–
                        {weatherForDay(currentDayObj.day)!.maxTemp}°C
                        {weatherForDay(currentDayObj.day)!.needUmbrella ? " · Bawa payung" : ""}
                      </p>
                    )}
                    <ul className="space-y-1 text-xs text-[#172B25]">
                      {currentDayObj.stops.slice(0, 3).map((s) => (
                        <li key={s.stopId} className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 shrink-0 text-[#075B43]" />
                          <span className="truncate">{s.name}</span>
                        </li>
                      ))}
                      {currentDayObj.stops.length > 3 && (
                        <li className="text-[11px] text-[#64748B]">
                          +{currentDayObj.stops.length - 3} titik persinggahan lainnya
                        </li>
                      )}
                    </ul>
                  </div>
                  <div className="flex shrink-0 flex-col items-end justify-between gap-2 text-right">
                    <div>
                      <p className="font-mono-num text-sm font-extrabold text-[#075B43] tabular-nums">
                        {currentDayObj.totalDistanceKm} km
                      </p>
                      <button
                        type="button"
                        onClick={() => setPlannerTab("budget")}
                        className="font-mono-num text-xs font-semibold text-[#64748B] underline hover:text-[#075B43] tabular-nums"
                      >
                        Est. Rp{budgetBreakdown.grandEstimate.toLocaleString("id-ID")}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Action Toolbar */}
              <div className="space-y-3 rounded-2xl border border-[#172B25]/8 bg-white p-3.5 sm:p-4">
                <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5">
                  {days.map((d, idx) => {
                    const dayDate = formatDayDate(startDate, idx);
                    return (
                      <button
                        key={d.day}
                        type="button"
                        onClick={() => setActiveDay(d.day)}
                        className={`min-h-[40px] shrink-0 rounded-full px-4 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                          activeDay === d.day
                            ? "bg-[#059669] text-white shadow-sm"
                            : "border border-[#172B25]/8 bg-white text-[#64748B] hover:text-[#172B25]"
                        }`}
                      >
                        Hari {d.day}
                        {dayDate ? ` · ${dayDate}` : ""}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddPicker(true)}
                    className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-2 text-[11px] font-bold whitespace-nowrap text-white transition-colors hover:bg-[#047857] sm:text-xs"
                  >
                    <Plus className="h-4 w-4 shrink-0" />
                    <span>Tambah Destinasi</span>
                  </button>

                  <button
                    type="button"
                    disabled={saving || days.length === 0}
                    onClick={handleSaveTrip}
                    className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[#075B43]/20 bg-[#ECFDF5] px-2 text-[11px] font-bold whitespace-nowrap text-[#047857] transition-colors hover:bg-[#D1FAE5] disabled:opacity-60 sm:text-xs"
                  >
                    <Save className="h-4 w-4 shrink-0" />
                    <span>{saving ? "Menyimpan..." : "Simpan"}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[#172B25]/6 pt-2.5">
                  <button
                    type="button"
                    onClick={() => setIsEditing((v) => !v)}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors ${
                      isEditing
                        ? "bg-[#EAF4EF] text-[#047857]"
                        : "text-[#64748B] hover:bg-[#F5F5F0] hover:text-[#172B25]"
                    }`}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>{isEditing ? "Selesai Edit" : "Edit urutan"}</span>
                  </button>

                  <button
                    type="button"
                    disabled={days.length === 0}
                    onClick={handleShareTrip}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-[#047857] transition-colors hover:bg-[#ECFDF5] disabled:opacity-60"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Bagikan</span>
                  </button>
                </div>
              </div>

              {lastShareCode && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#EAF4EF] px-4 py-3 text-xs font-medium text-[#075B43]">
                  <span>
                    Perjalanan tersimpan dengan kode berbagi:{" "}
                    <strong className="font-mono-num">{lastShareCode}</strong>
                  </span>
                  <span>Siap dibuka kembali di Riwayat Perjalanan</span>
                </div>
              )}

              {/* Cuaca resmi BMKG & peringatan perjalanan */}
              <section className="space-y-3 rounded-3xl border border-[#172B25]/8 bg-white p-4 sm:p-5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-[11px] font-bold tracking-wide text-[#047857] uppercase">
                      Cuaca &amp; Peringatan
                    </p>
                    <h3 className="mt-0.5 text-base font-extrabold text-[#172B25] sm:text-lg">
                      Prakiraan 3 Hari (BMKG)
                    </h3>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      Sumber: Badan Meteorologi, Klimatologi, dan Geofisika (BMKG). Atribusi wajib.
                    </p>
                  </div>
                  {weatherLoading && (
                    <span className="inline-flex items-center gap-2 rounded-full bg-[#F5F5F0] px-3 py-1.5 text-xs font-semibold text-[#64748B]">
                      <Cloud className="h-3.5 w-3.5 animate-pulse" />
                      Memuat prakiraan...
                    </span>
                  )}
                </div>

                {weatherError && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        Prakiraan cuaca tidak dapat dimuat: {weatherError}. Rencana tetap bisa digunakan,
                        namun cek cuaca terbaru sebelum berangkat.
                      </span>
                    </div>
                  </div>
                )}

                {!weatherLoading && !weatherError && weatherDays.length > 0 && (
                  <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {weatherDays.map((w) => {
                        const dayMatch = days.find(
                          (d) =>
                            startDate && addDaysToDate(startDate, d.day - 1) === w.date
                        );
                        return (
                          <div
                            key={w.date}
                            className={`rounded-2xl border p-3.5 transition-colors ${
                              w.needUmbrella
                                ? "border-sky-200 bg-sky-50"
                                : "border-[#172B25]/8 bg-[#F8FAF9]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-bold text-[#172B25]">
                                {new Date(w.date).toLocaleDateString("id-ID", {
                                  weekday: "short",
                                  day: "numeric",
                                  month: "short",
                                })}
                              </p>
                              {w.needUmbrella ? (
                                <Umbrella className="h-4 w-4 text-sky-600" />
                              ) : (
                                <Sun className="h-4 w-4 text-amber-500" />
                              )}
                            </div>
                            <p className="mt-1 text-sm font-extrabold text-[#172B25]">
                              {w.dominantDesc}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
                              <span className="inline-flex items-center gap-1">
                                <Thermometer className="h-3 w-3" />
                                {w.minTemp}–{w.maxTemp}°C
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Wind className="h-3 w-3" />
                                {w.slots.length} slot
                              </span>
                            </div>
                            {w.needUmbrella && (
                              <p className="mt-2 text-[11px] font-semibold text-sky-700">
                                {w.hasHeavyRain
                                  ? "Peringatan: hujan lebat/badai. Pertimbangkan ubah jadwal outdoor."
                                  : "Bawa payung / jas hujan."}
                              </p>
                            )}
                            {dayMatch && (
                              <p className="mt-1 text-[10px] font-medium text-[#075B43]">
                                Hari {dayMatch.day} itinerary Anda
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {days.some((d) => weatherForDay(d.day)?.needUmbrella) && (
                      <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-800">
                        <div className="flex items-start gap-2">
                          <Umbrella className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>
                            Beberapa hari prakiraan hujan. Siapkan payung/jas hujan, sepatu anti-slip, dan
                            cadangan waktu perjalanan.
                          </span>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {!weatherLoading && !weatherError && weatherDays.length === 0 && (
                  <p className="text-xs text-[#64748B]">
                    Prakiraan BMKG belum tersedia. Coba muat ulang halaman.
                  </p>
                )}
              </section>

              {/* Checklist persiapan perjalanan */}
              <section className="space-y-3 rounded-3xl border border-[#172B25]/8 bg-white p-4 sm:p-5">
                <div className="flex items-center gap-2">
                  <Backpack className="h-4 w-4 text-[#075B43]" />
                  <h3 className="text-base font-extrabold text-[#172B25] sm:text-lg">
                    Yang Dibawa &amp; Rencana
                  </h3>
                </div>
                <p className="text-xs text-[#64748B]">
                  Checklist otomatis berdasarkan rute, cuaca, dan destinasi Anda.
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {packingItems.map((item) => {
                    const checked = Boolean(packed[item]);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() =>
                          setPacked((prev) => ({ ...prev, [item]: !prev[item] }))
                        }
                        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                          checked
                            ? "border-[#075B43]/30 bg-[#EAF4EF] text-[#075B43]"
                            : "border-[#172B25]/8 bg-[#F8FAF9] text-[#172B25] hover:bg-white"
                        }`}
                      >
                        <CheckCircle2
                          className={`h-4 w-4 shrink-0 ${
                            checked ? "text-[#075B43]" : "text-[#94A3B8]"
                          }`}
                        />
                        <span className={checked ? "line-through opacity-70" : ""}>{item}</span>
                      </button>
                    );
                  })}
                </div>
                {days.length > 0 && (
                  <div className="rounded-2xl bg-[#F5F5F0] p-3.5 text-xs text-[#475569]">
                    <p className="font-bold text-[#172B25]">Rencana singkat</p>
                    <ul className="mt-1.5 space-y-1">
                      <li>• Mulai pagi di titik pertama, ikuti urutan rute untuk hemat waktu.</li>
                      <li>• Siapkan cadangan waktu 15–30 menit antar destinasi.</li>
                      {weatherDays.some((w) => w.needUmbrella) && (
                        <li>• Prioritaskan destinasi indoor saat hujan.</li>
                      )}
                      {budgetBreakdown.hasIslandStop && (
                        <li>• Cek jadwal penyeberangan sebelum berangkat ke pulau.</li>
                      )}
                    </ul>
                  </div>
                )}
              </section>

              {currentDayObj && (
                <>
                  {/* Route Map + Direct Google Maps Multi-Stop Route Launch */}
                  <div className="overflow-hidden rounded-2xl border border-[#172B25]/8 bg-white">
                    <div className="flex flex-col gap-2.5 border-b border-[#172B25]/8 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#172B25]">
                          Peta Rute Hari {currentDayObj.day}
                        </p>
                        <p className="mt-0.5 text-xs text-[#64748B] tabular-nums">
                          {currentDayObj.stops.length} titik · {currentDayObj.totalDistanceKm} km
                        </p>
                      </div>
                      {currentDayObj.stops.length > 0 && (
                        <a
                          href={getGoogleMapsMultiStopUrl(currentDayObj.stops)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#075B43] px-3.5 text-xs font-bold text-white transition-colors hover:bg-[#054533] sm:w-auto"
                        >
                          <Navigation className="h-3.5 w-3.5 shrink-0" />
                          <span>Navigasi Rute</span>
                        </a>
                      )}
                    </div>
                    <div ref={routeMapRef} className="h-[320px] w-full sm:h-[400px]" />
                  </div>

                  {/* Timeline */}
                  <div className="space-y-5">
                    {currentDayObj.stops.map((stop, idx) => {
                      const placeMatch = places.find((p) => p.id === stop.placeId);
                      return (
                        <div key={stop.stopId} className="relative">
                          <div className="rounded-2xl border border-[#172B25]/6 bg-white p-3.5 shadow-[0_10px_30px_-26px_rgba(6,78,59,0.55)] transition-shadow hover:shadow-md sm:p-4">
                            <div className="flex flex-col gap-4 sm:flex-row sm:gap-5">
                              <div className="relative h-44 w-full shrink-0 overflow-hidden rounded-2xl sm:h-32 sm:w-44">
                                <img
                                  src={stop.imageUrl}
                                  alt={stop.name}
                                  referrerPolicy="no-referrer"
                                  onClick={() => placeMatch && onSelectPlace(placeMatch)}
                                  className="h-full w-full cursor-pointer object-cover"
                                />
                                <span className="absolute top-2 left-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#059669] text-xs font-extrabold text-white shadow-sm ring-2 ring-white/90 tabular-nums">
                                  {idx + 1}
                                </span>
                              </div>

                              <div className="flex min-w-0 flex-1 flex-col">
                                <div className="flex items-start justify-between gap-2">
                                  <span className="inline-flex items-center rounded-full bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#047857]">
                                    {stop.kind === "culinary"
                                      ? "Kuliner"
                                      : stop.kind === "umkm"
                                        ? "UMKM Lokal"
                                        : "Destinasi"}
                                  </span>
                                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F5F5F0] px-2.5 py-1 text-[11px] font-semibold text-[#475569] tabular-nums">
                                    <Clock className="h-3 w-3 shrink-0" />
                                    {stop.startTime}–{stop.endTime}
                                  </span>
                                </div>

                                <h3
                                  onClick={() => placeMatch && onSelectPlace(placeMatch)}
                                  className="mt-2.5 cursor-pointer text-base leading-snug font-bold text-[#172B25] hover:text-[#075B43] sm:text-lg"
                                >
                                  {stop.name}
                                </h3>
                                <p className="mt-1 text-xs font-medium text-[#64748B]">
                                  Kec. {stop.region} · {stop.categoryLabel}
                                </p>
                                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#64748B]">
                                  {stop.note}
                                </p>

                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {(stop.kind === "culinary"
                                    ? ["Cicipi menu lokal", "Foto hidangan", "Tanya rekomendasi"]
                                    : stop.kind === "umkm"
                                      ? ["Beli oleh-oleh", "Lihat proses", "Catat kontak"]
                                      : ["Foto spot", "Jelajah area", "Cari info lokal"]
                                  ).map((act) => (
                                    <span
                                      key={act}
                                      className="rounded-full bg-[#F0FDF4] px-2.5 py-1 text-[10px] font-semibold text-[#047857]"
                                    >
                                      {act}
                                    </span>
                                  ))}
                                </div>

                                <div className="mt-3 flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8FAF9] px-2.5 py-1.5 text-[11px] font-semibold text-[#475569] tabular-nums">
                                    <Navigation className="h-3 w-3 text-[#047857]" />
                                    {stop.distanceFromPrevKm} km · ~{stop.travelTimeFromPrevMin} mnt
                                  </span>
                                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8FAF9] px-2.5 py-1.5 text-[11px] font-semibold text-[#475569] tabular-nums">
                                    <Wallet className="h-3 w-3 text-[#047857]" />
                                    {stop.estimatedCostIdr > 0
                                      ? `Rp${stop.estimatedCostIdr.toLocaleString("id-ID")}`
                                      : "Tiket terbuka"}
                                  </span>
                                </div>

                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#172B25]/6 pt-3">
                                    <a
                                      href={getGoogleMapsNavigateUrl(stop)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#ECFDF5] px-3 text-xs font-bold text-[#047857] transition-colors hover:bg-[#047857] hover:text-white sm:w-auto"
                                    >
                                      <Navigation className="h-3.5 w-3.5 shrink-0" />
                                      <span>Navigasi Google Maps</span>
                                    </a>

                                  {isEditing && (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        aria-label="Naikkan urutan"
                                        disabled={idx === 0}
                                        onClick={() => moveStop(currentDayObj.day, idx, -1)}
                                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#172B25]/12 text-[#172B25] disabled:opacity-40"
                                      >
                                        <ArrowUp className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label="Turunkan urutan"
                                        disabled={idx === currentDayObj.stops.length - 1}
                                        onClick={() => moveStop(currentDayObj.day, idx, 1)}
                                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#172B25]/12 text-[#172B25] disabled:opacity-40"
                                      >
                                        <ArrowDown className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label="Hapus destinasi"
                                        onClick={() => removeStop(currentDayObj.day, stop.stopId)}
                                        className="flex h-8 items-center gap-1 rounded-lg border border-red-200 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        <span>Hapus</span>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Kuliner UMKM terdekat di rute */}
                  {nearbyUmkm.length > 0 && (
                    <div className="space-y-3 rounded-2xl border border-[#059669]/15 bg-[#ECFDF5] p-4">
                      <div>
                        <h3 className="text-sm font-extrabold text-[#047857]">
                          Kuliner UMKM Terdekat di Rute Ini
                        </h3>
                        <p className="mt-0.5 text-xs text-[#047857]/80">
                          Rekomendasi otomatis dari titik awal rute Hari {currentDayObj.day}. Pesanan diantar lewat aplikasi Draiv Pangkep.
                        </p>
                      </div>

                      <div className="space-y-2">
                        {nearbyUmkm.map(({ place, distanceKm }) => (
                          <div
                            key={place.id}
                            className="flex items-center gap-3 rounded-xl border border-[#172B25]/6 bg-white p-2.5"
                          >
                            <button
                              type="button"
                              onClick={() => onSelectPlace(place)}
                              aria-label={`Buka detail ${place.name}`}
                              className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-[#EAF4EF]"
                            >
                              <img
                                src={place.image_url}
                                alt={place.name}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            </button>

                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-bold text-[#172B25]">
                                {place.name}
                              </p>
                              <p className="truncate text-[11px] text-[#64748B]">
                                Kec. {place.region} · {distanceKm} km dari titik awal
                              </p>
                              <p className="truncate text-[11px] font-semibold text-[#047857]">
                                {place.price_range || place.opening_hours || "Menu lokal"}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleOrderViaDraiv(place)}
                              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full bg-[#059669] px-3 text-[11px] font-bold text-white transition-colors hover:bg-[#047857]"
                            >
                              <Utensils className="h-3.5 w-3.5" />
                              <span>Pesan via Draiv</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Saved Trips / Travel History */}
          {savedList.length > 0 && (
            <section className="space-y-3 border-t border-[#172B25]/8 pt-6">
              <h2 className="text-lg font-bold text-[#172B25]">Riwayat Perjalanan Tersimpan</h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {savedList.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#172B25]/8 bg-white p-4"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#172B25]">{item.title}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                        <Calendar className="h-3.5 w-3.5 text-[#075B43]" />
                        <span>{item.duration_days} Hari</span>
                        {item.start_date && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{formatDayDate(item.start_date, 0)}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{item.share_code}</span>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDays(item.days);
                          setTripTitle(item.title);
                          if (item.start_date) setStartDate(item.start_date);
                          setLastShareCode(item.share_code);
                          setActiveDay(1);
                          setPlannerTab("timeline");
                          onNotify(`Memuat "${item.title}"`, "success");
                        }}
                        className="min-h-[36px] rounded-lg bg-[#EAF4EF] px-3 text-xs font-semibold text-[#075B43]"
                      >
                        Muat
                      </button>
                      <button
                        type="button"
                        aria-label="Hapus itinerary tersimpan"
                        onClick={async () => {
                          await api.deleteItinerary(item.id);
                          setSavedList((prev) => prev.filter((x) => x.id !== item.id));
                          onNotify("Itinerary dihapus.", "success");
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Add Place Modal */}
      {showAddPicker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => setShowAddPicker(false)}
        >
          <div
            className="max-h-[80vh] w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#172B25]/8 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-[#172B25]">
                  Tambah ke Hari {activeDay}
                </h3>
                <p className="text-xs text-[#64748B]">
                  Pilih destinasi, kuliner, atau UMKM lokal Pangkep.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup pilihan"
                onClick={() => setShowAddPicker(false)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full bg-[#F8FAF9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[60vh] divide-y divide-[#172B25]/6 overflow-y-auto p-3">
              {places.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    appendPlaceToDay(p, activeDay);
                    setShowAddPicker(false);
                    onNotify(`${p.name} ditambahkan ke Hari ${activeDay}.`, "success");
                  }}
                  className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors hover:bg-[#F8FAF9]"
                >
                  <img
                    src={p.image_url}
                    alt={p.name}
                    referrerPolicy="no-referrer"
                    className="h-12 w-16 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[#172B25]">{p.name}</p>
                    <p className="text-xs text-[#64748B]">
                      {p.category_label} · Kec. {p.region}
                    </p>
                  </div>
                  <Plus className="h-4 w-4 shrink-0 text-[#047857]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
