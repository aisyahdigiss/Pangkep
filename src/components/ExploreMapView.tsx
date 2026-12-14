import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  Anchor,
  ArrowRight,
  Crosshair,
  Heart,
  Layers,
  MapPin,
  Navigation,
  Plus,
  RotateCcw,
  Search,
  Star,
  X,
} from "lucide-react";
import type { Place } from "../types";
import {
  PANGKEP_CENTER,
  formatTravelEstimate,
  getGoogleMapsNavigateUrl,
  getGoogleMapsPierNavigateUrl,
  haversineKm,
  isIslandLocation,
} from "../utils/maps";

interface ExploreMapViewProps {
  places: Place[];
  focusedPlaceId?: number | null;
  onClearFocus?: () => void;
  favoriteIds: number[];
  onToggleFavorite: (placeId: number) => void;
  onSelectPlace: (place: Place) => void;
  onAddToItinerary: (place: Place) => void;
}

function getMarkerAppearance(place: Place): { color: string; svg: string } {
  if (place.kind === "culinary") {
    return {
      color: "#D97706",
      svg: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>`,
    };
  }
  if (place.kind === "umkm") {
    return {
      color: "#075B43",
      svg: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`,
    };
  }
  if (place.category_slug === "wisata-bahari") {
    return {
      color: "#0284C7",
      svg: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/></svg>`,
    };
  }
  return {
    color: "#047857",
    svg: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>`,
  };
}

export function ExploreMapView({
  places,
  focusedPlaceId,
  onClearFocus,
  favoriteIds,
  onToggleFavorite,
  onSelectPlace,
  onAddToItinerary,
}: ExploreMapViewProps) {
  const [filterMode, setFilterMode] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(null);
  const [mapStyle, setMapStyle] = useState<"street" | "satellite">("street");
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [gpsStatus, setGpsStatus] = useState<"idle" | "loading" | "active" | "error">(
    "idle"
  );
  const [gpsMessage, setGpsMessage] = useState<string>("");

  const mapRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const dirItemRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const filteredPlaces = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = places.filter((p) => {
      if (filterMode === "popular" && p.is_popular !== 1) return false;
      if (filterMode === "destination" && p.kind !== "destination") return false;
      if (filterMode === "culinary" && p.kind !== "culinary") return false;
      if (filterMode === "umkm" && p.kind !== "umkm") return false;
      if (q) {
        const hay = `${p.name} ${p.region} ${p.category_label} ${p.address}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (userLocation) {
      return [...list].sort(
        (a, b) =>
          haversineKm(userLocation.lat, userLocation.lng, a.lat, a.lng) -
          haversineKm(userLocation.lat, userLocation.lng, b.lat, b.lng)
      );
    }
    return list;
  }, [places, filterMode, searchQuery, userLocation]);

  // Initialize Leaflet map once + ResizeObserver to guarantee crisp tiles
  useEffect(() => {
    const el = mapRef.current;
    if (!el || leafletMapRef.current) return;

    const map = L.map(el, {
      center: [PANGKEP_CENTER.lat, PANGKEP_CENTER.lng],
      zoom: 11,
      zoomControl: false,
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    const baseLayer = L.tileLayer(
      "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }
    ).addTo(map);

    const group = L.layerGroup().addTo(map);
    const userGroup = L.layerGroup().addTo(map);

    leafletMapRef.current = map;
    tileLayerRef.current = baseLayer;
    layerGroupRef.current = group;
    userLayerRef.current = userGroup;

    const timer = setTimeout(() => map.invalidateSize(), 150);
    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(el);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
      map.remove();
      leafletMapRef.current = null;
      tileLayerRef.current = null;
      layerGroupRef.current = null;
      userLayerRef.current = null;
    };
  }, []);

  // Switch between Street and Satellite tiles
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const url =
      mapStyle === "satellite"
        ? "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
        : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
    const attribution =
      mapStyle === "satellite"
        ? "Tiles &copy; Esri"
        : "&copy; OpenStreetMap contributors";

    const nextTile = L.tileLayer(url, { attribution, maxZoom: 19 }).addTo(map);
    nextTile.bringToBack();
    tileLayerRef.current = nextTile;
  }, [mapStyle]);

  // Focus specific place when coming from Detail or Home, or reset when cleared
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!focusedPlaceId) {
      setSelectedPlace(null);
      if (map && places.length > 0) {
        const bounds = L.latLngBounds(
          places.map((p) => [p.lat, p.lng] as [number, number])
        );
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
      }
      return;
    }

    const found = places.find((p) => p.id === focusedPlaceId);
    if (found) {
      setFilterMode("all");
      setSearchQuery("");
      setSelectedPlace(found);
      if (map) {
        map.invalidateSize();
        map.flyTo([found.lat, found.lng], 13, { duration: 0.55 });
      }
      setTimeout(() => {
        dirItemRefs.current[found.id]?.scrollIntoView({
          block: "nearest",
          behavior: "smooth",
        });
      }, 120);
    }
  }, [focusedPlaceId, places]);

  // Render place markers
  useEffect(() => {
    const group = layerGroupRef.current;
    const map = leafletMapRef.current;
    if (!group || !map) return;

    group.clearLayers();

    for (const place of filteredPlaces) {
      const isSelected = selectedPlace?.id === place.id;
      const { color, svg } = getMarkerAppearance(place);
      const size = isSelected ? 42 : 34;

      const icon = L.divIcon({
        className: "pangkep-custom-marker",
        html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:${
          isSelected ? "3.5px solid #EAF4EF" : "2.5px solid #FFFFFF"
        };box-shadow:0 6px 16px rgba(7,91,67,0.32);display:flex;align-items:center;justify-content:center;transition:transform 150ms ease;">${svg}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const marker = L.marker([place.lat, place.lng], {
        icon,
        zIndexOffset: isSelected ? 500 : 0,
      });

      marker.bindTooltip(place.name, {
        direction: "top",
        offset: [0, -16],
        opacity: 0.95,
      });

      marker.on("click", () => {
        setSelectedPlace(place);
        map.panTo([place.lat, place.lng], { animate: true });
        dirItemRefs.current[place.id]?.scrollIntoView({
          block: "nearest",
          behavior: "smooth",
        });
      });

      marker.addTo(group);
    }
  }, [filteredPlaces, selectedPlace]);

  // Render User GPS Marker + Line to Selected Place
  useEffect(() => {
    const userGroup = userLayerRef.current;
    const map = leafletMapRef.current;
    if (!userGroup || !map) return;

    userGroup.clearLayers();

    if (userLocation) {
      const userIcon = L.divIcon({
        className: "pangkep-custom-marker",
        html: `<div style="width:20px;height:20px;border-radius:9999px;background:#0284C7;border:3px solid #FFFFFF;box-shadow:0 0 0 6px rgba(2,132,199,0.22);"></div>`,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });

      L.marker([userLocation.lat, userLocation.lng], {
        icon: userIcon,
        zIndexOffset: 600,
      })
        .bindTooltip("Lokasi Anda Saat Ini", { direction: "top", offset: [0, -10] })
        .addTo(userGroup);

      if (selectedPlace) {
        L.polyline(
          [
            [userLocation.lat, userLocation.lng],
            [selectedPlace.lat, selectedPlace.lng],
          ],
          {
            color: "#075B43",
            weight: 3.5,
            dashArray: "7 7",
            opacity: 0.85,
          }
        ).addTo(userGroup);
      }
    }
  }, [userLocation, selectedPlace]);

  const handleRequestGps = () => {
    if (!("geolocation" in navigator)) {
      setGpsStatus("error");
      setGpsMessage("Perangkat/browser ini tidak mendukung deteksi lokasi GPS.");
      return;
    }
    setGpsStatus("loading");
    setGpsMessage("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(coords);
        setGpsStatus("active");
        setGpsMessage("GPS aktif · Jarak dihitung dari posisi Anda");
        if (selectedPlace && leafletMapRef.current) {
          const bounds = L.latLngBounds([
            [coords.lat, coords.lng],
            [selectedPlace.lat, selectedPlace.lng],
          ]);
          leafletMapRef.current.fitBounds(bounds, { padding: [56, 56], maxZoom: 14 });
        } else {
          leafletMapRef.current?.setView([coords.lat, coords.lng], 12, {
            animate: true,
          });
        }
      },
      () => {
        setGpsStatus("error");
        setGpsMessage(
          "Izin lokasi ditolak atau belum tersedia. Anda tetap bisa navigasi langsung lewat Google Maps."
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleResetView = () => {
    onClearFocus?.();
    setFilterMode("all");
    setSearchQuery("");
    setSelectedPlace(null);
    const map = leafletMapRef.current;
    if (!map) return;
    if (places.length > 0) {
      const bounds = L.latLngBounds(
        places.map((p) => [p.lat, p.lng] as [number, number])
      );
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 });
    } else {
      map.setView([PANGKEP_CENTER.lat, PANGKEP_CENTER.lng], 11, { animate: true });
    }
  };

  const handleFocusPlace = (place: Place) => {
    setSelectedPlace(place);
    const map = leafletMapRef.current;
    if (!map) return;
    if (userLocation) {
      const bounds = L.latLngBounds([
        [userLocation.lat, userLocation.lng],
        [place.lat, place.lng],
      ]);
      map.fitBounds(bounds, { padding: [56, 56], maxZoom: 13 });
    } else {
      map.flyTo([place.lat, place.lng], 13, { duration: 0.5 });
    }
  };

  const selectedDistanceKm = useMemo(() => {
    if (!selectedPlace) return null;
    const ref = userLocation || PANGKEP_CENTER;
    return haversineKm(ref.lat, ref.lng, selectedPlace.lat, selectedPlace.lng);
  }, [selectedPlace, userLocation]);

  const selectedIsIsland = selectedPlace
    ? isIslandLocation(selectedPlace.region, selectedPlace.name)
    : false;

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#172B25]">
            Peta Lokasi Pangkep
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Pilih titik lokasi untuk melihat detail atau langsung navigasi ke Google Maps.
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#172B25]/8 bg-white p-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all", label: "Semua" },
            { id: "destination", label: "Wisata" },
            { id: "culinary", label: "Kuliner" },
            { id: "umkm", label: "UMKM" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`min-h-[36px] rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                filterMode === tab.id
                  ? "bg-[#075B43] text-white"
                  : "bg-[#F5F5F0] text-[#64748B] hover:text-[#172B25]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 md:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari lokasi atau kecamatan..."
              className="h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F5F5F0] pr-8 pl-9 text-xs text-[#172B25] placeholder:text-[#64748B] focus:border-[#075B43] focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Hapus pencarian peta"
                onClick={() => setSearchQuery("")}
                className="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#64748B] hover:bg-[#172B25]/10 hover:text-[#172B25]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleRequestGps}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold whitespace-nowrap transition-colors ${
              gpsStatus === "active"
                ? "bg-[#EAF4EF] text-[#075B43] ring-1 ring-[#075B43]/30"
                : "bg-[#075B43] text-white hover:bg-[#054533]"
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
            <span>
              {gpsStatus === "loading"
                ? "Mencari GPS..."
                : gpsStatus === "active"
                  ? "GPS Aktif"
                  : "Lokasi Saya"}
            </span>
          </button>
        </div>
      </div>

      {gpsMessage && (
        <div
          className={`rounded-xl px-4 py-2 text-xs font-medium ${
            gpsStatus === "error"
              ? "bg-amber-50 text-amber-900"
              : "bg-[#EAF4EF] text-[#075B43]"
          }`}
        >
          {gpsMessage}
        </div>
      )}

      {/* Map + Interactive Directory Split */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Map Canvas */}
        <div className="relative overflow-hidden rounded-3xl border border-[#172B25]/10 bg-white shadow-sm lg:col-span-8">
          <div ref={mapRef} className="h-[460px] w-full md:h-[580px]" />

          {/* Floating Top Controls */}
          <div className="absolute top-3.5 left-3.5 z-[400] flex flex-wrap items-center gap-2">
            <div className="rounded-xl bg-white/95 px-3 py-2 text-xs font-semibold text-[#172B25] shadow-md backdrop-blur-md tabular-nums">
              {filteredPlaces.length} lokasi
            </div>

            <button
              type="button"
              onClick={() =>
                setMapStyle((s) => (s === "street" ? "satellite" : "street"))
              }
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-white/95 px-3 py-1.5 text-xs font-bold text-[#172B25] shadow-md backdrop-blur-md hover:bg-[#EAF4EF] hover:text-[#075B43]"
            >
              <Layers className="h-3.5 w-3.5 text-[#075B43]" />
              <span>{mapStyle === "street" ? "Satelit" : "Peta Jalan"}</span>
            </button>

            <button
              type="button"
              onClick={handleResetView}
              title="Tampilkan seluruh wilayah Pangkep"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-white/95 px-3 py-1.5 text-xs font-bold text-[#172B25] shadow-md backdrop-blur-md hover:bg-[#EAF4EF] hover:text-[#075B43]"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#075B43]" />
              <span>Reset</span>
            </button>
          </div>

          {/* Selected Place Preview Card with Direct Google Maps Navigation */}
          {selectedPlace && (
            <div className="absolute right-3.5 bottom-3.5 left-3.5 z-[450] overflow-hidden rounded-2xl border border-[#172B25]/10 bg-white shadow-2xl md:top-3.5 md:bottom-auto md:left-auto md:w-96">
              <div className="flex gap-3 p-3.5">
                <img
                  src={selectedPlace.image_url}
                  alt={selectedPlace.name}
                  referrerPolicy="no-referrer"
                  className="h-20 w-24 shrink-0 rounded-xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="truncate text-[11px] font-semibold text-[#075B43]">
                      {selectedPlace.category_label}
                    </span>
                    <button
                      type="button"
                      aria-label="Tutup pratinjau"
                      onClick={() => setSelectedPlace(null)}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F5F5F0] text-[#64748B] hover:text-[#172B25]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <h3 className="mt-0.5 line-clamp-1 text-sm font-bold text-[#172B25]">
                    {selectedPlace.name}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className="flex items-center gap-1 font-bold text-[#172B25] tabular-nums">
                      <Star className="h-3.5 w-3.5 fill-[#D97706] text-[#D97706]" />
                      {selectedPlace.avg_rating > 0
                        ? selectedPlace.avg_rating.toFixed(1)
                        : "Baru"}
                    </span>
                    <span className="text-[#64748B]">· Kec. {selectedPlace.region}</span>
                  </div>
                  {selectedDistanceKm !== null && (
                    <p className="mt-0.5 text-[11px] font-medium text-[#075B43] tabular-nums">
                      {selectedDistanceKm} km ({formatTravelEstimate(selectedDistanceKm, selectedIsIsland)})
                      {userLocation ? " dari lokasi Anda" : " dari Pusat Pangkajene"}
                    </p>
                  )}
                </div>
              </div>

              {selectedIsIsland && (
                <div className="border-t border-[#172B25]/6 bg-sky-50/80 px-3.5 py-2 text-[11px] text-sky-900">
                  Destinasi kepulauan Spermonde — penyeberangan laut umumnya melalui Dermaga Maccini Baji.
                </div>
              )}

              <div className="space-y-2 border-t border-[#172B25]/6 bg-[#EAF4EF]/65 p-3">
                {/* Primary Direct Navigation CTA */}
                <div className="flex gap-2">
                  <a
                    href={getGoogleMapsNavigateUrl(selectedPlace, userLocation)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#075B43] px-3.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#054533]"
                  >
                    <Navigation className="h-4 w-4" />
                    <span>Navigasi Google Maps</span>
                  </a>
                  {selectedIsIsland && (
                    <a
                      href={getGoogleMapsPierNavigateUrl(userLocation)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Arahkan ke Dermaga Keberangkatan Maccini Baji"
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#075B43]/30 bg-white px-3 text-xs font-bold text-[#075B43] hover:bg-[#EAF4EF]"
                    >
                      <Anchor className="h-3.5 w-3.5" />
                      <span>Ke Dermaga</span>
                    </a>
                  )}
                </div>

                {/* Secondary Map Card Actions */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Simpan favorit"
                    onClick={() => onToggleFavorite(selectedPlace.id)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#172B25]/12 bg-white text-[#172B25]"
                  >
                    <Heart
                      className={`h-4 w-4 ${
                        favoriteIds.includes(selectedPlace.id)
                          ? "fill-[#075B43] text-[#075B43]"
                          : "text-[#172B25]"
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddToItinerary(selectedPlace)}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl border border-[#172B25]/12 bg-white px-3 text-xs font-semibold text-[#172B25] hover:bg-[#F5F5F0]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Tambah ke Rute</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectPlace(selectedPlace)}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl border border-[#075B43]/25 bg-white px-3 text-xs font-bold text-[#075B43] hover:bg-[#EAF4EF]"
                  >
                    <span>Lihat Detail</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Interactive Place Directory Panel with Direct Navigation per Item */}
        <aside className="flex flex-col overflow-hidden rounded-3xl border border-[#172B25]/10 bg-white lg:col-span-4 lg:h-[580px]">
          <div className="border-b border-[#172B25]/8 px-4 py-3.5">
            <h2 className="text-sm font-extrabold text-[#172B25]">
              Daftar Lokasi &amp; Akses Cepat
            </h2>
            <p className="text-[11px] text-[#64748B]">
              {userLocation
                ? "Diurutkan dari lokasi terdekat Anda"
                : "Ketuk lokasi untuk lihat pin atau tekan Navigasi ke Google Maps"}
            </p>
          </div>

          <div className="max-h-[380px] flex-1 divide-y divide-[#172B25]/6 overflow-y-auto lg:max-h-none">
            {filteredPlaces.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#64748B]">
                <p>Tidak ada titik lokasi yang sesuai dengan pencarian.</p>
                <button
                  type="button"
                  onClick={handleResetView}
                  className="mt-3 rounded-xl bg-[#EAF4EF] px-3.5 py-2 text-xs font-bold text-[#075B43] hover:bg-[#075B43] hover:text-white"
                >
                  Tampilkan Semua Lokasi
                </button>
              </div>
            ) : (
              filteredPlaces.map((place) => {
                const isSelected = selectedPlace?.id === place.id;
                const ref = userLocation || PANGKEP_CENTER;
                const dist = haversineKm(ref.lat, ref.lng, place.lat, place.lng);
                return (
                  <div
                    key={place.id}
                    ref={(el) => {
                      dirItemRefs.current[place.id] = el;
                    }}
                    className={`flex items-center gap-3 p-3 transition-colors ${
                      isSelected ? "bg-[#EAF4EF]/80" : "hover:bg-[#F5F5F0]/70"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleFocusPlace(place)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <img
                        src={place.image_url}
                        alt={place.name}
                        referrerPolicy="no-referrer"
                        className="h-14 w-14 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-[#172B25]">
                          {place.name}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-[#64748B]">
                          {place.category_label} · Kec. {place.region}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-[#075B43] tabular-nums">
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span>
                            {dist} km{userLocation ? " dari Anda" : ""}
                          </span>
                        </p>
                      </div>
                    </button>

                    <a
                      href={getGoogleMapsNavigateUrl(place, userLocation)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Navigasi Google Maps ke ${place.name}`}
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-[#075B43]/20 bg-[#EAF4EF] px-2.5 text-[11px] font-semibold text-[#075B43] transition-colors hover:bg-[#075B43] hover:text-white"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      <span>Navigasi</span>
                    </a>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
