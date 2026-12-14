import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  ArrowRight,
  Clock,
  ExternalLink,
  Landmark,
  MapPin,
  Mountain,
  Route,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Utensils,
  Waves,
} from "lucide-react";
import type {
  AppPage,
  ItineraryPreset,
  Place,
  RegionalEvent,
  Story,
  UserProfile,
} from "../types";
import { getGoogleMapsMultiStopUrl } from "../utils/maps";
import { PlaceCard } from "./PlaceCard";
import { PreferenceMatcherModal } from "./PreferenceMatcherModal";

interface HomeViewProps {
  places: Place[];
  stories?: Story[];
  events?: RegionalEvent[];
  regions?: string[];
  user: UserProfile | null;
  favoriteIds: number[];
  likedIds: number[];
  dislikedIds: number[];
  onSetPreferenceFeedback: (placeId: number, status: "like" | "dislike" | "none") => void;
  onToggleFavorite: (id: number) => void;
  onSelectPlace: (place: Place) => void;
  onUseItineraryPreset: (preset: ItineraryPreset) => void;
  onNavigate: (
    page: AppPage,
    opts?: {
      kind?: string;
      category?: string;
      q?: string;
      region?: string;
      localGemsOnly?: boolean;
    }
  ) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseInterests(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function HomeView({
  places,
  user,
  favoriteIds,
  likedIds,
  dislikedIds,
  onSetPreferenceFeedback,
  onToggleFavorite,
  onSelectPlace,
  onUseItineraryPreset,
  onNavigate,
}: HomeViewProps) {
  const [heroSearch, setHeroSearch] = useState("");
  const [showPreferenceModal, setShowPreferenceModal] = useState(false);
  const [selectedPresetIdx, setSelectedPresetIdx] = useState(0);

  const previewMapRef = useRef<HTMLDivElement | null>(null);
  const previewLeafletRef = useRef<L.Map | null>(null);
  const previewLayerRef = useRef<L.LayerGroup | null>(null);

  const hour = new Date().getHours();
  const greeting =
    hour < 11
      ? "Selamat pagi"
      : hour < 15
        ? "Selamat siang"
        : hour < 18
          ? "Selamat sore"
          : "Selamat malam";

  // 1. Destinasi Pilihan — unggulan wisata Pangkep
  const featuredDestinations = useMemo(() => {
    return places
      .filter((p) => p.kind === "destination" && !dislikedIds.includes(p.id))
      .slice()
      .sort((a, b) => b.is_popular - a.is_popular || b.avg_rating - a.avg_rating || b.view_count - a.view_count)
      .slice(0, 4);
  }, [places, dislikedIds]);

  // 2. Jelajahi Berdasarkan Kategori — wisata alam, bahari, budaya, kuliner
  const categoryTiles = useMemo(() => {
    const alamCount = places.filter((p) => p.category_slug === "wisata-alam").length;
    const bahariCount = places.filter((p) => p.category_slug === "wisata-bahari").length;
    const budayaCount = places.filter(
      (p) => p.category_slug === "wisata-budaya" || p.category_slug === "geosite-geopark"
    ).length;
    const kulinerCount = places.filter((p) => p.kind === "culinary").length;

    return [
      {
        id: "alam",
        label: "Wisata Alam",
        subtitle: `${alamCount} lokasi`,
        icon: Mountain,
        tileBg: "bg-[#EAF4EF]",
        iconColor: "text-[#075B43]",
        filter: { kind: "destination", category: "wisata-alam" },
      },
      {
        id: "bahari",
        label: "Wisata Bahari",
        subtitle: `${bahariCount} pulau & pantai`,
        icon: Waves,
        tileBg: "bg-[#E0F2FE]",
        iconColor: "text-[#0284C7]",
        filter: { kind: "destination", category: "wisata-bahari" },
      },
      {
        id: "budaya",
        label: "Budaya & Geopark",
        subtitle: `${budayaCount} situs`,
        icon: Landmark,
        tileBg: "bg-[#EDE9FE]",
        iconColor: "text-[#6D28D9]",
        filter: { kind: "destination", category: "geosite-geopark" },
      },
      {
        id: "kuliner",
        label: "Kuliner Khas",
        subtitle: `${kulinerCount} sajian`,
        icon: Utensils,
        tileBg: "bg-[#FEF3C7]",
        iconColor: "text-[#D97706]",
        filter: { kind: "culinary" },
      },
    ];
  }, [places]);

  // 3. Rekomendasi Untukmu — berdasarkan minat pengguna
  const personalizedRecommendations = useMemo(() => {
    const userPrefs = user?.preferences ?? [];
    const likedTags = new Set<string>(userPrefs.map((x) => x.toLowerCase()));
    const likedRegions = new Set<string>();

    places
      .filter((p) => likedIds.includes(p.id))
      .forEach((p) => {
        likedRegions.add(p.region);
        parseInterests(p.interests_json).forEach((t) => likedTags.add(t.toLowerCase()));
      });

    const scored = places
      .filter((p) => !dislikedIds.includes(p.id))
      .map((p) => {
        const pTags = parseInterests(p.interests_json).map((t) => t.toLowerCase());
        const directLike = likedIds.includes(p.id);
        const matchedTags = pTags.filter((t) => likedTags.has(t));
        const sameRegion = likedRegions.has(p.region);

        let score = p.avg_rating * 10 + p.is_popular * 6 + p.is_local_gem * 3;
        if (directLike) score += 45;
        score += matchedTags.length * 18;
        if (sameRegion) score += 8;

        let reason = "Pilihan favorit wisatawan Pangkep";
        if (directLike) {
          reason = "Sesuai kartu yang Anda sukai";
        } else if (matchedTags.length > 0) {
          reason = `Cocok dengan minat ${matchedTags[0]}`;
        } else if (p.is_local_gem === 1) {
          reason = "Permata tersembunyi lokal";
        } else if (p.kind === "culinary") {
          reason = "Rekomendasi kuliner autentik";
        }

        return { place: p, score, reason };
      })
      .sort((a, b) => b.score - a.score);

    return scored.slice(0, 4);
  }, [places, user, likedIds, dislikedIds]);

  // 4. Kuliner Khas Pangkep
  const culinaryShowcase = useMemo(() => {
    return places
      .filter((p) => p.kind === "culinary" && !dislikedIds.includes(p.id))
      .slice()
      .sort((a, b) => b.is_popular - a.is_popular || b.avg_rating - a.avg_rating)
      .slice(0, 3);
  }, [places, dislikedIds]);

  // 5. UMKM Lokal
  const umkmShowcase = useMemo(() => {
    return places
      .filter((p) => p.kind === "umkm" && !dislikedIds.includes(p.id))
      .slice()
      .sort((a, b) => b.is_popular - a.is_popular || b.avg_rating - a.avg_rating)
      .slice(0, 3);
  }, [places, dislikedIds]);

  // 6. Inspirasi Itinerary — contoh perjalanan siap pakai atau disesuaikan
  const itineraryInspirations = useMemo(() => {
    const destAlam = places.filter(
      (p) => p.kind === "destination" && (p.category_slug === "wisata-alam" || p.category_slug === "geosite-geopark")
    );
    const destBahari = places.filter(
      (p) => p.kind === "destination" && p.category_slug === "wisata-bahari"
    );
    const destBudaya = places.filter(
      (p) => p.kind === "destination" && (p.category_slug === "wisata-budaya" || p.category_slug === "geosite-geopark")
    );
    const foods = places.filter((p) => p.kind === "culinary");
    const umkms = places.filter((p) => p.kind === "umkm");

    const buildPreset = (
      id: string,
      title: string,
      subtitle: string,
      durationDays: 1 | 2,
      interests: string[],
      pace: "santai" | "seimbang" | "eksploratif",
      budgetTier: "hemat" | "menengah",
      candidates: (Place | undefined)[]
    ) => {
      const uniqueStops: Place[] = [];
      const seen = new Set<number>();
      for (const item of candidates) {
        if (item && !seen.has(item.id)) {
          seen.add(item.id);
          uniqueStops.push(item);
        }
      }
      const preset: ItineraryPreset = {
        id,
        title,
        subtitle,
        durationDays,
        interests,
        pace,
        budgetTier,
        placeIds: uniqueStops.map((s) => s.id),
      };
      return { preset, stops: uniqueStops };
    };

    return [
      buildPreset(
        "karst-kuliner",
        "1 Hari Jelajah Karst & Kuliner",
        "Kombinasi gua prasejarah, mata air karst, sajian Sop Saudara, dan oleh-oleh khas Pangkep.",
        1,
        ["alam", "kuliner"],
        "seimbang",
        "hemat",
        [destAlam[0], destAlam[1], foods[0], umkms[0]]
      ),
      buildPreset(
        "bahari-senja",
        "2 Hari Pulau Spermonde & Pesisir",
        "Menyeberang ke gugusan pulau pasir putih, kuliner ikan bakar pesisir, dan belanja kriya lokal.",
        2,
        ["bahari", "kuliner"],
        "santai",
        "menengah",
        [destBahari[0], destBahari[1] || destAlam[0], foods[1] || foods[0], umkms[1] || umkms[0]]
      ),
      buildPreset(
        "budaya-umkm",
        "1 Hari Warisan Geopark & UMKM",
        "Menyusuri jejak budaya Pangkep, singgah ke rumah makan tradisional, dan mendukung pengrajin lokal.",
        1,
        ["budaya", "kuliner"],
        "seimbang",
        "hemat",
        [destBudaya[0] || destAlam[0], foods[2] || foods[0], umkms[0], umkms[1]]
      ),
    ].filter((item) => item.stops.length > 0);
  }, [places]);

  const activeInspiration = itineraryInspirations[selectedPresetIdx] || itineraryInspirations[0] || null;

  // Render interactive route preview map for Inspirasi Itinerary
  useEffect(() => {
    const el = previewMapRef.current;
    if (!el) return;
    if (previewLeafletRef.current) {
      previewLeafletRef.current.remove();
      previewLeafletRef.current = null;
      previewLayerRef.current = null;
    }

    const map = L.map(el, {
      center: [-4.845, 119.56],
      zoom: 11,
      zoomControl: false,
      scrollWheelZoom: false,
      attributionControl: false,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
    }).addTo(map);

    const layer = L.layerGroup().addTo(map);
    previewLeafletRef.current = map;
    previewLayerRef.current = layer;

    const timer = setTimeout(() => map.invalidateSize(), 150);
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(el);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
      map.remove();
      previewLeafletRef.current = null;
      previewLayerRef.current = null;
    };
  }, [itineraryInspirations.length]);

  useEffect(() => {
    const map = previewLeafletRef.current;
    const layer = previewLayerRef.current;
    if (!map || !layer || !activeInspiration) return;

    layer.clearLayers();
    const coords: [number, number][] = [];

    activeInspiration.stops.forEach((stop, index) => {
      coords.push([stop.lat, stop.lng]);
      const safeImg = escapeHtml(stop.image_url);
      const safeName = escapeHtml(stop.name);
      const icon = L.divIcon({
        className: "pangkep-itinerary-photo-pin",
        html: `<div style="position:relative;width:44px;height:44px;border-radius:12px;border:2.5px solid #ffffff;box-shadow:0 6px 16px rgba(7,91,67,0.28);overflow:hidden;background:#075B43;">
          <img src="${safeImg}" alt="${safeName}" style="width:100%;height:100%;object-fit:cover;display:block;" />
          <span style="position:absolute;top:-2px;right:-2px;width:20px;height:20px;border-radius:9999px;background:#075B43;border:2px solid #ffffff;color:#ffffff;font-size:10px;font-weight:800;display:flex;align-items:center;justify-content:center;">${index + 1}</span>
        </div>`,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      });

      const marker = L.marker([stop.lat, stop.lng], { icon }).addTo(layer);
      marker.bindTooltip(`${index + 1}. ${stop.name}`, {
        direction: "top",
        offset: [0, -18],
      });
      marker.on("click", () => onSelectPlace(stop));
    });

    if (coords.length > 1) {
      L.polyline(coords, {
        color: "#0284C7",
        weight: 3.5,
        dashArray: "7 7",
        opacity: 0.9,
      }).addTo(layer);
    }

    if (coords.length > 0) {
      const bounds = L.latLngBounds(coords);
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 12 });
      setTimeout(() => map.invalidateSize(), 100);
    }
  }, [activeInspiration, onSelectPlace]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onNavigate("explore", { q: heroSearch.trim() });
  };

  const activeMapStopUrl = useMemo(() => {
    if (!activeInspiration || activeInspiration.stops.length === 0) return "";
    return getGoogleMapsMultiStopUrl(
      activeInspiration.stops.map((s) => ({
        lat: s.lat,
        lng: s.lng,
        name: s.name,
        region: s.region,
      }))
    );
  }, [activeInspiration]);

  return (
    <div className="space-y-12 pb-12">
      {/* Compact Emerald Hero Header & Search (inspired by visual references) */}
      <section className="overflow-hidden rounded-3xl bg-[#075B43] text-white shadow-sm">
        <div className="relative p-5 sm:p-8 lg:grid lg:grid-cols-12 lg:items-center lg:gap-8 lg:p-10">
          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-medium text-[#D1FAE5]">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span>Kabupaten Pangkep, Sulawesi Selatan · {greeting}{user ? `, ${user.name}` : ""}</span>
              </div>

              <button
                type="button"
                onClick={() => setShowPreferenceModal(true)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white/15 px-3.5 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-white/25 lg:hidden"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Atur Minat ({likedIds.length})</span>
              </button>
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight text-balance sm:text-4xl lg:leading-[1.15]">
              Temukan Pesona Wisata &amp; Kuliner Pangkep
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-[#EAF4EF]/90">
              Jelajahi gugusan karst kelas dunia, pulau tropis Spermonde, sajian khas daerah, produk UMKM warga, hingga rute perjalanan siap pakai.
            </p>

            {/* Clean Integrated White Search Bar */}
            <form onSubmit={handleSearchSubmit} className="relative max-w-xl pt-1">
              <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
              <input
                type="search"
                value={heroSearch}
                onChange={(e) => setHeroSearch(e.target.value)}
                placeholder="Cari destinasi, kuliner khas, atau kecamatan..."
                className="h-12 w-full rounded-2xl bg-white pr-28 pl-11 text-sm text-[#172B25] placeholder:text-[#64748B] shadow-md shadow-black/10 focus:ring-2 focus:ring-[#EAF4EF] focus:outline-none"
              />
              <div className="absolute top-2.5 right-1.5 flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Atur kartu minat"
                  title="Atur Kartu Minat"
                  onClick={() => setShowPreferenceModal(true)}
                  className="hidden h-9 w-9 items-center justify-center rounded-xl text-[#075B43] transition-colors hover:bg-[#EAF4EF] sm:inline-flex"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </button>
                <button
                  type="submit"
                  className="h-9 rounded-xl bg-[#075B43] px-4 text-xs font-bold text-white transition-colors hover:bg-[#054533]"
                >
                  Cari
                </button>
              </div>
            </form>
          </div>

          {/* Right Highlight Image Preview (Desktop) */}
          <div className="mt-6 hidden lg:col-span-5 lg:mt-0 lg:block">
            <div className="relative h-64 overflow-hidden rounded-2xl border border-white/15 shadow-lg">
              <img
                src="/src/assets/images/rammang_rammang_hero_1797221897340.jpg"
                alt="Pegunungan Karst dan Alam Pangkep"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
              <div className="absolute right-4 bottom-4 left-4 flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#D1FAE5]">UNESCO Global Geopark</p>
                  <p className="text-sm font-bold text-white">Maros – Pangkep Karst &amp; Spermonde</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("map")}
                  className="shrink-0 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-[#075B43] transition-colors hover:bg-[#EAF4EF]"
                >
                  Buka Peta
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 1. Destinasi Pilihan */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-[#172B25] md:text-2xl">
              Destinasi Pilihan
            </h2>
            <p className="mt-0.5 text-sm text-[#64748B]">
              Tempat wisata unggulan Pangkep dari perbukitan karst hingga pulau eksotis.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("explore", { kind: "destination" })}
            className="shrink-0 text-sm font-bold text-[#075B43] hover:underline whitespace-nowrap"
          >
            Lihat semua
          </button>
        </div>

        <div className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
          {featuredDestinations.map((place) => (
            <PlaceCard
              key={place.id}
              place={place}
              variant="portrait"
              isFavorite={favoriteIds.includes(place.id)}
              onToggleFavorite={onToggleFavorite}
              onSelect={onSelectPlace}
            />
          ))}
        </div>
      </section>

      {/* 2. Jelajahi Berdasarkan Kategori */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-[#172B25] md:text-2xl">
              Jelajahi Berdasarkan Kategori
            </h2>
            <p className="mt-0.5 text-sm text-[#64748B]">
              Pilih suasana perjalanan yang ingin Anda telusuri di Pangkep.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          {categoryTiles.map((cat) => {
            const Icon = cat.icon;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onNavigate("explore", cat.filter)}
                className="group flex flex-col items-center rounded-2xl border border-[#172B25]/8 bg-white p-4 text-center transition-all duration-150 hover:-translate-y-0.5 hover:border-[#075B43]/30 hover:shadow-md sm:p-5"
              >
                <div
                  className={`flex h-14 w-14 items-center justify-center rounded-2xl ${cat.tileBg} ${cat.iconColor} transition-transform duration-150 group-hover:scale-105`}
                >
                  <Icon className="h-6 w-6" />
                </div>
                <span className="mt-3 text-sm font-bold text-[#172B25] group-hover:text-[#075B43]">
                  {cat.label}
                </span>
                <span className="mt-0.5 text-xs text-[#64748B] tabular-nums">
                  {cat.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Rekomendasi Untukmu */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-[#172B25] md:text-2xl">
              Rekomendasi Untukmu
            </h2>
            <p className="mt-0.5 text-sm text-[#64748B]">
              {likedIds.length > 0 || (user?.preferences?.length ?? 0) > 0
                ? "Disusun khusus mengikuti preferensi dan kartu minat Anda."
                : "Pilihan terbaik saat ini — atur minat agar rekomendasi makin personal."}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowPreferenceModal(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#EAF4EF] px-4 text-xs font-bold text-[#075B43] transition-colors hover:bg-[#075B43] hover:text-white whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Atur Minat ({likedIds.length})</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {personalizedRecommendations.map(({ place, reason }) => (
            <article
              key={place.id}
              onClick={() => onSelectPlace(place)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectPlace(place);
                }
              }}
              className="group flex cursor-pointer items-center gap-4 rounded-2xl border border-[#172B25]/8 bg-white p-3.5 transition-all duration-150 hover:border-[#075B43]/30 hover:shadow-md sm:p-4"
            >
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-[#EAF4EF] sm:h-28 sm:w-28">
                <img
                  src={place.image_url}
                  alt={place.name}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.src = "/src/assets/images/rammang_rammang_hero_1797221897340.jpg";
                  }}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>

              <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-[#075B43]">
                    {reason}
                  </p>
                  <h3 className="mt-0.5 line-clamp-1 text-base font-bold text-[#172B25] group-hover:text-[#075B43]">
                    {place.name}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B]">
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#075B43]" />
                      Kec. {place.region}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="flex items-center gap-1 tabular-nums">
                      <Clock className="h-3.5 w-3.5" />
                      {Math.max(1, Math.round(place.visit_duration_min / 60))} jam
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="flex items-center gap-1 font-semibold text-[#172B25] tabular-nums">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      {place.avg_rating > 0 ? place.avg_rating.toFixed(1) : "Baru"}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-[#172B25]/6 pt-2 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                  <div className="text-left sm:text-right">
                    <p className="text-[11px] text-[#64748B]">Estimasi</p>
                    <p className="text-sm font-extrabold text-[#075B43] tabular-nums">
                      {place.estimated_cost_idr > 0
                        ? `Rp${place.estimated_cost_idr.toLocaleString("id-ID")}`
                        : place.price_range || "Terbuka"}
                    </p>
                  </div>
                  <span className="inline-flex min-h-[36px] items-center rounded-xl bg-[#EAF4EF] px-3.5 text-xs font-bold text-[#075B43] transition-colors group-hover:bg-[#075B43] group-hover:text-white whitespace-nowrap">
                    Lihat Detail
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 4. Kuliner Khas Pangkep */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-[#172B25] md:text-2xl">
              Kuliner Khas Pangkep
            </h2>
            <p className="mt-0.5 text-sm text-[#64748B]">
              Sajian autentik mulai dari Sop Saudara, olahan bandeng, hingga jajanan lokal.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("explore", { kind: "culinary" })}
            className="shrink-0 text-sm font-bold text-[#075B43] hover:underline whitespace-nowrap"
          >
            Semua kuliner
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {culinaryShowcase.map((place) => (
            <PlaceCard
              key={place.id}
              place={place}
              compact
              isFavorite={favoriteIds.includes(place.id)}
              onToggleFavorite={onToggleFavorite}
              onSelect={onSelectPlace}
            />
          ))}
        </div>
      </section>

      {/* 5. UMKM Lokal */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-[#172B25] md:text-2xl">
              UMKM Lokal
            </h2>
            <p className="mt-0.5 text-sm text-[#64748B]">
              Dukung pengrajin dan produsen warga Pangkep lewat produk lokal pilihan.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("explore", { kind: "umkm" })}
            className="shrink-0 text-sm font-bold text-[#075B43] hover:underline whitespace-nowrap"
          >
            Semua UMKM
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {umkmShowcase.map((place) => (
            <PlaceCard
              key={place.id}
              place={place}
              compact
              isFavorite={favoriteIds.includes(place.id)}
              onToggleFavorite={onToggleFavorite}
              onSelect={onSelectPlace}
            />
          ))}
        </div>
      </section>

      {/* 6. Inspirasi Itinerary — contoh perjalanan siap pakai & dapat disesuaikan */}
      {activeInspiration && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-[#172B25] md:text-2xl">
                Inspirasi Itinerary
              </h2>
              <p className="mt-0.5 text-sm text-[#64748B]">
                Contoh rencana perjalanan siap pakai yang bisa langsung digunakan atau disesuaikan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("itinerary")}
              className="shrink-0 text-sm font-bold text-[#075B43] hover:underline whitespace-nowrap"
            >
              Buka Perencana Lengkap
            </button>
          </div>

          <div className="overflow-hidden rounded-3xl border border-[#172B25]/8 bg-white shadow-sm lg:grid lg:grid-cols-12 lg:items-stretch">
            {/* Left Route & Stop Sequence */}
            <div className="flex flex-col justify-between p-5 sm:p-7 lg:col-span-6">
              <div className="space-y-5">
                {/* Preset Tabs */}
                <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
                  {itineraryInspirations.map((item, idx) => {
                    const active = idx === selectedPresetIdx;
                    return (
                      <button
                        key={item.preset.id}
                        type="button"
                        onClick={() => setSelectedPresetIdx(idx)}
                        className={`min-h-[38px] shrink-0 rounded-xl px-3.5 text-xs font-bold transition-colors whitespace-nowrap ${
                          active
                            ? "bg-[#075B43] text-white"
                            : "bg-[#F5F5F0] text-[#64748B] hover:bg-[#EAF4EF] hover:text-[#075B43]"
                        }`}
                      >
                        {item.preset.title}
                      </button>
                    );
                  })}
                </div>

                <div>
                  <h3 className="text-lg font-extrabold text-[#172B25] sm:text-xl">
                    {activeInspiration.preset.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B] sm:text-sm">
                    {activeInspiration.preset.subtitle}
                  </p>
                </div>

                {/* Numbered Stop List (inspired by Trips UI reference) */}
                <div className="space-y-2.5">
                  {activeInspiration.stops.map((stop, idx) => (
                    <div
                      key={stop.id}
                      onClick={() => onSelectPlace(stop)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelectPlace(stop);
                        }
                      }}
                      className="group flex cursor-pointer items-center gap-3 rounded-2xl border border-[#172B25]/8 bg-[#F8FAF9] p-2.5 transition-colors hover:border-[#075B43]/30 hover:bg-white"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#075B43] text-xs font-extrabold text-white tabular-nums">
                        {idx + 1}
                      </span>
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-[#EAF4EF]">
                        <img
                          src={stop.image_url}
                          alt={stop.name}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.src = "/src/assets/images/rammang_rammang_hero_1797221897340.jpg";
                          }}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[#172B25] group-hover:text-[#075B43]">
                          {stop.name}
                        </p>
                        <p className="truncate text-xs text-[#64748B]">
                          {stop.category_label} · Kec. {stop.region}
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#64748B] transition-transform group-hover:translate-x-0.5 group-hover:text-[#075B43]" />
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3 pt-4 border-t border-[#172B25]/8">
                <button
                  type="button"
                  onClick={() => onUseItineraryPreset(activeInspiration.preset)}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#075B43] px-5 text-xs font-bold text-white transition-colors hover:bg-[#054533] whitespace-nowrap sm:flex-initial"
                >
                  <Route className="h-4 w-4" />
                  <span>Gunakan &amp; Sesuaikan</span>
                </button>

                {activeMapStopUrl && (
                  <a
                    href={activeMapStopUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#172B25]/15 bg-white px-4 text-xs font-bold text-[#172B25] transition-colors hover:bg-[#EAF4EF] hover:text-[#075B43] whitespace-nowrap"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>Buka Rute Maps</span>
                  </a>
                )}
              </div>
            </div>

            {/* Right Interactive Route Map Preview */}
            <div className="relative min-h-[300px] bg-[#EAF4EF] lg:col-span-6 lg:min-h-[420px]">
              <div ref={previewMapRef} className="h-full min-h-[300px] w-full lg:min-h-[420px]" />
              <div className="pointer-events-none absolute right-4 bottom-4 left-4 z-[400] flex items-center justify-between gap-3 rounded-2xl bg-white/95 px-4 py-3 shadow-md backdrop-blur-sm">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#075B43]">
                    {activeInspiration.preset.durationDays} Hari · {activeInspiration.stops.length} Pemberhentian
                  </p>
                  <p className="truncate text-[11px] text-[#64748B]">
                    Klik foto pin pada peta untuk melihat informasi lokasi
                  </p>
                </div>
                <span className="shrink-0 text-xs font-extrabold text-[#172B25] tabular-nums">
                  Siap pakai
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Interactive Preference Matcher Modal */}
      {showPreferenceModal && (
        <PreferenceMatcherModal
          places={places}
          likedIds={likedIds}
          dislikedIds={dislikedIds}
          onSetFeedback={onSetPreferenceFeedback}
          onClose={() => setShowPreferenceModal(false)}
        />
      )}
    </div>
  );
}
