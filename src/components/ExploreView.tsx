import { useEffect, useMemo, useRef, useState } from "react";
import { Compass, LayoutGrid, List, MapPin, MessageCircle, Minus, Plus, RotateCcw, Search, ShoppingBag, Store, Upload, X } from "lucide-react";
import { compressImageFile } from "../lib/imageCompress";
import type { UserProfile } from "../types";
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
  user?: UserProfile | null;
  onNotify?: (msg: string, type?: "success" | "error") => void;
  onRequireAuth?: () => void;
  defaultWhatsapp?: string;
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
  user,
  onNotify,
  onRequireAuth,
  defaultWhatsapp,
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

  // Checkout UMKM mandiri (tanpa tautan tempat)
  const [activeStore, setActiveStore] = useState<UmkmStore | null>(null);
  const [showCheckout, setShowCheckout] = useState(false);
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [paymentMethod, setPaymentMethod] = useState<"qris" | "bayar_nanti">("bayar_nanti");
  const [orderNote, setOrderNote] = useState("");
  const [buyerName, setBuyerName] = useState("");
  const [buyerWa, setBuyerWa] = useState("");
  const [orderCode, setOrderCode] = useState("");
  const [proofImage, setProofImage] = useState("");
  const [proofName, setProofName] = useState("");
  const [checkoutReminder, setCheckoutReminder] = useState(false);
  const savedOrderRef = useRef("");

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

  type BuyerOrderRecord = {
    code: string;
    storeName: string;
    itemsText: string;
    total: number;
    paymentMethod: "qris" | "bayar_nanti";
    proofImage: string;
    pickupText: string;
    buyerName: string;
    buyerWa: string;
    createdAt: string;
  };
  const ORDERS_STORAGE_KEY = "explorepangkep.orders.v1";

  function generateOrderCode(): string {
    return `PKP-${String(Math.floor(1000 + Math.random() * 9000))}`;
  }

  function saveBuyerOrder(record: BuyerOrderRecord): void {
    try {
      const raw = localStorage.getItem(ORDERS_STORAGE_KEY);
      const arr: BuyerOrderRecord[] = raw ? JSON.parse(raw) : [];
      arr.unshift(record);
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(arr.slice(0, 30)));
    } catch {
      // best-effort
    }
  }

  const openStoreCheckout = (store: UmkmStore) => {
    if (!user) {
      onNotify?.("Silakan masuk atau daftar akun dulu untuk memesan.", "error");
      onRequireAuth?.();
      return;
    }
    setActiveStore(store);
    setQuantities({});
    setPaymentMethod(store.qris_image_url?.trim() ? "bayar_nanti" : "bayar_nanti");
    setOrderNote("");
    setBuyerName(user?.name || "");
    setBuyerWa(user?.phone || "");
    setOrderCode(generateOrderCode());
    setProofImage("");
    setProofName("");
    setCheckoutReminder(false);
    savedOrderRef.current = "";
    setShowCheckout(true);
  };

  const closeCheckout = () => {
    setShowCheckout(false);
    setCheckoutReminder(false);
  };

  useEffect(() => {
    if (user?.name) setBuyerName((prev) => prev || user.name);
    if (user?.phone) setBuyerWa((prev) => prev || user.phone || "");
  }, [user]);

  const orderItems = (activeStore?.products || []).filter(
    (product) => product.is_available && (quantities[product.id] || 0) > 0
  );
  const orderTotal = orderItems.reduce(
    (sum, product) => sum + product.price * (quantities[product.id] || 0),
    0
  );

  const buildOrderMessage = () => {
    if (!activeStore) return "";
    const fmt = (n: number) => n.toLocaleString("id-ID");
    const lines = orderItems.map(
      (product) =>
        `- ${product.name} (${quantities[product.id] || 0}x) = Rp${fmt(
          product.price * (quantities[product.id] || 0)
        )}`
    );
    const metodePembayaran =
      paymentMethod === "qris"
        ? "QRIS Dinamis (Sudah Upload Bukti Bayar)"
        : "Bayar Nanti (COD)";
    const statusBukti =
      paymentMethod === "qris"
        ? "Sudah di-upload di aplikasi - siap dilampirkan fotonya di chat ini"
        : "Bayar di tempat";
    return [
      `Halo *${activeStore.business_name}*! Saya ingin memesan melalui *ExplorePangkep* 🌴`,
      "",
      `*ID Pesanan:* #${orderCode}`,
      `*Nama Pemesan:* ${buyerName.trim() || user?.name || "Pembeli"}`,
      `*No. WA Pemesan:* ${buyerWa.trim() || user?.phone || "-"}`,
      "",
      "*Rincian Pesanan:*",
      ...lines,
      `*Total Tagihan:* *Rp${fmt(orderTotal)}*`,
      "",
      `*Pengambilan:* Ambil di Lokasi UMKM`,
      `*Catatan:* ${orderNote.trim() || "-"}`,
      "",
      `*Metode Pembayaran:* ${metodePembayaran}`,
      `*Status Bukti Bayar:* ${statusBukti}`,
      "",
      "Mohon konfirmasi ketersediaan pesanan saya ya. Terima kasih! 🙏",
    ].join("\n");
  };

  const handleProofFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data = await compressImageFile(file);
      setProofImage(data);
      setProofName(file.name);
      onNotify?.("Bukti pembayaran terkompresi dan siap dilampirkan.", "success");
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : "Gagal memproses bukti bayar", "error");
    }
  };

  const openWaTarget = () => {
    if (!activeStore) return;
    const target = resolveOrderWaTarget(activeStore.whatsapp, defaultWhatsapp);
    if (!/^62\d{8,}$/.test(target)) {
      onNotify?.(
        "Nomor WhatsApp penjual belum terdaftar dan nomor demo admin belum diatur. Hubungi penjual langsung.",
        "error"
      );
      return;
    }
    window.open(
      `https://wa.me/${target}?text=${encodeURIComponent(buildOrderMessage())}`,
      "_blank",
      "noopener,noreferrer"
    );
    onNotify?.("Pesan dibuka di WhatsApp. Kirim pesan untuk menyelesaikan pesanan.", "success");
    closeCheckout();
  };

  const handleSendOrder = () => {
    if (!activeStore) return;
    if (orderItems.length === 0) {
      onNotify?.("Pilih jumlah produk yang ingin dipesan.", "error");
      return;
    }
    if (checkoutReminder) {
      openWaTarget();
      return;
    }
    if (buyerName.trim().length < 2) {
      onNotify?.("Isi nama lengkap pembeli.", "error");
      return;
    }
    const waPembeli = normalizeWaNumber(buyerWa);
    if (!isValidWaNumber(waPembeli)) {
      onNotify?.("Nomor WhatsApp pembeli tidak valid (format 08xxx / 628xxx).", "error");
      return;
    }
    if (paymentMethod === "qris" && !activeStore.qris_image_url?.trim()) {
      onNotify?.("Toko ini belum punya QRIS merchant. Silakan pilih Bayar Nanti / Bayar di Tempat.", "error");
      return;
    }
    if (paymentMethod === "qris" && !proofImage) {
      onNotify?.("Upload bukti pembayaran QRIS dulu sebelum mengirim pesanan.", "error");
      return;
    }
    setBuyerWa(waPembeli);
    if (savedOrderRef.current !== orderCode) {
      savedOrderRef.current = orderCode;
      saveBuyerOrder({
        code: orderCode,
        storeName: activeStore.business_name,
        itemsText: orderItems
          .map((p) => `${p.name} (${quantities[p.id] || 0}x)`)
          .join(", "),
        total: orderTotal,
        paymentMethod,
        proofImage: paymentMethod === "qris" ? proofImage : "",
        pickupText: "Ambil di Lokasi UMKM",
        buyerName: buyerName.trim(),
        buyerWa: waPembeli,
        createdAt: new Date().toISOString(),
      });
    }
    if (paymentMethod === "qris" && proofImage) {
      setCheckoutReminder(true);
      return;
    }
    openWaTarget();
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
                    onClick={() => openStoreCheckout(store)}
                    className="mt-3 min-h-[36px] w-full rounded-full bg-[#059669] text-xs font-bold text-white hover:bg-[#047857]"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <ShoppingBag className="h-3.5 w-3.5" />
                      Pesan Sekarang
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

      {showCheckout && activeStore && (
        <>
          <div
            aria-hidden="true"
            onClick={closeCheckout}
            className="fixed inset-0 z-[65] bg-[#0B1120]/55 backdrop-blur-[2px]"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Form pemesanan UMKM"
            className="fixed inset-x-0 bottom-0 z-[70] flex max-h-[92dvh] flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:inset-y-6 sm:right-6 sm:left-auto sm:w-[min(480px,94vw)] sm:max-h-none sm:rounded-[28px]"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#172B25]/10 px-5 py-4">
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-[#172B25]">Pesan Sekarang</h3>
                <p className="truncate text-xs text-[#64748B]">
                  {activeStore.business_name} · Kec. {activeStore.region}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup form pemesanan"
                onClick={closeCheckout}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#172B25]/15 text-[#172B25] hover:bg-[#F8FAF9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
              <section aria-label="Katalog produk">
                <h4 className="text-xs font-extrabold tracking-wide text-[#047857] uppercase">
                  Katalog Produk
                </h4>
                <div className="mt-2.5 space-y-2">
                  {activeStore.products.map((product) => {
                    const qty = quantities[product.id] || 0;
                    return (
                      <div
                        key={product.id}
                        className={`flex items-center gap-3 rounded-xl border border-[#172B25]/8 bg-white p-2.5 ${
                          product.is_available ? "" : "opacity-60"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-sm leading-snug font-bold text-[#172B25]">
                            {product.name}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            Rp{product.price.toLocaleString("id-ID")} / {product.unit}
                          </p>
                        </div>
                        {product.is_available ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={`Kurangi ${product.name}`}
                              onClick={() =>
                                setQuantities((prev) => ({
                                  ...prev,
                                  [product.id]: Math.max(0, (prev[product.id] || 0) - 1),
                                }))
                              }
                              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#172B25]/15 text-[#172B25]"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="w-6 text-center text-sm font-bold tabular-nums">
                              {qty}
                            </span>
                            <button
                              type="button"
                              aria-label={`Tambah ${product.name}`}
                              onClick={() =>
                                setQuantities((prev) => ({
                                  ...prev,
                                  [product.id]: (prev[product.id] || 0) + 1,
                                }))
                              }
                              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#059669] text-white"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <span className="rounded-full bg-[#FAFAFC] px-2 py-0.5 text-[10px] font-bold text-[#64748B]">
                            Stok habis
                          </span>
                        )}
                      </div>
                    );
                  })}
                  {activeStore.products.length === 0 && (
                    <p className="text-[11px] text-[#64748B]">Belum ada produk tersedia.</p>
                  )}
                </div>
                <div className="mt-3 flex items-center justify-between rounded-xl bg-[#ECFDF5] px-4 py-3">
                  <span className="text-sm font-bold text-[#172B25]">Total Tagihan</span>
                  <span className="text-base font-extrabold text-[#047857] tabular-nums">
                    Rp{orderTotal.toLocaleString("id-ID")}
                  </span>
                </div>
              </section>

              <section aria-label="Data pembeli" className="space-y-3">
                <h4 className="text-xs font-extrabold tracking-wide text-[#047857] uppercase">
                  Data Pembeli
                </h4>
                <div>
                  <label className="text-xs font-bold text-[#172B25]">Nama Lengkap Pembeli *</label>
                  <input
                    type="text"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm text-[#172B25] focus:border-[#075B43] focus:bg-white focus:outline-none"
                    placeholder="Nama lengkap"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#172B25]">No. WhatsApp Pembeli *</label>
                  <input
                    type="tel"
                    value={buyerWa}
                    onChange={(e) => setBuyerWa(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm text-[#172B25] focus:border-[#075B43] focus:bg-white focus:outline-none"
                    placeholder="08xxxxxxxxxx"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#172B25]">Catatan (opsional)</label>
                  <textarea
                    value={orderNote}
                    onChange={(e) => setOrderNote(e.target.value)}
                    rows={2}
                    className="mt-1 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 py-2 text-sm text-[#172B25] focus:border-[#075B43] focus:bg-white focus:outline-none"
                    placeholder="Contoh: tanpa pedas, ambil sore"
                  />
                </div>
              </section>

              <section aria-label="Metode pembayaran" className="space-y-3">
                <h4 className="text-xs font-extrabold tracking-wide text-[#047857] uppercase">
                  Metode Pembayaran
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("bayar_nanti")}
                    className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold ${
                      paymentMethod === "bayar_nanti"
                        ? "border-[#075B43] bg-[#075B43] text-white"
                        : "border-[#172B25]/12 bg-white text-[#172B25]"
                    }`}
                  >
                    Bayar Nanti (COD)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!activeStore.qris_image_url?.trim()) {
                        onNotify?.("Toko ini belum punya QRIS merchant.", "error");
                        return;
                      }
                      setPaymentMethod("qris");
                    }}
                    className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold ${
                      paymentMethod === "qris"
                        ? "border-[#075B43] bg-[#075B43] text-white"
                        : "border-[#172B25]/12 bg-white text-[#172B25]"
                    }`}
                  >
                    QRIS
                  </button>
                </div>

                {paymentMethod === "qris" && activeStore.qris_image_url?.trim() && (
                  <div className="space-y-3 rounded-xl border border-[#172B25]/8 bg-[#F8FAF9] p-3">
                    <p className="text-xs font-bold text-[#172B25]">Scan QRIS Toko</p>
                    <img
                      src={activeStore.qris_image_url}
                      alt="QRIS"
                      className="mx-auto h-40 w-40 rounded-lg object-contain"
                    />
                    <div>
                      <label className="text-xs font-bold text-[#172B25]">Upload Bukti Transfer *</label>
                      <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#172B25]/20 bg-white px-3 py-2 text-xs text-[#64748B]">
                        <Upload className="h-4 w-4" />
                        <span className="truncate">{proofName || "Pilih file bukti"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleProofFile(e.target.files?.[0])}
                        />
                      </label>
                      {proofImage && (
                        <img
                          src={proofImage}
                          alt="Bukti"
                          className="mt-2 h-24 w-24 rounded-lg object-cover"
                        />
                      )}
                    </div>
                  </div>
                )}
              </section>

              {checkoutReminder && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                  Bukti pembayaran sudah disimpan. Buka WhatsApp dan lampirkan foto bukti transfer ke chat penjual.
                </div>
              )}
            </div>

            <div className="border-t border-[#172B25]/10 px-5 py-4">
              <button
                type="button"
                onClick={handleSendOrder}
                className="min-h-[48px] w-full rounded-full bg-[#059669] text-sm font-bold text-white hover:bg-[#047857]"
              >
                {checkoutReminder ? "Buka WhatsApp & Lampirkan Bukti" : "Kirim Pesanan via WhatsApp"}
              </button>
            </div>
          </div>
        </>
      )}

    </div>
  );
}
