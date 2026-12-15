import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  MapPin,
  Mountain,
  Sparkles,
  Star,
  Store,
  Waves,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AppPage, Place, SiteSettings, UmkmProfile } from "../types";
import { totalUmkmCount } from "../lib/umkmCounts";
import { getHomeSlides } from "../lib/siteSettings";

interface HomeViewProps {
  places: Place[];
  umkmStores?: UmkmProfile[];
  siteSettings?: SiteSettings | null;
  onSelectPlace: (place: Place) => void;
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

const SLIDES = [
  {
    id: "karst",
    image: "/src/assets/images/rammang_rammang_hero_1797221897340.jpg",
    alt: "Menara karst purba dan hamparan hijau Balocci, Pangkep",
    eyebrow: "Balocci & Tondong Tallasa",
    title: "Pegunungan Karst Terbesar Kedua di Dunia",
    description:
      "Menara karst purba yang megah berdiri di atas sawah hijau berkabut — lanskap ikonik Pangkep yang diakui dunia.",
  },
  {
    id: "spermonde",
    image: "/src/assets/images/pangkep_marine_island_1797221897512.jpg",
    alt: "Pantai pasir putih dan laut toska di Kepulauan Spermonde",
    eyebrow: "Pulau Camba-Cambang & Spermonde",
    title: "115 Gugusan Pulau Eksotis",
    description:
      "Pasir putih lembut dan air toska sebening kaca di jantung Kepulauan Spermonde, dekat dari dermaga Maccini Baji.",
  },
  {
    id: "leang-lonrong",
    image: "/src/assets/images/pangkep_leang_lonrong_1797221990001.jpg",
    alt: "Mata air jernih Leang Lonrong yang mengalir dari tebing karst",
    eyebrow: "Leang Lonrong · Minasatene",
    title: "Hidden Gem Wisata Alam Pangkep",
    description:
      "Mata air jernih yang mengalir langsung dari tebing karst prasejarah — sejuk, tenang, dan masih jarang dikunjungi.",
  },
  {
    id: "kapoposang",
    image: "/src/assets/images/pangkep_kapoposang_underwater_1797221990002.jpg",
    alt: "Penyu hijau berenang di atas terumbu karang Pulau Kapoposang",
    eyebrow: "Pulau Kapoposang Marine Park",
    title: "Surga Bawah Laut Pulau Kapoposang",
    description:
      "Terumbu karang warna-warni dan penyu hijau yang berenang bebas di taman wisata perairan kebanggaan Pangkep.",
  },
  {
    id: "senja-tambak",
    image: "/src/assets/images/pangkep_sunset_tambak_1797221990003.jpg",
    alt: "Senja keemasan di atas tambak pesisir Pangkep",
    eyebrow: "Bandeng Tanpa Duri & Sop Saudara",
    title: "Senja Tambak & Kuliner Khas Pangkep",
    description:
      "Langit jingga di atas tambak pesisir, berpadu dengan bandeng tanpa duri dan Sop Saudara yang bikin rindu.",
  },
];

interface QuickStat {
  value: string;
  label: string;
  badge: string;
  icon: LucideIcon;
  tone: string;
  chip: string;
  action?: "umkm-directory";
}

const STATS: QuickStat[] = [
  {
    value: "48+",
    label: "Destinasi & Hidden Gem",
    badge: "+12 Baru",
    icon: Mountain,
    tone: "pk-tone-teal",
    chip: "pk-chip-teal",
  },
  {
    value: "__UMKM_TOTAL__",
    label: "UMKM Terdaftar",
    badge: "Lokal",
    icon: Store,
    tone: "pk-tone-coral",
    chip: "pk-chip-coral",
    action: "umkm-directory",
  },
  {
    value: "115",
    label: "Gugusan Pulau Eksotis",
    badge: "Spermonde",
    icon: Waves,
    tone: "pk-tone-sky",
    chip: "pk-chip-sky",
  },
  {
    value: "4.9",
    label: "Rating Wisatawan & Warga",
    badge: "Komunitas",
    icon: Star,
    tone: "pk-tone-amber",
    chip: "pk-chip-amber",
  },
];

type CuratedFilter = "all" | "hidden" | "umkm";

const FILTERS: Array<{ id: CuratedFilter; label: string }> = [
  { id: "all", label: "Semua" },
  { id: "hidden", label: "Hidden Gem & Pulau" },
  { id: "umkm", label: "UMKM & Kuliner" },
];

interface CuratedItem {
  id: string;
  group: "hidden" | "umkm";
  badge: string;
  badgeClass: string;
  image: string;
  imageAlt: string;
  title: string;
  location: string;
  price: string;
  rating: string;
  action: string;
  actionType: "ask" | "order";
  placeMatch: string;
  fallbackQuery: string;
  daengUdaMessage: string;
}

const CURATED: CuratedItem[] = [
  {
    id: "leang-lonrong",
    group: "hidden",
    badge: "Hidden Gem Karst",
    badgeClass: "bg-[#0D9488]/95 text-white",
    image: "/src/assets/images/pangkep_leang_lonrong_1797221990001.jpg",
    imageAlt: "Permandian alam Leang Lonrong dengan air toska jernih",
    title: "Permandian Alam Leang Lonrong",
    location: "Kec. Minasatene • 15 Menit dari Kota",
    price: "Ticket Rp 10.000",
    rating: "4.9",
    action: "Tanya Daeng Uda →",
    actionType: "ask",
    placeMatch: "leang lonrong",
    fallbackQuery: "Leang Lonrong",
    daengUdaMessage:
      "Leang Lonrong ada di Kec. Minasatene, sekitar 15 menit dari Kota Pangkep. Tiketnya sekitar Rp 10.000. Mau Daeng Uda carikan hidden gem karst lainnya?",
  },
  {
    id: "camba-cambang",
    group: "hidden",
    badge: "Wisata Bahari",
    badgeClass: "bg-[#0284C7]/95 text-white",
    image: "/src/assets/images/pangkep_marine_island_1797221897512.jpg",
    imageAlt: "Pantai pasir putih Pulau Camba-Cambang dan laut toska",
    title: "Pulau Camba-Cambang & Kapoposang",
    location: "Dermaga Maccini Baji",
    price: "Boat from Rp 35.000",
    rating: "4.8",
    action: "Tanya Daeng Uda →",
    actionType: "ask",
    placeMatch: "camba-cambang",
    fallbackQuery: "Pulau Camba-Cambang",
    daengUdaMessage:
      "Semua kapal ke Camba-Cambang dan Kapoposang berangkat dari Dermaga Maccini Baji, mulai Rp 35.000. Mau Daeng Uda tunjukkan pilihan pulau lainnya?",
  },
  {
    id: "bolu-bandeng",
    group: "umkm",
    badge: "UMKM Unggulan",
    badgeClass: "bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white",
    image: "/src/assets/images/pangkep_kuliner_sop_saudara_1797221897812.jpg",
    imageAlt: "Bandeng bakar tanpa duri dan Sop Saudara khas Pangkep",
    title: "Sentra Bolu (Bandeng) Tanpa Duri",
    location: "Pangkajene",
    price: "Rp 45.000 / ekor",
    rating: "5.0",
    action: "Pesan / Cek Lokasi →",
    actionType: "order",
    placeMatch: "bandeng",
    fallbackQuery: "Bandeng",
    daengUdaMessage:
      "Sentra bolu bandeng tanpa duri ada di Pangkajene, sekitar Rp 45.000 per ekor. Mau Daeng Uda tampilkan UMKM lain di sekitarnya?",
  },
];

const NAV_LINKS: Array<{ id: AppPage; label: string }> = [
  { id: "home", label: "Beranda" },
  { id: "explore", label: "Jelajah" },
  { id: "map", label: "Peta" },
  { id: "itinerary", label: "Itinerary" },
  { id: "culture", label: "Budaya" },
  { id: "gallery", label: "Galeri" },
  { id: "assistant", label: "Asisten AI" },
  { id: "about-pangkep", label: "About Pangkep" },
  { id: "maritime", label: "Cuaca & Kapal" },
];

export function HomeView({ places, umkmStores = [], siteSettings, onSelectPlace, onNavigate }: HomeViewProps) {
  const SLIDES = getHomeSlides(siteSettings);
  const [slideIndex, setSlideIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [filter, setFilter] = useState<CuratedFilter>("all");
  const touchStartX = useRef<number | null>(null);

  const slideCount = SLIDES.length;

  const goNext = useCallback(() => {
    setSlideIndex((prev) => (prev + 1) % slideCount);
  }, [slideCount]);

  const goPrev = useCallback(() => {
    setSlideIndex((prev) => (prev - 1 + slideCount) % slideCount);
  }, [slideCount]);

  useEffect(() => {
    if (paused) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % slideCount);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [paused, slideIndex, slideCount]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const delta = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 48) return;
    if (delta < 0) goNext();
    else goPrev();
  };

  const activeSlide = SLIDES[slideIndex];

  const openCuratedPlace = (item: CuratedItem) => {
    const match = places.find((p) =>
      p.name.toLowerCase().includes(item.placeMatch.toLowerCase())
    );
    if (match) onSelectPlace(match);
    else onNavigate("explore", { q: item.fallbackQuery });
  };

  const askDaengUda = (message: string) => {
    window.dispatchEvent(
      new CustomEvent("pangkephub:daeng-uda", { detail: { message } })
    );
  };

  const umkmTotal = totalUmkmCount(places, umkmStores);

  const visibleCurated = CURATED.filter(
    (item) => filter === "all" || item.group === filter
  );

  return (
    <div className="space-y-8 pb-10 sm:space-y-10">
      {/* HERO CAROUSEL — 5 pesona Pangkep */}
      <section
        aria-roledescription="carousel"
        aria-label="Pesona Pangkep"
        className="pk-hero relative overflow-hidden rounded-[28px] border border-white/10 bg-[#050B16] sm:rounded-[34px]"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={() => setPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="relative h-[548px] sm:h-[580px] lg:h-[610px]">
          {SLIDES.map((slide, index) => {
            const isActive = index === slideIndex;
            return (
              <div
                key={slide.id}
                aria-hidden={!isActive}
                className={`absolute inset-0 transition-opacity duration-[900ms] ease-out ${
                  isActive ? "opacity-100" : "pointer-events-none opacity-0"
                }`}
              >
                <img
                  src={slide.image}
                  alt={slide.alt}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className={`h-full w-full object-cover transition-transform duration-[7000ms] ease-out ${
                    isActive ? "scale-[1.06]" : "scale-100"
                  }`}
                />
              </div>
            );
          })}

          {/* Cinematic dark gradient overlays */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#050B16]/95 via-[#050B16]/62 to-[#050B16]/10" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050B16] via-[#050B16]/25 to-[#050B16]/15" />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_78%_18%,rgba(13,148,136,0.3),transparent_55%)]" />

          {/* Slide copy + primary CTAs */}
          <div className="relative z-10 flex h-full flex-col justify-end p-6 pb-20 sm:p-9 sm:pb-20 lg:p-12 lg:pb-14">
            <div key={activeSlide.id} className="pk-slide-in max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10px] font-bold tracking-[0.16em] text-[#99F6E4] uppercase backdrop-blur-md sm:text-[11px]">
                <MapPin className="h-3 w-3 shrink-0" />
                {activeSlide.eyebrow}
              </span>
              <h1 className="mt-4 text-[32px] leading-[1.05] font-extrabold tracking-tight text-white sm:text-4xl lg:text-[52px]">
                {activeSlide.title}
              </h1>
              <p className="mt-3 max-w-xl text-[13px] leading-relaxed text-slate-200/85 sm:text-[15px]">
                {activeSlide.description}
              </p>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => onNavigate("explore", { kind: "destination" })}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-gradient-to-r from-[#0D9488] to-[#0F766E] px-5 text-[13px] font-bold text-white shadow-[0_18px_36px_-14px_rgba(13,148,136,0.95)] ring-1 ring-white/15 ring-inset transition-all hover:brightness-110 active:scale-[0.98] sm:px-6 sm:text-sm"
              >
                <Compass className="h-4 w-4 shrink-0" />
                <span>Eksplor Hidden Gem</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate("explore", { kind: "umkm" })}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 text-[13px] font-bold text-white backdrop-blur-xl transition-all hover:border-white/45 hover:bg-white/20 active:scale-[0.98] sm:px-6 sm:text-sm"
              >
                <Store className="h-4 w-4 shrink-0" />
                <span>Direktori UMKM</span>
              </button>
            </div>
          </div>

          {/* Side arrows (tablet & desktop) */}
          <button
            type="button"
            onClick={goPrev}
            aria-label="Slide sebelumnya"
            className="absolute top-1/2 left-4 z-20 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#050B16]/45 text-white backdrop-blur-md transition-all hover:scale-105 hover:bg-white hover:text-[#0B1120] active:scale-95 sm:flex sm:left-5 sm:h-12 sm:w-12"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Slide berikutnya"
            className="absolute top-1/2 right-4 z-20 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#050B16]/45 text-white backdrop-blur-md transition-all hover:scale-105 hover:bg-white hover:text-[#0B1120] active:scale-95 sm:flex sm:right-5 sm:h-12 sm:w-12"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          {/* Compact arrows (mobile) */}
          <div className="absolute top-4 right-4 z-20 flex items-center gap-1 rounded-full border border-white/15 bg-[#050B16]/45 p-1 backdrop-blur-md sm:hidden">
            <button
              type="button"
              onClick={goPrev}
              aria-label="Slide sebelumnya"
              className="flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 active:scale-95"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Slide berikutnya"
              className="flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 active:scale-95"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Pagination dots + counter */}
          <div className="absolute right-4 bottom-4 z-20 flex items-center gap-3 rounded-full border border-white/15 bg-[#050B16]/55 px-3 py-2 backdrop-blur-md sm:right-8 sm:bottom-6">
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Pilih slide">
              {SLIDES.map((slide, index) => {
                const isActive = index === slideIndex;
                return (
                  <button
                    key={slide.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`Slide ${index + 1}: ${slide.title}`}
                    onClick={() => setSlideIndex(index)}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      isActive
                        ? "w-6 bg-[#2DD4BF]"
                        : "w-1.5 bg-white/35 hover:bg-white/70"
                    }`}
                  />
                );
              })}
            </div>
            <span className="text-[11px] font-bold tracking-[0.14em] text-white/70 tabular-nums">
              <span className="text-[13px] text-white">
                {String(slideIndex + 1).padStart(2, "0")}
              </span>{" "}
              / {String(slideCount).padStart(2, "0")}
            </span>
          </div>
        </div>
      </section>

      {/* BENTO QUICK STATS */}
      <section aria-label="Statistik ekosistem ExplorePangkep" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {STATS.map((stat) => {
          const Icon = stat.icon;
          const displayValue = stat.value === "__UMKM_TOTAL__" ? `${umkmTotal}+` : stat.value;
          const isUmkmStat = stat.action === "umkm-directory";
          const inner = (
            <>
              <div className="flex items-start justify-between gap-2">
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-2xl ${stat.tone} transition-transform duration-300 group-hover:scale-105`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span className={`pk-chip ${stat.chip} shrink-0 whitespace-nowrap`}>
                  {stat.badge}
                </span>
              </div>
              <p className="pk-heading mt-4 text-[28px] leading-none font-extrabold tracking-tight tabular-nums sm:text-[34px]">
                {displayValue}
              </p>
              <p className="pk-muted mt-2 text-[11px] leading-snug font-semibold sm:text-[13px]">
                {stat.label}
              </p>
              {isUmkmStat && (
                <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#0D9488]">
                  Lihat direktori per kecamatan
                  <ArrowRight className="h-3.5 w-3.5" />
                </p>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-8 -bottom-10 h-28 w-28 rounded-full bg-[#0D9488]/20 opacity-70 blur-2xl transition-opacity duration-300 group-hover:opacity-100"
              />
            </>
          );
          return isUmkmStat ? (
            <button
              key={stat.label}
              type="button"
              onClick={() => onNavigate("about-pangkep")}
              aria-label={`${displayValue} UMKM terdaftar. Buka direktori UMKM per kecamatan.`}
              className="pk-glass group relative overflow-hidden rounded-3xl p-4 text-left transition-all duration-300 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-[#2DD4BF] sm:p-5"
            >
              {inner}
            </button>
          ) : (
            <div
              key={stat.label}
              className="pk-glass group relative overflow-hidden rounded-3xl p-4 transition-all duration-300 hover:-translate-y-0.5 sm:p-5"
            >
              {inner}
            </div>
          );
        })}
      </section>

      {/* CURATED RECOMMENDATIONS */}
      <section aria-label="Rekomendasi pilihan hari ini" className="space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <span className="pk-eyebrow">
              <Sparkles className="h-3.5 w-3.5" />
              Kurasi ExplorePangkep
            </span>
            <h2 className="pk-heading mt-2.5 text-2xl font-extrabold tracking-tight sm:text-[32px]">
              Rekomendasi Pilihan Hari Ini
            </h2>
            <p className="pk-muted mt-1.5 max-w-lg text-[13px] leading-relaxed sm:text-sm">
              Tiga pengalaman terbaik pilihan warga dan wisatawan — dari karst tersembunyi sampai kuliner legendaris.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter rekomendasi"
            className="pk-glass no-scrollbar -mx-4 flex max-w-full items-center gap-1.5 self-start overflow-x-auto rounded-2xl p-1.5 px-4 sm:mx-0 sm:px-1.5 lg:self-end"
          >
            {FILTERS.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[40px] shrink-0 rounded-xl px-4 text-xs font-bold whitespace-nowrap transition-all duration-200 ${
                    active
                      ? "bg-gradient-to-r from-[#0D9488] to-[#0F766E] text-white shadow-[0_12px_26px_-14px_rgba(13,148,136,0.95)]"
                      : "pk-muted hover:bg-[var(--pk-chip-bg)] hover:text-[var(--pk-heading)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          key={filter}
          className="pk-fade-in grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5"
        >
          {visibleCurated.map((item) => (
            <article key={item.id} className="pk-card group flex flex-col rounded-3xl p-3">
              <button
                type="button"
                onClick={() => openCuratedPlace(item)}
                aria-label={`Lihat detail ${item.title}`}
                className="relative block w-full overflow-hidden rounded-2xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF]"
              >
                <img
                  src={item.image}
                  alt={item.imageAlt}
                  referrerPolicy="no-referrer"
                  className="h-48 w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06] sm:h-52"
                />
                <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050B16]/65 via-transparent to-transparent" />
                <span
                  className={`absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold shadow-lg backdrop-blur-md ${item.badgeClass}`}
                >
                  {item.badge}
                </span>
                <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full border border-white/20 bg-[#050B16]/55 px-2.5 py-1.5 text-xs font-extrabold text-white tabular-nums backdrop-blur-md">
                  <Star className="h-3.5 w-3.5 fill-[#FBBF24] text-[#FBBF24]" />
                  {item.rating}
                </span>
              </button>

              <div className="flex flex-1 flex-col px-2 pt-4 pb-2">
                <p className="pk-muted flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.04em]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#14B8A6]" />
                  <span>{item.location}</span>
                </p>
                <button
                  type="button"
                  onClick={() => openCuratedPlace(item)}
                  className="pk-heading mt-1.5 text-left text-[18px] leading-snug font-extrabold tracking-tight transition-colors hover:text-[var(--pk-teal-ink)] sm:text-xl"
                >
                  {item.title}
                </button>

                <div className="mt-4 flex flex-1 flex-col justify-end">
                  <div className="pk-divider flex items-center justify-between gap-3 border-t pt-3.5">
                    <span className="pk-heading text-[15px] font-extrabold tracking-tight tabular-nums">
                      {item.price}
                    </span>
                    <span className="pk-muted hidden text-[10px] font-bold tracking-[0.14em] uppercase sm:inline">
                      Pangkep
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      item.actionType === "ask"
                        ? askDaengUda(item.daengUdaMessage)
                        : openCuratedPlace(item)
                    }
                    className={`mt-4 inline-flex min-h-[46px] w-full items-center justify-between gap-2 rounded-2xl px-4 text-[13px] font-bold transition-all active:scale-[0.99] ${
                      item.actionType === "ask"
                        ? "pk-action-ask"
                        : "pk-action-order"
                    }`}
                  >
                    <span>{item.action}</span>
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/10">
                      {item.actionType === "ask" ? (
                        <Sparkles className="h-3.5 w-3.5" />
                      ) : (
                        <Store className="h-3.5 w-3.5" />
                      )}
                    </span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

export { NAV_LINKS };
