import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  AlertCircle,
  Anchor,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Heart,
  Info,
  Layers,
  MapPin,
  MessageCircle,
  Minus,
  Navigation,
  Phone,
  Plus,
  Share2,
  Star,
  Store,
  ShoppingBag,
  QrCode,
  Ticket,
  Upload,
  X,
} from "lucide-react";
import { api } from "../api";
import { compressImageFile, imageFallbackHandler } from "../lib/imageCompress";
import type { Place, Review, UmkmStore, UserProfile } from "../types";
import {
  getGoogleMapsNavigateUrl,
  getGoogleMapsPierNavigateUrl,
  isIslandLocation,
} from "../utils/maps";

const FALLBACK_DETAIL_IMAGE = "/src/assets/images/rammang_rammang_hero_1797221897340.jpg";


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

function normalizeWaNumber(value: string): string {
  const digits = value.replace(/[^\d]/g, "");
  if (!digits) return "";
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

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
    // Riwayat lokal bersifat best-effort; pesanan tetap terkirim lewat WhatsApp.
  }
}

interface PlaceDetailViewProps {
  placeId: number;
  user: UserProfile | null;
  isFavorite: boolean;
  onToggleFavorite: (placeId: number) => void;
  onBack: () => void;
  onOpenOnMap: (place: Place) => void;
  onAddToItinerary: (place: Place) => void;
  onRequireAuth: () => void;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

function parseList(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

const VISITOR_TIPS_BRING = [
  "Sandal gunung / sepatu anti-selip",
  "Uang tunai pecahan kecil (banyak lokasi belum ada QRIS)",
  "Pakaian ganti & dry bag",
  "Sunblock",
  "Air minum",
  "Power bank",
  "Senter kecil",
];

const VISITOR_TIPS_AVOID = [
  "Memanjat tebing karst tajam tanpa pemandu/pengaman",
  "Menyentuh/mencoret lukisan goa purba",
  "Berenang jauh tanpa pelampung",
  "Pulang terlalu gelap tanpa penerangan",
  "Meninggalkan sampah plastik",
];

function formatLikeCountId(n: number): string {
  return n.toLocaleString("id-ID");
}

export function PlaceDetailView({
  placeId,
  user,
  isFavorite,
  onToggleFavorite,
  onBack,
  onOpenOnMap,
  onAddToItinerary,
  onRequireAuth,
  onNotify,
}: PlaceDetailViewProps) {
  const [place, setPlace] = useState<Place | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activePhoto, setActivePhoto] = useState<string>("");
  const [detailTab, setDetailTab] = useState<"info" | "reviews" | "location">("info");
  const [mapStyle, setMapStyle] = useState<"street" | "satellite">("street");
  const [reviewSort, setReviewSort] = useState<"newest" | "highest">("newest");
  const [expandedDesc, setExpandedDesc] = useState(false);

  // Pesanan UMKM via WhatsApp
  const [store, setStore] = useState<UmkmStore | null>(null);
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [pickupMode, setPickupMode] = useState<"pickup" | "draiv">("pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"qris" | "bayar_nanti">("bayar_nanti");
  const [orderNote, setOrderNote] = useState("");
  const [showCheckout, setShowCheckout] = useState(false);
  const [buyerName, setBuyerName] = useState("");
  const [buyerWa, setBuyerWa] = useState("");
  const [orderCode, setOrderCode] = useState("");
  const [proofImage, setProofImage] = useState("");
  const [proofName, setProofName] = useState("");
  const [checkoutReminder, setCheckoutReminder] = useState(false);
  const savedOrderRef = useRef("");

  // Review form
  const [authorName, setAuthorName] = useState(user?.name || "");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setDetailTab("info");
    setExpandedDesc(false);
    api
      .getPlaceDetail(placeId)
      .then((res) => {
        if (!active) return;
        setPlace(res.place);
        setReviews(res.reviews);
        setActivePhoto(res.place.image_url || FALLBACK_DETAIL_IMAGE);
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [placeId]);

  useEffect(() => {
    let active = true;
    setStore(null);
    setQuantities({});
    setShowCheckout(false);
    setCheckoutReminder(false);
    setProofImage("");
    api
      .getUmkmByPlace(placeId)
      .then((res) => {
        if (active) {
          setStore(res.store);
          if (!res.store?.qris_image_url?.trim()) setPaymentMethod("bayar_nanti");
        }
      })
      .catch(() => {
        // Toko UMKM opsional; halaman tetap tampil tanpa katalog produk
      });
    return () => {
      active = false;
    };
  }, [placeId]);

  useEffect(() => {
    const el = mapContainerRef.current;
    if (!place || !el || detailTab !== "location") return;
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(el, {
      center: [place.lat, place.lng],
      zoom: 13,
      scrollWheelZoom: false,
    });

    const tileUrl =
      mapStyle === "satellite"
        ? "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
        : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
    const attribution =
      mapStyle === "satellite"
        ? "Tiles &copy; Esri"
        : "&copy; OpenStreetMap contributors";

    L.tileLayer(tileUrl, { attribution, maxZoom: 19 }).addTo(map);

    const icon = L.divIcon({
      className: "pangkep-custom-marker",
      html: `<div style="width:36px;height:36px;border-radius:9999px;background:#075B43;border:3px solid #fff;box-shadow:0 6px 14px rgba(7,91,67,0.3);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:13px;">P</div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });
    L.marker([place.lat, place.lng], { icon })
      .bindTooltip(place.name, { direction: "top", offset: [0, -16] })
      .addTo(map);
    mapInstanceRef.current = map;

    const timer = setTimeout(() => map.invalidateSize(), 120);
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(el);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [place, detailTab, mapStyle]);

  const gallery = useMemo(() => {
    if (!place) return [];
    const list = parseList(place.gallery_json);
    if (place.image_url && !list.includes(place.image_url)) list.unshift(place.image_url);
    return list;
  }, [place]);

  const facilities = useMemo(() => parseList(place?.facilities_json), [place]);
  const menuOrProducts = useMemo(() => parseList(place?.menu_or_products_json), [place]);

  const sortedReviews = useMemo(() => {
    const copy = [...reviews];
    if (reviewSort === "highest") {
      copy.sort((a, b) => b.rating - a.rating || b.id - a.id);
    } else {
      copy.sort((a, b) => b.id - a.id);
    }
    return copy;
  }, [reviews, reviewSort]);

  const orderItems = (store?.products || []).filter(
    (product) => product.is_available && (quantities[product.id] || 0) > 0
  );
  const orderTotal = orderItems.reduce(
    (sum, product) => sum + product.price * (quantities[product.id] || 0),
    0
  );

  const buildOrderMessage = () => {
    if (!store || !place) return "";
    const fmt = (n: number) => n.toLocaleString("id-ID");
    const lines = orderItems.map(
      (product) =>
        `- ${product.name} (${quantities[product.id] || 0}x) = Rp${fmt(
          product.price * (quantities[product.id] || 0)
        )}`
    );
    const pengambilan =
      pickupMode === "pickup"
        ? "Ambil di Tempat"
        : `Antar ke: ${deliveryAddress.trim() || "-"}`;
    const metodePembayaran =
      paymentMethod === "qris"
        ? "QRIS Dinamis (Sudah Upload Bukti Bayar)"
        : "Bayar Nanti (COD)";
    const statusBukti =
      paymentMethod === "qris"
        ? "Sudah di-upload di aplikasi - siap dilampirkan fotonya di chat ini"
        : "Bayar di tempat";
    return [
      `Halo *${store.business_name}*! Saya ingin memesan melalui *ExplorePangkep* 🌴`,
      "",
      `*ID Pesanan:* #${orderCode}`,
      `*Nama Pemesan:* ${buyerName.trim() || user?.name || "Pembeli"}`,
      `*No. WA Pemesan:* ${buyerWa.trim() || user?.phone || "-"}`,
      "",
      "*Rincian Pesanan:*",
      ...lines,
      `*Total Tagihan:* *Rp${fmt(orderTotal)}*`,
      "",
      `*Pengambilan:* ${pengambilan}`,
      `*Catatan:* ${orderNote.trim() || "-"}`,
      "",
      `*Metode Pembayaran:* ${metodePembayaran}`,
      `*Status Bukti Bayar:* ${statusBukti}`,
      "",
      "Mohon konfirmasi ketersediaan pesanan saya ya. Terima kasih! 🙏",
    ].join("\n");
  };

  const closeCheckout = () => {
    setShowCheckout(false);
    setCheckoutReminder(false);
  };

  useEffect(() => {
    if (user?.name) setBuyerName((prev) => prev || user.name);
    if (user?.phone) setBuyerWa((prev) => prev || user.phone || "");
  }, [user]);

  useEffect(() => {
    if (!showCheckout) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCheckout();
    };
    const onPop = () => closeCheckout();
    window.addEventListener("keydown", onKey);
    window.addEventListener("popstate", onPop);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("popstate", onPop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showCheckout]);

  const openCheckout = () => {
    if (!user) {
      onNotify("Silakan masuk atau daftar akun dulu untuk memesan.", "error");
      onRequireAuth();
      return;
    }
    if (orderItems.length === 0) {
      onNotify("Pilih jumlah produk yang ingin dipesan.", "error");
      return;
    }
    setOrderCode(generateOrderCode());
    setCheckoutReminder(false);
    savedOrderRef.current = "";
    setShowCheckout(true);
    window.history.pushState({ pkPanel: "checkout" }, "");
  };

  const handleProofFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data = await compressImageFile(file);
      setProofImage(data);
      setProofName(file.name);
      onNotify("Bukti pembayaran terkompresi dan siap dilampirkan.", "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal memproses bukti bayar", "error");
    }
  };

  const openWaTarget = () => {
    if (!store) return;
    const target = normalizeWaNumber(store.whatsapp);
    if (!/^\d{10,}$/.test(target)) {
      onNotify("Nomor WhatsApp toko tidak valid. Hubungi penjual langsung.", "error");
      return;
    }
    window.open(
      `https://wa.me/${target}?text=${encodeURIComponent(buildOrderMessage())}`,
      "_blank",
      "noopener,noreferrer"
    );
    onNotify("Pesan dibuka di WhatsApp. Kirim pesan untuk menyelesaikan pesanan.", "success");
    closeCheckout();
  };

  const handleSendOrder = () => {
    if (!store) return;
    if (checkoutReminder) {
      openWaTarget();
      return;
    }
    if (buyerName.trim().length < 2) {
      onNotify("Isi nama lengkap pembeli.", "error");
      return;
    }
    const waPembeli = normalizeWaNumber(buyerWa);
    if (!/^62\d{8,}$/.test(waPembeli)) {
      onNotify("Nomor WhatsApp pembeli tidak valid (format 08xxx / 628xxx).", "error");
      return;
    }
    if (pickupMode === "draiv" && deliveryAddress.trim().length < 5) {
      onNotify("Isi alamat / patokan pengantaran untuk opsi Antar.", "error");
      return;
    }
    if (paymentMethod === "qris" && !store.qris_image_url?.trim()) {
      onNotify("Toko ini belum punya QRIS merchant. Silakan pilih Bayar Nanti / Bayar di Tempat.", "error");
      return;
    }
    if (paymentMethod === "qris" && !proofImage) {
      onNotify("Upload bukti pembayaran QRIS dulu sebelum mengirim pesanan.", "error");
      return;
    }
    setBuyerWa(waPembeli);
    if (savedOrderRef.current !== orderCode) {
      savedOrderRef.current = orderCode;
      saveBuyerOrder({
        code: orderCode,
        storeName: store.business_name,
        itemsText: orderItems
          .map((p) => `${p.name} (${quantities[p.id] || 0}x)`)
          .join(", "),
        total: orderTotal,
        paymentMethod,
        proofImage: paymentMethod === "qris" ? proofImage : "",
        pickupText:
          pickupMode === "pickup"
            ? "Ambil di Tempat"
            : `Antar ke: ${deliveryAddress.trim()}`,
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

  const handleOrderViaDraiv = async () => {
    if (!place) return;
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

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!place) return;
    setSubmittingReview(true);
    try {
      const res = await api.submitReview(place.id, {
        authorName: authorName.trim() || undefined,
        rating,
        comment,
        photoUrl: photoUrl.trim() || undefined,
      });
      onNotify(res.message, "success");
      setComment("");
      setPhotoUrl("");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal mengirim ulasan", "error");
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleSharePlace = async () => {
    if (!place) return;
    const summary = `${place.name} (${place.category_label} · Kec. ${place.region}) di ExplorePangkep — ${place.summary}`;
    try {
      await navigator.clipboard.writeText(summary);
      onNotify("Informasi tempat disalin untuk dibagikan.", "success");
    } catch {
      onNotify(summary, "success");
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6 py-4">
        <div className="h-[340px] w-full animate-pulse rounded-3xl bg-[#D1FAE5]/40" />
        <div className="h-64 animate-pulse rounded-3xl bg-white" />
      </div>
    );
  }

  if (error || !place) {
    return (
      <div className="mx-auto max-w-5xl rounded-3xl border border-[#172B25]/10 bg-white p-8 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-[#064E3B]" />
        <h2 className="mt-3 text-lg font-bold text-[#172B25]">Data tidak dapat dimuat</h2>
        <p className="mt-1 text-sm text-[#64748B]">{error || "Tempat tidak ditemukan."}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-5 min-h-[44px] rounded-full bg-[#064E3B] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Kembali
        </button>
      </div>
    );
  }

  const priceSummary =
    place.price_range ||
    place.ticket_info ||
    (place.estimated_cost_idr > 0
      ? `Rp${place.estimated_cost_idr.toLocaleString("id-ID")}`
      : "Terbuka");

  const longDescription = place.description.length > 220;

  return (
    <div className="mx-auto max-w-5xl pb-12">
      {/* Immersive Hero Photo Card with Overlay Back, Favorite & Title Scrim */}
      <div className="relative overflow-hidden rounded-3xl bg-[#064E3B] shadow-lg shadow-[#064E3B]/10">
        <img
          src={activePhoto || place.image_url || FALLBACK_DETAIL_IMAGE}
          alt={place.name}
          referrerPolicy="no-referrer"
          onError={(e) => {
            e.currentTarget.src = FALLBACK_DETAIL_IMAGE;
          }}
          className="aspect-[16/10] max-h-[440px] w-full object-cover"
        />

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/20" />

        {/* Top Floating Action Bar */}
        <div className="absolute top-4 right-4 left-4 flex items-center justify-between">
          <button
            type="button"
            aria-label="Kembali"
            onClick={onBack}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-[#172B25] shadow-md backdrop-blur-md transition-transform hover:scale-105"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={`${isFavorite ? "Hapus dari favorit" : "Simpan ke favorit"}, ${place.like_count ?? 0} kali disukai`}
              onClick={() => onToggleFavorite(place.id)}
              className="flex h-11 items-center justify-center gap-1.5 rounded-full bg-white/90 pr-3 pl-2.5 text-[#172B25] shadow-md backdrop-blur-md transition-transform hover:scale-105"
            >
              <Heart
                className={`h-5 w-5 ${isFavorite ? "fill-rose-500 text-rose-500" : "text-[#172B25]"}`}
              />
              <span className="text-xs font-extrabold tabular-nums">
                {formatLikeCountId(place.like_count ?? 0)}
              </span>
            </button>
            <button
              type="button"
              aria-label="Bagikan tempat"
              onClick={handleSharePlace}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-[#172B25] shadow-md backdrop-blur-md transition-transform hover:scale-105"
            >
              <Share2 className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Bottom Overlay Title + Location + Gallery Thumbnails */}
        <div className="absolute right-5 bottom-10 left-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end md:right-8 md:left-8">
          <div className="text-white">
            <span className="text-xs font-semibold text-[#EAF4EF]">
              {place.category_label}
              {place.is_local_gem === 1 ? " · Hidden Gem" : ""}
            </span>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white md:text-4xl">
              {place.name}
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-white/90">
              <MapPin className="h-4 w-4 shrink-0 text-[#EAF4EF]" />
              <span>Kec. {place.region}, Kabupaten Pangkep</span>
            </p>
          </div>

          {gallery.length > 1 && (
            <div className="flex shrink-0 gap-2">
              {gallery.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setActivePhoto(img)}
                  className={`h-12 w-16 overflow-hidden rounded-xl border-2 transition-all ${
                    activePhoto === img ? "border-white shadow-lg" : "border-white/40 opacity-80"
                  }`}
                >
                  <img
                    src={img}
                    alt={`${place.name} ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = FALLBACK_DETAIL_IMAGE;
                    }}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Overlapping White Sheet Container */}
      <div className="relative -mt-6 rounded-3xl border border-[#172B25]/8 bg-white p-6 shadow-sm md:p-8">
        {/* 3-Column Key Metric Strip (Wilayah | Estimasi Biaya | Rating) */}
        <div className="grid grid-cols-3 divide-x divide-[#172B25]/10 rounded-2xl bg-[#F8FAF9] py-3.5 text-center">
          <div className="px-2">
            <p className="text-[11px] font-medium text-[#64748B]">Wilayah</p>
            <p className="mt-0.5 truncate text-xs font-extrabold text-[#064E3B] sm:text-sm">
              Kec. {place.region}
            </p>
          </div>
          <div className="px-2">
            <p className="text-[11px] font-medium text-[#64748B]">Estimasi</p>
            <p className="mt-0.5 truncate text-xs font-extrabold text-[#047857] sm:text-sm">
              {priceSummary}
            </p>
          </div>
          <div className="px-2">
            <p className="text-[11px] font-medium text-[#64748B]">Rating</p>
            <p className="mt-0.5 flex items-center justify-center gap-1 text-xs font-extrabold text-[#172B25] tabular-nums sm:text-sm">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              <span>{place.avg_rating > 0 ? place.avg_rating.toFixed(1) : "Baru"}</span>
              <span className="font-normal text-[#64748B]">({place.review_count})</span>
            </p>
          </div>
        </div>

        {/* 3 Clean Underline Tabs: Informasi | Ulasan | Lokasi */}
        <div className="mt-6 grid grid-cols-3 border-b border-[#172B25]/10">
          {[
            { id: "info", label: "Informasi" },
            { id: "reviews", label: `Ulasan (${reviews.length})` },
            { id: "location", label: "Lokasi" },
          ].map((t) => {
            const active = detailTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setDetailTab(t.id as "info" | "reviews" | "location")}
                className={`relative min-h-[44px] text-sm font-bold transition-colors ${
                  active ? "text-[#064E3B]" : "text-[#64748B] hover:text-[#172B25]"
                }`}
              >
                {t.label}
                {active && (
                  <span className="absolute right-4 bottom-0 left-4 h-0.5 rounded-full bg-[#047857]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Panels */}
        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            {detailTab === "info" && (
              <>
                <div>
                  <h2 className="text-base font-extrabold text-[#172B25]">Deskripsi</h2>
                  <p
                    className={`mt-2 text-base leading-relaxed text-[#172B25]/85 ${
                      !expandedDesc && longDescription ? "line-clamp-3" : ""
                    }`}
                  >
                    {place.description}
                  </p>
                  {longDescription && (
                    <button
                      type="button"
                      onClick={() => setExpandedDesc((v) => !v)}
                      className="mt-1.5 text-xs font-bold text-[#047857] hover:underline"
                    >
                      {expandedDesc ? "Ringkas" : "Baca selengkapnya"}
                    </button>
                  )}
                </div>

                {/* Practical Details */}
                <div className="space-y-4 rounded-2xl bg-[#F8FAF9] p-5">
                  <div className="flex items-start gap-3">
                    <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#047857]" />
                    <div>
                      <p className="text-sm font-bold text-[#172B25]">Jam Buka</p>
                      <p className="text-sm text-[#64748B]">
                        {place.opening_hours || "Belum tersedia informasi jam operasional."}
                      </p>
                      <p className="text-xs text-[#047857]">
                        {place.hours_verified
                          ? "Terverifikasi pengelola"
                          : "Perkiraan jam buka · konfirmasi di lokasi"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 border-t border-[#172B25]/6 pt-3.5">
                    <Ticket className="mt-0.5 h-5 w-5 shrink-0 text-[#047857]" />
                    <div>
                      <p className="text-sm font-bold text-[#172B25]">
                        {place.kind === "destination" ? "Harga Tiket / Estimasi" : "Kisaran Harga"}
                      </p>
                      <p className="text-sm text-[#64748B]">
                        {place.kind === "destination"
                          ? place.ticket_info || "Belum terverifikasi resmi"
                          : place.price_range || "Belum tersedia"}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {place.ticket_verified
                          ? "Tarif terverifikasi pengelola"
                          : "Estimasi biaya · dapat berubah sewaktu-waktu"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 border-t border-[#172B25]/6 pt-3.5">
                    <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#047857]" />
                    <div>
                      <p className="text-sm font-bold text-[#172B25]">Lokasi</p>
                      <p className="text-sm text-[#64748B]">{place.address}</p>
                    </div>
                  </div>

                  {(place.contact_info || place.kind === "umkm" || place.kind === "culinary") && (
                    <div className="flex items-start gap-3 border-t border-[#172B25]/6 pt-3.5">
                      <Store className="mt-0.5 h-5 w-5 shrink-0 text-[#075B43]" />
                      <div className="flex-1">
                        <p className="text-sm font-bold text-[#172B25]">
                          {place.kind === "umkm"
                            ? "Pengelola UMKM & Pemesanan"
                            : "Kontak Penjual / Pengelola"}
                        </p>
                        <p className="mt-0.5 text-sm text-[#64748B]">
                          {place.contact_info ||
                            "Kontak langsung penjual belum tersedia. Kunjungi lokasi melalui peta untuk pemesanan di tempat."}
                        </p>
                        {place.contact_info && (
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(place.contact_info || "");
                                  onNotify("Informasi kontak disalin ke papan klip.", "success");
                                } catch {
                                  onNotify(place.contact_info || "", "success");
                                }
                              }}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#075B43]/25 bg-white px-3 text-xs font-bold text-[#075B43] hover:bg-[#EAF4EF]"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              <span>Salin Kontak</span>
                            </button>
                            {/\+?\d[\d\s-]{7,}/.test(place.contact_info) && (
                              <a
                                href={`tel:${place.contact_info.replace(/[^+\d]/g, "")}`}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#075B43] px-3 text-xs font-bold text-white hover:bg-[#047857]"
                              >
                                <Phone className="h-3.5 w-3.5" />
                                <span>Hubungi</span>
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {menuOrProducts.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="text-base font-bold text-[#172B25]">
                      {place.kind === "destination"
                        ? "Aktivitas & Pengalaman Utama"
                        : place.kind === "culinary"
                          ? "Menu Unggulan"
                          : "Produk & Karya UMKM"}
                    </h2>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {menuOrProducts.map((item) => (
                        <div
                          key={item}
                          className="flex items-center gap-2.5 rounded-xl border border-[#172B25]/8 bg-white px-4 py-3 text-sm font-medium text-[#172B25]"
                        >
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#047857]" />
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {store && store.products.length > 0 && (
                  <>
                    <div className="space-y-4 rounded-2xl border border-[#059669]/20 bg-[#ECFDF5]/40 p-4">
                      <div>
                        <h2 className="flex items-center gap-2 text-base font-bold text-[#172B25]">
                          <ShoppingBag className="h-4 w-4 text-[#047857]" />
                          Katalog Produk Toko
                        </h2>
                        <p className="mt-1 text-xs text-[#64748B]">
                          Dijual oleh {store.business_name} · Kec. {store.region}. Atur jumlah
                          lalu lanjutkan ke form Pesan Sekarang.
                        </p>
                      </div>

                      <div className="space-y-2">
                        {store.products.map((product) => {
                          const qty = quantities[product.id] || 0;
                          return (
                            <div
                              key={product.id}
                              className={`flex items-center gap-3 rounded-xl border border-[#172B25]/8 bg-white p-2.5 ${
                                product.is_available ? "" : "opacity-60"
                              }`}
                            >
                              <img
                                src={product.image_url || place.image_url}
                                alt={product.name}
                                onError={imageFallbackHandler(FALLBACK_DETAIL_IMAGE)}
                                referrerPolicy="no-referrer"
                                className="h-14 w-14 shrink-0 rounded-lg object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="line-clamp-2 text-sm leading-snug font-bold text-[#172B25]">
                                  {product.name}
                                </p>
                                <p className="truncate text-[11px] text-[#64748B]">
                                  {product.description || `Satuan ${product.unit}`}
                                </p>
                                <p className="text-xs font-bold text-[#047857]">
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
                                    className="flex h-10 w-10 items-center justify-center rounded-full border border-[#172B25]/15 text-[#172B25]"
                                  >
                                    <Minus className="h-3.5 w-3.5" />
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
                                    className="flex h-10 w-10 items-center justify-center rounded-full bg-[#059669] text-white"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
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
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold text-[#172B25]">
                          Estimasi total:{" "}
                          <span className="text-[#047857]">
                            Rp{orderTotal.toLocaleString("id-ID")}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={openCheckout}
                          className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#047857]"
                        >
                          <MessageCircle className="h-4 w-4" />
                          <span>Pesan Sekarang</span>
                        </button>
                      </div>
                    </div>

            {showCheckout && store && (
              <>
                <div
                  aria-hidden="true"
                  onClick={closeCheckout}
                  className="fixed inset-0 z-[65] bg-[#0B1120]/55 backdrop-blur-[2px]"
                />
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Form pemesanan"
                  className="fixed inset-x-0 bottom-0 z-[70] flex max-h-[92dvh] flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:inset-y-6 sm:right-6 sm:left-auto sm:w-[min(480px,94vw)] sm:max-h-none sm:rounded-[28px]"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-[#172B25]/10 px-5 py-4">
                    <div className="min-w-0">
                      <h3 className="text-base font-extrabold text-[#172B25]">Pesan Sekarang</h3>
                      <p className="truncate text-xs text-[#64748B]">
                        {store.business_name} · Kec. {store.region}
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
                    <section aria-label="Ringkasan item pesanan">
                      <h4 className="text-xs font-extrabold tracking-wide text-[#047857] uppercase">
                        Ringkasan Item Pesanan
                      </h4>
                      <div className="mt-2.5 space-y-2">
                        {orderItems.map((product) => {
                          const qty = quantities[product.id] || 0;
                          return (
                            <div
                              key={product.id}
                              className="flex items-center gap-3 rounded-xl border border-[#172B25]/8 px-3 py-2.5"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="line-clamp-2 text-sm leading-snug font-bold text-[#172B25]">
                                  {product.name}
                                </p>
                                <p className="text-[11px] text-[#64748B]">
                                  Rp{product.price.toLocaleString("id-ID")} / {product.unit}
                                </p>
                              </div>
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
                              <p className="w-24 shrink-0 text-right text-sm font-extrabold text-[#047857] tabular-nums">
                                Rp{(product.price * qty).toLocaleString("id-ID")}
                              </p>
                            </div>
                          );
                        })}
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
                        <label htmlFor="checkout-buyer-name" className="text-xs font-bold text-[#172B25]">
                          Nama Lengkap Pembeli *
                        </label>
                        <input
                          id="checkout-buyer-name"
                          type="text"
                          value={buyerName}
                          onChange={(e) => setBuyerName(e.target.value)}
                          placeholder="Nama lengkap Anda"
                          className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3.5 text-sm focus:border-[#059669] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="checkout-buyer-wa" className="text-xs font-bold text-[#172B25]">
                          Nomor WhatsApp Pembeli *
                        </label>
                        <input
                          id="checkout-buyer-wa"
                          type="tel"
                          value={buyerWa}
                          onChange={(e) => setBuyerWa(e.target.value)}
                          onBlur={() => setBuyerWa(normalizeWaNumber(buyerWa))}
                          placeholder="08xxxxxxxxxx"
                          className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3.5 text-sm focus:border-[#059669] focus:outline-none"
                        />
                        <p className="mt-1 text-[10px] text-[#64748B]">
                          Format 08xxx / 628xxx. Berlaku untuk konfirmasi dari penjual.
                        </p>
                      </div>
                    </section>

                    <section aria-label="Metode pengambilan" className="space-y-3">
                      <h4 className="text-xs font-extrabold tracking-wide text-[#047857] uppercase">
                        Metode Pengambilan
                      </h4>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {[
                          { id: "pickup" as const, label: "Ambil di Lokasi UMKM" },
                          { id: "draiv" as const, label: "Antar ke Lokasi / Titik Wisata" },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setPickupMode(opt.id)}
                            className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold ${
                              pickupMode === opt.id
                                ? "border-[#059669] bg-[#ECFDF5] text-[#047857]"
                                : "border-[#172B25]/12 bg-white text-[#64748B]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      {pickupMode === "draiv" && (
                        <input
                          type="text"
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          placeholder="Alamat / patokan pengantaran (wajib untuk opsi Antar)"
                          className="h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3.5 text-sm focus:border-[#059669] focus:outline-none"
                        />
                      )}
                      <div>
                        <label htmlFor="checkout-note" className="text-xs font-bold text-[#172B25]">
                          Catatan Tambahan
                        </label>
                        <textarea
                          id="checkout-note"
                          value={orderNote}
                          onChange={(e) => setOrderNote(e.target.value)}
                          rows={2}
                          placeholder="Contoh: tidak pedas, kemasan kado, titip di depan gerbang wisata"
                          className="mt-1.5 w-full rounded-xl border border-[#172B25]/12 bg-white px-3.5 py-2.5 text-sm focus:border-[#059669] focus:outline-none"
                        />
                      </div>
                    </section>

                    <section aria-label="Metode pembayaran" className="space-y-3">
                      <h4 className="text-xs font-extrabold tracking-wide text-[#047857] uppercase">
                        Metode Pembayaran
                      </h4>
                      <div className="grid grid-cols-1 gap-2">
                        {[
                          { id: "qris" as const, label: "Bayar Sekarang via QRIS (QRIS Dinamis)" },
                          { id: "bayar_nanti" as const, label: "Bayar Nanti / Bayar di Tempat (COD / Ambil)" },
                        ].map((opt) => {
                          const qrisDisabled = opt.id === "qris" && !store.qris_image_url?.trim();
                          return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={qrisDisabled}
                            onClick={() => setPaymentMethod(opt.id)}
                            className={`flex min-h-[48px] items-center gap-2 rounded-xl border px-3 text-left text-xs font-bold ${
                              qrisDisabled
                                ? "cursor-not-allowed border-[#172B25]/10 bg-[#F8FAF9] text-[#94A3B8] opacity-70"
                                : paymentMethod === opt.id
                                  ? "border-[#059669] bg-[#ECFDF5] text-[#047857]"
                                  : "border-[#172B25]/12 bg-white text-[#64748B]"
                            }`}
                          >
                            <QrCode className="h-4 w-4 shrink-0" />
                            <span>{qrisDisabled ? "Bayar Sekarang via QRIS — belum tersedia" : opt.label}</span>
                          </button>
                          );
                        })}
                      </div>

                      {!store.qris_image_url?.trim() && (
                        <div className="rounded-2xl border-2 border-dashed border-[#94A3B8]/60 bg-[#F8FAF9] p-4 text-center">
                          <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-2xl border-2 border-dashed border-[#94A3B8]/70 bg-white">
                            <QrCode className="h-12 w-12 text-[#94A3B8]" aria-hidden="true" />
                          </div>
                          <p className="mt-3 text-sm font-extrabold text-[#172B25]">QRIS belum tersedia di toko ini</p>
                          <p className="mx-auto mt-1 max-w-[320px] text-xs leading-relaxed text-[#64748B]">Toko ini belum punya QRIS merchant asli. Silakan pakai Bayar Nanti / Bayar di Tempat (COD). Pembayaran dilakukan saat pesanan diterima atau diambil.</p>
                          <p className="mt-2 text-sm font-extrabold text-[#172B25] tabular-nums">Total Bayar: Rp{orderTotal.toLocaleString("id-ID")}</p>
                          <span className="mt-2 inline-block rounded-full bg-white px-3 py-1 font-mono text-xs font-extrabold text-[#047857]">#{orderCode}</span>
                        </div>
                      )}
                      {paymentMethod === "bayar_nanti" ? (
                        <p className="rounded-xl bg-[#F8FAF9] px-4 py-3 text-xs leading-relaxed text-[#64748B]">
                          Tanpa perlu upload bukti bayar. Pembayaran dilakukan langsung saat
                          pesanan diterima atau diambil di lokasi UMKM.
                        </p>
                      ) : !store.qris_image_url?.trim() ? (
                        <div className="rounded-2xl border-2 border-dashed border-[#94A3B8]/60 bg-[#F8FAF9] p-4 text-center">
                          <div className="mx-auto flex h-44 w-44 items-center justify-center rounded-2xl border-2 border-dashed border-[#94A3B8]/70 bg-white">
                            <QrCode className="h-20 w-20 text-[#94A3B8]" aria-hidden="true" />
                          </div>
                          <p className="mt-3 text-sm font-extrabold text-[#172B25]">
                            QRIS belum tersedia di toko ini
                          </p>
                          <p className="mx-auto mt-1 max-w-[320px] text-xs leading-relaxed text-[#64748B]">
                            Toko ini belum punya QRIS merchant asli. Silakan pilih Bayar Nanti /
                            Bayar di Tempat (COD). Pembayaran dilakukan saat pesanan diterima atau
                            diambil.
                          </p>
                          <p className="mt-2 text-sm font-extrabold text-[#172B25] tabular-nums">
                            Total Bayar: Rp{orderTotal.toLocaleString("id-ID")}
                          </p>
                          <span className="mt-2 inline-block rounded-full bg-white px-3 py-1 font-mono text-xs font-extrabold text-[#047857]">
                            #{orderCode}
                          </span>
                          <div>
                            <button
                              type="button"
                              onClick={() => setPaymentMethod("bayar_nanti")}
                              className="mt-3 inline-flex min-h-[48px] items-center rounded-full bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#047857]"
                            >
                              Gunakan Bayar Nanti
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3 rounded-2xl border border-[#059669]/25 bg-[#ECFDF5]/50 p-4">
                          <div className="flex flex-col items-center gap-2">
                            <img
                              src={store.qris_image_url}
                              alt="QRIS toko untuk pembayaran"
                              onError={imageFallbackHandler(FALLBACK_DETAIL_IMAGE)}
                              referrerPolicy="no-referrer"
                              className="h-44 w-44 rounded-2xl border border-[#172B25]/10 bg-white object-contain p-2"
                            />
                            <p className="text-center text-[11px] font-semibold text-[#64748B]">
                              QRIS milik toko ini
                            </p>
                            <p className="text-base font-extrabold text-[#172B25] tabular-nums">
                              Total Bayar: Rp{orderTotal.toLocaleString("id-ID")}
                            </p>
                            <span className="rounded-full bg-white px-3 py-1 font-mono text-xs font-extrabold text-[#047857]">
                              #{orderCode}
                            </span>
                            <a
                              href={store.qris_image_url}
                              download={`QRIS-${orderCode}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#059669]/40 bg-white px-4 text-xs font-bold text-[#047857] hover:bg-[#D1FAE5]"
                            >
                              <Download className="h-4 w-4" />
                              <span>Download / Simpan Gambar QRIS</span>
                            </a>
                          </div>

                          <div>
                            <label
                              htmlFor="checkout-proof"
                              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-dashed border-[#059669]/50 bg-white px-4 text-xs font-bold text-[#047857]"
                            >
                              <Upload className="h-4 w-4" />
                              <span>
                                {proofImage ? "Ganti Bukti Pembayaran" : "Upload Bukti Pembayaran *"}
                              </span>
                              <input
                                id="checkout-proof"
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="sr-only"
                                onChange={(e) => {
                                  void handleProofFile(e.target.files?.[0]);
                                  e.target.value = "";
                                }}
                              />
                            </label>
                            <p className="mt-1 text-center text-[10px] text-[#64748B]">
                              JPG/PNG/WebP, otomatis dikompresi maks 1000px. Wajib untuk QRIS.
                            </p>
                            {proofImage && (
                              <div className="mt-2 flex items-center gap-3 rounded-xl bg-white p-2.5">
                                <img
                                  src={proofImage}
                                  alt="Pratinjau bukti pembayaran"
                                  onError={imageFallbackHandler(FALLBACK_DETAIL_IMAGE)}
                                  className="h-14 w-14 shrink-0 rounded-lg object-cover"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-xs font-bold text-[#172B25]">
                                    {proofName || "Bukti pembayaran"}
                                  </p>
                                  <p className="text-[11px] text-[#047857]">
                                    Terkompresi dan siap dilampirkan di WhatsApp.
                                  </p>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </section>

                    {checkoutReminder && paymentMethod === "qris" && (
                      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
                        <p className="text-sm leading-relaxed font-semibold text-amber-900">
                          Pesanan siap dikirim! Jangan lupa lampirkan foto bukti transfer dari
                          galeri Anda saat chat WhatsApp terbuka.
                        </p>
                        <p className="mt-1 text-xs text-amber-800">
                          Pesanan dan bukti bayar sudah tersimpan di riwayat Pesanan Saya.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-[#172B25]/10 bg-white px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-semibold text-[#64748B]">Total Tagihan</p>
                        <p className="text-base font-extrabold text-[#047857] tabular-nums">
                          Rp{orderTotal.toLocaleString("id-ID")}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleSendOrder}
                        className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#047857]"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>{checkoutReminder ? "Buka WhatsApp Sekarang" : "Kirim via WhatsApp"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
                  </>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {facilities.length > 0 && (
                    <div className="rounded-2xl border border-[#172B25]/8 p-4">
                      <h3 className="text-sm font-bold text-[#172B25]">Fasilitas</h3>
                      <ul className="mt-2.5 space-y-1.5 text-sm text-[#64748B]">
                        {facilities.map((fac) => (
                          <li key={fac} className="flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#047857]" />
                            <span>{fac}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="rounded-2xl border border-[#172B25]/8 p-4">
                    <h3 className="text-sm font-bold text-[#172B25]">Aksesibilitas &amp; Tips</h3>
                    {place.accessibility && (
                      <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
                        <strong className="text-[#172B25]">Akses:</strong> {place.accessibility}
                      </p>
                    )}
                    {place.tips && (
                      <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
                        <strong className="text-[#172B25]">Tips:</strong> {place.tips}
                      </p>
                    )}
                  </div>

                  {place.kind === "destination" && (
                    <section
                      aria-labelledby="visitor-tips-heading"
                      className="overflow-hidden rounded-2xl border border-[#047857]/20 bg-gradient-to-br from-[#ECFDF5] to-white p-5"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#047857] text-white">
                          <Info className="h-4.5 w-4.5" />
                        </span>
                        <div>
                          <h3 id="visitor-tips-heading" className="text-sm font-extrabold text-[#064E3B]">
                            Tips Pengunjung
                          </h3>
                          <p className="text-[11px] font-semibold text-[#64748B]">
                            Persiapan aman &amp; nyaman selama berkunjung
                          </p>
                        </div>
                      </div>

                      <h4 className="mt-4 text-xs font-extrabold tracking-wide text-[#047857] uppercase">
                        Wajib Bawa
                      </h4>
                      <ul className="mt-2 space-y-1.5">
                        {VISITOR_TIPS_BRING.map((item) => (
                          <li key={item} className="flex items-start gap-2 text-sm leading-relaxed text-[#334155]">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>

                      <h4 className="mt-4 text-xs font-extrabold tracking-wide text-rose-600 uppercase">
                        Wajib Hindari
                      </h4>
                      <ul className="mt-2 space-y-1.5">
                        {VISITOR_TIPS_AVOID.map((item) => (
                          <li key={item} className="flex items-start gap-2 text-sm leading-relaxed text-[#334155]">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </div>
              </>
            )}

            {detailTab === "reviews" && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#64748B]">
                    Rating berasal dari pengguna internal ExplorePangkep.
                  </p>
                  <select
                    aria-label="Urutkan ulasan"
                    value={reviewSort}
                    onChange={(e) => setReviewSort(e.target.value as "newest" | "highest")}
                    className="h-9 rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-xs font-semibold text-[#172B25]"
                  >
                    <option value="newest">Ulasan Terbaru</option>
                    <option value="highest">Rating Tertinggi</option>
                  </select>
                </div>

                <form
                  onSubmit={handleSubmitReview}
                  className="space-y-4 rounded-2xl border border-[#172B25]/8 bg-[#F8FAF9] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-sm font-bold text-[#172B25]">Tulis Ulasan</h3>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          aria-label={`Beri ${star} bintang`}
                          onClick={() => setRating(star)}
                          className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg bg-white"
                        >
                          <Star
                            className={`h-4 w-4 ${
                              star <= rating
                                ? "fill-amber-400 text-amber-400"
                                : "text-[#CBD5E1]"
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  {!user && (
                    <input
                      type="text"
                      value={authorName}
                      onChange={(e) => setAuthorName(e.target.value)}
                      placeholder="Nama Anda (opsional)"
                      className="h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3.5 text-sm focus:border-[#047857] focus:outline-none"
                    />
                  )}

                  <textarea
                    rows={3}
                    required
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Bagikan pengalaman berkunjung, rasa makanan, atau tips..."
                    className="w-full rounded-xl border border-[#172B25]/12 bg-white p-3.5 text-sm focus:border-[#047857] focus:outline-none"
                  />

                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <input
                      type="url"
                      value={photoUrl}
                      onChange={(e) => setPhotoUrl(e.target.value)}
                      placeholder="URL foto pengalaman (https://..., opsional)"
                      className="h-11 flex-1 rounded-xl border border-[#172B25]/12 bg-white px-3.5 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={submittingReview}
                      className="min-h-[44px] rounded-full bg-[#047857] px-6 text-sm font-bold text-white hover:bg-[#064E3B] disabled:opacity-60"
                    >
                      {submittingReview ? "Mengirim..." : "Kirim Ulasan"}
                    </button>
                  </div>
                </form>

                {sortedReviews.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[#64748B]">
                    Belum ada ulasan yang disetujui untuk tempat ini.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {sortedReviews.map((rev) => (
                      <div
                        key={rev.id}
                        className="rounded-2xl border border-[#172B25]/8 bg-white p-4"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-bold text-[#172B25]">{rev.author_name}</p>
                            <p className="text-xs text-[#64748B]">
                              {rev.created_at} · {rev.rating_source}
                            </p>
                          </div>
                          <span className="flex items-center gap-1 text-sm font-bold text-[#172B25] tabular-nums">
                            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                            {rev.rating}.0
                          </span>
                        </div>
                        <p className="mt-2.5 text-sm leading-relaxed text-[#172B25]/85">
                          {rev.comment}
                        </p>
                        {rev.photo_url && (
                          <img
                            src={rev.photo_url}
                            alt={`Foto oleh ${rev.author_name}`}
                            referrerPolicy="no-referrer"
                            className="mt-3 h-36 w-52 rounded-xl object-cover"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {detailTab === "location" && (
              <div className="space-y-4">
                <div className="relative overflow-hidden rounded-2xl border border-[#172B25]/10">
                  <div ref={mapContainerRef} className="h-72 w-full" />
                  <button
                    type="button"
                    onClick={() =>
                      setMapStyle((s) => (s === "street" ? "satellite" : "street"))
                    }
                    className="absolute top-3 right-3 z-[400] inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-white/95 px-3 py-1.5 text-xs font-bold text-[#172B25] shadow-md backdrop-blur-md hover:bg-[#EAF4EF] hover:text-[#075B43]"
                  >
                    <Layers className="h-3.5 w-3.5 text-[#075B43]" />
                    <span>{mapStyle === "street" ? "Satelit" : "Peta Jalan"}</span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F5F5F0] p-4 text-xs">
                  <div>
                    <p className="font-bold text-[#172B25]">{place.address}</p>
                    <p className="font-mono-num mt-0.5 text-[#64748B]">
                      {place.lat.toFixed(4)}, {place.lng.toFixed(4)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={getGoogleMapsNavigateUrl(place)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#075B43] px-4 font-bold text-white hover:bg-[#054533]"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      <span>Navigasi Google Maps</span>
                    </a>
                    {isIslandLocation(place.region, place.name) && (
                      <a
                        href={getGoogleMapsPierNavigateUrl()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#075B43]/30 bg-white px-4 font-bold text-[#075B43] hover:bg-[#EAF4EF]"
                      >
                        <Anchor className="h-3.5 w-3.5" />
                        <span>Ke Dermaga Maccini Baji</span>
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right CTA Column */}
          <aside className="space-y-3 lg:col-span-4">
            <div className="rounded-2xl border border-[#172B25]/8 bg-[#F5F5F0] p-4">
              <p className="text-xs font-medium text-[#64748B]">Estimasi Biaya / Tiket</p>
              <p className="mt-0.5 text-xl font-extrabold text-[#172B25] tabular-nums">
                {priceSummary}
              </p>
            </div>

            <a
              href={getGoogleMapsNavigateUrl(place)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#075B43] px-5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#054533]"
            >
              <Navigation className="h-4 w-4" />
              <span>Navigasi Google Maps</span>
            </a>

            {isIslandLocation(place.region, place.name) && (
              <a
                href={getGoogleMapsPierNavigateUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-[#075B43]/25 bg-sky-50 px-5 text-xs font-bold text-[#075B43] hover:bg-sky-100"
              >
                <Anchor className="h-4 w-4" />
                <span>Arahkan ke Dermaga Penyeberangan</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => onOpenOnMap(place)}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#075B43]/30 bg-white px-5 text-sm font-bold text-[#075B43] hover:bg-[#EAF4EF]"
            >
              <MapPin className="h-4 w-4" />
              <span>Lihat di Peta ExplorePangkep</span>
            </button>

            {place.kind !== "destination" && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleOrderViaDraiv}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#059669] px-5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#047857]"
                >
                  <Store className="h-4 w-4" />
                  <span>Pesan di Aplikasi Draiv</span>
                </button>
                <p className="rounded-xl bg-[#ECFDF5] px-3 py-2 text-[11px] leading-relaxed text-[#047857]">
                  Nama usaha dan alamat akan disalin. Pengantaran diproses lewat aplikasi Draiv Pangkep dengan kurir lokal.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => onAddToItinerary(place)}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#075B43]/20 bg-[#EAF4EF]/60 px-5 text-sm font-bold text-[#075B43] hover:bg-[#EAF4EF]"
            >
              <Plus className="h-4 w-4" />
              <span>Masukkan ke Itinerary</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleFavorite(place.id)}
              className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border px-5 text-sm font-bold transition-colors ${
                isFavorite
                  ? "border-[#075B43] bg-[#EAF4EF] text-[#075B43]"
                  : "border-[#172B25]/15 bg-white text-[#172B25] hover:bg-[#F5F5F0]"
              }`}
            >
              <Heart className={`h-4 w-4 ${isFavorite ? "fill-[#075B43] text-[#075B43]" : ""}`} />
              <span>{isFavorite ? "Tersimpan di Favorit" : "Tambah ke Favorit"}</span>
            </button>

            <div className="rounded-2xl bg-[#F5F5F0] p-4 text-xs leading-relaxed text-[#64748B]">
              <Info className="mr-1.5 inline h-3.5 w-3.5 text-[#075B43]" />
              Informasi harga tiket dan jam operasional bersifat perkiraan apabila belum terverifikasi langsung oleh pengelola setempat.
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
