import { useEffect, useMemo, useState } from "react";
import { Compass, LayoutGrid, List, MapPin, MessageCircle, RotateCcw, Search, Store } from "lucide-react";
import { api } from "../api";
import type { Category, Place, UmkmStore } from "../types";
import { isValidWaNumber, normalizeWaNumber, resolveOrderWaTarget } from "../lib/waNumber";
import { PlaceCard } from "./PlaceCard";

interface ExploreViewProps {
  places: Place[];
  categories: Category[];
  regions: string[];
  favoriteIds: number[];
  initialFilter?: {
    kind?: string;
    category?: string;
    region?: string;
    q?: string;
    localGemsOnly?: boolean;
  };
  loading: boolean;
  onToggleFavorite: (id: number) => void;
  onSelectPlace: (place: Place) => void;
}

export function ExploreView({
  places,
  categories,
  regions,
  favoriteIds,
  initialFilter,
  loading,
  onToggleFavorite,
  onSelectPlace,
}: ExploreViewProps) {
  const [kind, setKind] = useState<string>(initialFilter?.kind || "all");
  const [category, setCategory] = useState<string>(initialFilter?.category || "all");
  const [region, setRegion] = useState<string>(initialFilter?.region || "all");
  const [minRating, setMinRating] = useState<number>(0);
  const [sort, setSort] = useState<string>("popular");
  const [query, setQuery] = useState<string>(initialFilter?.q || "");
  const [onlyLocalGems, setOnlyLocalGems] = useState<boolean>(
    Boolean(initialFilter?.localGemsOnly)
  );
  const [layoutMode, setLayoutMode] = useState<"grid" | "list">("grid");
  const [stores, setStores] = useState<UmkmStore[]>([]);

  useEffect(() => {
    api
      .getUmkmCatalog()
      .then((res) => setStores(res.stores))
      .catch(() => setStores([]));
  }, []);

  useEffect(() => {
    if (initialFilter) {
      setKind(initialFilter.kind || "all");
      setCategory(initialFilter.category || "all");
      setRegion(initialFilter.region || "all");
      setMinRating(0);
      setQuery(initialFilter.q || "");
      setOnlyLocalGems(Boolean(initialFilter.localGemsOnly));
    }
  }, [initialFilter]);

  const availableCategories = useMemo(() => {
    if (kind === "destination") return categories.filter((c) => c.group_type === "wisata");
    if (kind === "culinary") return categories.filter((c) => c.group_type === "kuliner");
    if (kind === "umkm") return categories.filter((c) => c.group_type === "umkm");
    return categories;
  }, [categories, kind]);

  const filteredPlaces = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = places.filter((p) => {
      if (kind !== "all" && p.kind !== kind) return false;
      if (category !== "all" && p.category_slug !== category) return false;
      if (region !== "all" && p.region !== region) return false;
      if (minRating > 0 && p.avg_rating < minRating) return false;
      if (onlyLocalGems && p.is_local_gem !== 1) return false;
      if (q) {
        const hay = `${p.name} ${p.summary} ${p.region} ${p.category_label} ${p.address}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sort === "rating") {
      sorted.sort((a, b) => b.avg_rating - a.avg_rating || b.review_count - a.review_count);
    } else if (sort === "newest") {
      sorted.sort((a, b) => b.id - a.id);
    } else if (sort === "local_gem") {
      sorted.sort((a, b) => b.is_local_gem - a.is_local_gem || b.avg_rating - a.avg_rating);
    } else if (sort === "price_asc") {
      sorted.sort((a, b) => a.estimated_cost_idr - b.estimated_cost_idr);
    } else {
      sorted.sort((a, b) => b.is_popular - a.is_popular || b.view_count - a.view_count);
    }
    return sorted;
  }, [places, kind, category, region, minRating, sort, query, onlyLocalGems]);

  const resetAll = () => {
    setKind("all");
    setCategory("all");
    setRegion("all");
    setMinRating(0);
    setSort("popular");
    setQuery("");
    setOnlyLocalGems(false);
  };

  const pageHeading =
    kind === "destination"
      ? "PangkepTrip"
      : kind === "culinary" || kind === "umkm"
        ? "PangkepSmart"
        : "Jelajah ExplorePangkep";

  const pageSubheading =
    kind === "destination"
      ? "Eksplorasi destinasi wisata alam, bahari Spermonde, budaya, dan geopark Pangkep."
      : kind === "culinary" || kind === "umkm"
        ? "Direktori kuliner khas, jajanan lokal, oleh-oleh, dan karya UMKM Kabupaten Pangkep."
        : "Temukan destinasi wisata, kuliner khas, dan pelaku UMKM terkurasi dalam satu tampilan.";

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="text-xs font-semibold text-[#047857]">
            ExplorePangkep Directory
          </span>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-[#172B25] md:text-3xl">
            {pageHeading}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#64748B]">{pageSubheading}</p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setOnlyLocalGems((v) => !v)}
            className={`min-h-[40px] rounded-full border px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              onlyLocalGems
                ? "border-[#075B43] bg-[#075B43] text-white"
                : "border-[#172B25]/12 bg-white text-[#172B25] hover:bg-[#EAF4EF]"
            }`}
          >
            Fokus Hidden Gems
          </button>

          <div className="flex rounded-full border border-[#172B25]/12 bg-white p-1">
            <button
              type="button"
              aria-label="Tampilan grid"
              onClick={() => setLayoutMode("grid")}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                layoutMode === "grid"
                  ? "bg-[#075B43] text-white"
                  : "text-[#64748B] hover:text-[#172B25]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Tampilan daftar"
              onClick={() => setLayoutMode("list")}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                layoutMode === "list"
                  ? "bg-[#075B43] text-white"
                  : "text-[#64748B] hover:text-[#172B25]"
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {kind !== "destination" && kind !== "culinary" && stores.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-end justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-[#172B25]">
                <Store className="h-5 w-5 text-[#047857]" />
                Toko UMKM Terverifikasi
              </h2>
              <p className="text-xs text-[#64748B]">
                Katalog produk langsung dari mitra UMKM Pangkep.
              </p>
            </div>
            <span className="text-xs font-semibold text-[#047857]">{stores.length} toko</span>
          </div>

          <div className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
            {stores.map((store) => {
              return (
                <div
                  key={store.id}
                  className="w-[260px] shrink-0 rounded-2xl border border-[#172B25]/8 bg-white p-4"
                >
                  <p className="text-sm font-bold text-[#172B25]">{store.business_name}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#64748B]">
                    <MapPin className="h-3 w-3 text-[#047857]" />
                    Kec. {store.region} · {store.category}
                  </p>
                  <div className="mt-2 space-y-1">
                    {store.products.slice(0, 3).map((product) => (
                      <p
                        key={product.id}
                        className="flex items-center justify-between gap-2 text-[11px] text-[#64748B]"
                      >
                        <span className="truncate">{product.name}</span>
                        <span className="shrink-0 font-bold text-[#047857]">
                          Rp{product.price.toLocaleString("id-ID")}
                        </span>
                      </p>
                    ))}
                    {store.products.length === 0 && (
                      <p className="text-[11px] text-[#64748B]">Belum ada produk tersedia.</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const target = resolveOrderWaTarget(store.whatsapp, undefined);
                      if (!isValidWaNumber(target)) {
                        alert("Nomor WhatsApp penjual belum terdaftar.");
                        return;
                      }
                      const products = store.products.slice(0, 3).map((p) => p.name).join(", ");
                      const msg = `Halo ${store.business_name}, saya mau pesan ${products || "produk UMKM"}. Terima kasih.`;
                      window.open(
                        `https://wa.me/${target}?text=${encodeURIComponent(msg)}`,
                        "_blank",
                        "noopener,noreferrer"
                      );
                    }}
                    className="mt-3 min-h-[36px] w-full rounded-full bg-[#059669] text-xs font-bold text-white hover:bg-[#047857]"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <MessageCircle className="h-3.5 w-3.5" />
                      Pesan via WhatsApp
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Mode Tabs + Clean Filter Row */}
      <div className="space-y-4 rounded-2xl border border-[#172B25]/8 bg-white p-4">
        <div className="no-scrollbar flex items-center gap-6 overflow-x-auto border-b border-[#172B25]/8 pb-0.5">
          {[
            { id: "all", label: "Semua" },
            { id: "destination", label: "Wisata" },
            { id: "culinary", label: "Kuliner" },
            { id: "umkm", label: "UMKM" },
          ].map((tab) => {
            const active = kind === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setKind(tab.id);
                  setCategory("all");
                }}
                className={`relative min-h-[40px] shrink-0 pb-2 text-sm font-semibold whitespace-nowrap transition-colors ${
                  active ? "text-[#075B43]" : "text-[#64748B] hover:text-[#172B25]"
                }`}
              >
                {tab.label}
                {active && (
                  <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-[#075B43]" />
                )}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama tempat atau kecamatan..."
              className="h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] pr-3 pl-10 text-sm text-[#172B25] placeholder:text-[#64748B] focus:border-[#075B43] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter kategori"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-xs font-semibold text-[#172B25] focus:border-[#075B43] focus:bg-white focus:outline-none"
            >
              <option value="all">Semua Kategori</option>
              {availableCategories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter wilayah"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-xs font-semibold text-[#172B25] focus:border-[#075B43] focus:bg-white focus:outline-none"
            >
              <option value="all">Semua Kecamatan</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  Kec. {r}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2 md:col-span-2">
            <select
              aria-label="Urutkan hasil"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="h-10 flex-1 rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-xs font-semibold text-[#172B25] focus:outline-none"
            >
              <option value="popular">Terpopuler</option>
              <option value="rating">Rating Tertinggi</option>
              <option value="price_asc">Harga Terjangkau</option>
              <option value="local_gem">Local Gems</option>
              <option value="newest">Terbaru</option>
            </select>
            <button
              type="button"
              onClick={resetAll}
              title="Reset filter"
              aria-label="Reset filter"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#172B25]/12 text-[#64748B] hover:bg-[#F8FAF9] hover:text-[#172B25]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <p className="text-xs font-medium text-[#64748B] tabular-nums">
        Menampilkan <strong className="text-[#172B25]">{filteredPlaces.length}</strong> tempat
      </p>

      {/* Results */}
      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-2xl border border-[#172B25]/8 bg-white"
            >
              <div className="aspect-[4/3] w-full animate-pulse bg-[#D1FAE5]/40" />
              <div className="space-y-2.5 p-4">
                <div className="h-3 w-24 animate-pulse rounded bg-[#172B25]/10" />
                <div className="h-5 w-3/4 animate-pulse rounded bg-[#172B25]/12" />
                <div className="h-4 w-full animate-pulse rounded bg-[#172B25]/8" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredPlaces.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-[#172B25]/8 bg-white px-6 py-16 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#D1FAE5]/60 text-[#064E3B]">
            <Compass className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-lg font-bold text-[#172B25]">
            Belum ada tempat yang cocok dengan filter
          </h3>
          <p className="mt-1 max-w-md text-sm text-[#64748B]">
            Coba ubah kata kunci pencarian atau reset filter kategori dan kecamatan.
          </p>
          <button
            type="button"
            onClick={resetAll}
            className="mt-5 min-h-[44px] rounded-full bg-[#064E3B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#047857]"
          >
            Tampilkan Semua Tempat
          </button>
        </div>
      ) : layoutMode === "list" ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {filteredPlaces.map((place) => (
            <PlaceCard
              key={place.id}
              place={place}
              variant="list"
              isFavorite={favoriteIds.includes(place.id)}
              onToggleFavorite={onToggleFavorite}
              onSelect={onSelectPlace}
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredPlaces.map((place) => (
            <PlaceCard
              key={place.id}
              place={place}
              isFavorite={favoriteIds.includes(place.id)}
              onToggleFavorite={onToggleFavorite}
              onSelect={onSelectPlace}
            />
          ))}
        </div>
      )}
    </div>
  );
}
