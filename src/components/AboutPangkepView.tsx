import { useMemo, useState } from "react";
import {
  ArrowRight,
  Building2,
  ChevronRight,
  Citrus,
  Fish,
  Landmark,
  Layers,
  MapPin,
  Mountain,
  Shell,
  Sparkles,
  Store,
  TreePalm,
  Ship,
  UtensilsCrossed,
  Waves,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import { DistrictPanel, type DistrictDetail } from "./DistrictPanel";
import { MarineInfoPanel } from "./MarineInfoPanel";
import { districtUmkmCount, totalUmkmCount } from "../lib/umkmCounts";
import type { AppPage, Place } from "../types";

export interface AboutPangkepFilter {
  kind?: string;
  category?: string;
  region?: string;
  q?: string;
  localGemsOnly?: boolean;
}

type RegionCategory = DistrictDetail["category"];
type FilterTab = "all" | RegionCategory;

interface DistrictData extends DistrictDetail {
  /** Primary commodity icon shown on the compact card. */
  icon: LucideIcon;
}

const DISTRICTS: DistrictData[] = [
  {
    name: "Kec. Pangkajene",
    shortName: "Pangkajene",
    code: "73.10.04",
    category: "daratan",
    categoryLabel: "Daratan & Pesisir",
    summary: "Pusat perdagangan & pengolahan hasil tambak.",
    commodities: ["Padi sawah", "Ikan bandeng", "Udang vaname", "Olahan bandeng tanpa tulang"],
    pinClass: "left-[52%] top-[46%]",
    pinLabel: "73.10.04",
    icon: Fish,
  },
  {
    name: "Kec. Minasatene",
    shortName: "Minasatene",
    code: "73.10.10",
    category: "daratan",
    categoryLabel: "Daratan & Pesisir",
    summary: "Lumbung padi daratan & potensi tambang marmer.",
    commodities: ["Padi sawah", "Palawija (jagung, kacang tanah)", "Batu marmer", "Batu kapur karst"],
    pinClass: "left-[60%] top-[36%]",
    pinLabel: "73.10.10",
    icon: Wheat,
  },
  {
    name: "Kec. Bungoro",
    shortName: "Bungoro",
    code: "73.10.06",
    category: "daratan",
    categoryLabel: "Daratan & Pesisir",
    summary: "Sentra industri mineral & perikanan pesisir.",
    commodities: ["Padi sawah", "Jeruk Pamelo", "Batu kapur & tanah liat (industri semen)", "Bandeng", "Udang"],
    pinClass: "left-[44%] top-[34%]",
    pinLabel: "73.10.06",
    icon: Citrus,
  },
  {
    name: "Kec. Labakkang",
    shortName: "Labakkang",
    code: "73.10.07",
    category: "daratan",
    categoryLabel: "Daratan & Pesisir",
    summary: "Sentra utama Jeruk Pamelo & garam pesisir.",
    commodities: ["Padi sawah", "Jeruk Pamelo", "Ikan bandeng", "Udang", "Rumput laut", "Garam rakyat"],
    pinClass: "left-[38%] top-[44%]",
    pinLabel: "73.10.07",
    icon: Citrus,
  },
  {
    name: "Kec. Ma'rang",
    shortName: "Ma'rang",
    code: "73.10.08",
    category: "daratan",
    categoryLabel: "Daratan & Pesisir",
    summary: "Sentra perkebunan Jeruk Pamelo paling terkenal.",
    commodities: ["Jeruk Pamelo (ikon utama)", "Padi sawah", "Ikan bandeng", "Udang", "Kepiting bakau", "Rumput laut"],
    pinClass: "left-[40%] top-[26%]",
    pinLabel: "73.10.08",
    icon: Citrus,
  },
  {
    name: "Kec. Segeri",
    shortName: "Segeri",
    code: "73.10.09",
    category: "daratan",
    categoryLabel: "Daratan & Pesisir",
    summary: "Lumbung padi wilayah utara & lahan penggaraman luas.",
    commodities: ["Padi sawah", "Palawija", "Ikan bandeng", "Udang", "Kepiting", "Garam rakyat"],
    pinClass: "left-[46%] top-[16%]",
    pinLabel: "73.10.09",
    icon: Wheat,
  },
  {
    name: "Kec. Mandalle",
    shortName: "Mandalle",
    code: "73.10.11",
    category: "daratan",
    categoryLabel: "Daratan & Pesisir",
    summary: "Wilayah perbatasan utara dengan produktivitas padi & perikanan kuat.",
    commodities: ["Padi sawah", "Jagung", "Kacang-kacangan", "Ikan bandeng", "Udang", "Ikan tangkap pesisir"],
    pinClass: "left-[58%] top-[12%]",
    pinLabel: "73.10.11",
    icon: Wheat,
  },
  {
    name: "Kec. Balocci",
    shortName: "Balocci",
    code: "73.10.05",
    category: "pegunungan",
    categoryLabel: "Pegunungan Karst",
    summary: "Kawasan karst pegunungan & perkebunan lahan kering.",
    commodities: ["Padi ladang/terasering", "Jagung", "Kacang tanah", "Kemiri", "Gula aren", "Batu kapur & marmer"],
    pinClass: "left-[74%] top-[44%]",
    pinLabel: "73.10.05",
    icon: Mountain,
  },
  {
    name: "Kec. Tondong Tallasa",
    shortName: "Tondong Tallasa",
    code: "73.10.12",
    category: "pegunungan",
    categoryLabel: "Pegunungan Karst",
    summary: "Dataran tinggi paling sejuk di Pangkep & penghasil rempah/aren.",
    commodities: ["Padi", "Jagung", "Kemiri", "Kopi", "Kakao", "Cengkeh", "Gula aren", "Hasil hutan"],
    pinClass: "left-[86%] top-[56%]",
    pinLabel: "73.10.12",
    icon: Mountain,
  },
  {
    name: "Kec. Liukang Tupabbiring",
    shortName: "Liukang Tupabbiring",
    code: "73.10.03",
    category: "kepulauan",
    categoryLabel: "Kepulauan Spermonde",
    summary: "Gugusan pulau terdekat dari daratan & sentra olahan rajungan.",
    commodities: ["Ikan karang hidup (kerapu, sunu)", "Kepiting rajungan", "Cumi-cumi", "Teripang", "Rumput laut"],
    pinClass: "left-[16%] top-[38%]",
    pinLabel: "73.10.03",
    icon: Shell,
  },
  {
    name: "Kec. Liukang Tupabbiring Utara",
    shortName: "Liukang Tupabbiring Utara",
    code: "73.10.13",
    category: "kepulauan",
    categoryLabel: "Kepulauan Spermonde",
    summary: "Penghasil ikan tangkap segar & budidaya rumput laut.",
    commodities: ["Ikan pelagis & karang (cakalang, tongkol, kerapu)", "Teripang", "Rumput laut", "Kelapa"],
    pinClass: "left-[10%] top-[58%]",
    pinLabel: "73.10.13",
    icon: Fish,
  },
  {
    name: "Kec. Liukang Tangaya",
    shortName: "Liukang Tangaya",
    code: "73.10.01",
    category: "kepulauan",
    categoryLabel: "Kepulauan Spermonde",
    summary: "Kepulauan terjauh di barat daya dengan hasil laut melimpah.",
    commodities: ["Ikan tangkap laut dalam (tuna, tenggiri, kerapu)", "Teripang", "Rumput laut", "Kopra/kelapa"],
    pinClass: "left-[8%] top-[80%]",
    pinLabel: "73.10.01",
    icon: Fish,
  },
  {
    name: "Kec. Liukang Kalmas",
    shortName: "Liukang Kalmas",
    code: "73.10.02",
    category: "kepulauan",
    categoryLabel: "Kepulauan Spermonde",
    summary: "Gugusan Kalukuang Masalima dengan potensi ikan tangkap & kopra.",
    commodities: ["Ikan pelagis & karang", "Cumi-cumi", "Teripang", "Rumput laut", "Kelapa/kopra"],
    pinClass: "left-[24%] top-[66%]",
    pinLabel: "73.10.02",
    icon: TreePalm,
  },
];

const CATEGORY_STYLE: Record<
  RegionCategory,
  { badge: string; icon: LucideIcon; accent: string; ring: string; dot: string }
> = {
  daratan: {
    badge: "bg-[#EAF4EF] text-[#075B43] border-[#075B43]/15",
    icon: Wheat,
    accent: "text-[#059669]",
    ring: "hover:border-[#059669]/45",
    dot: "bg-[#059669]",
  },
  pegunungan: {
    badge: "bg-amber-50 text-amber-800 border-amber-600/20",
    icon: Mountain,
    accent: "text-amber-700",
    ring: "hover:border-amber-600/45",
    dot: "bg-amber-500",
  },
  kepulauan: {
    badge: "bg-sky-50 text-sky-800 border-sky-600/20",
    icon: Waves,
    accent: "text-sky-700",
    ring: "hover:border-sky-600/45",
    dot: "bg-sky-500",
  },
};

interface FunFact {
  title: string;
  text: string;
  icon: LucideIcon;
  tag: string;
  cardClass: string;
  iconClass: string;
  titleClass: string;
  textClass: string;
}

const FUN_FACTS: FunFact[] = [
  {
    title: "Karst Terbesar ke-2 di Dunia",
    text: "Kawasan karst Maros-Pangkep merupakan gugusan pegunungan kapur (tower karst) terbesar dan terindah kedua di dunia setelah karst di Tiongkok Selatan!",
    icon: Mountain,
    tag: "Alam",
    cardClass: "border-transparent bg-gradient-to-br from-[#075B43] via-[#047857] to-[#059669] text-white shadow-[0_24px_50px_-30px_rgba(7,91,67,0.8)]",
    iconClass: "bg-white/15 text-white ring-1 ring-white/20",
    titleClass: "text-white",
    textClass: "text-[#EAF4EF]/90",
  },
  {
    title: "Bumi Tiga Dimensi",
    text: "Pangkep punya wilayah lengkap: Pegunungan (2 kecamatan), Daratan/Pesisir (7 kecamatan), dan Kepulauan (4 kecamatan dengan 115+ pulau yang membentang hingga dekat perairan Bali & Kalimantan).",
    icon: Layers,
    tag: "Geografis",
    cardClass: "border-[#075B43]/10 bg-[#EAF4EF]",
    iconClass: "bg-white text-[#075B43] ring-1 ring-[#075B43]/10",
    titleClass: "text-[#075B43]",
    textClass: "text-[#047857]",
  },
  {
    title: "Jejak Manusia Purba Sumpang Bita",
    text: "Goa-goa karst di Pangkep seperti Leang Sumpang Bita menyimpan lukisan telapak tangan manusia purba berusia puluhan ribu tahun.",
    icon: Landmark,
    tag: "Sejarah",
    cardClass: "border-[#172B25]/8 bg-white",
    iconClass: "bg-orange-50 text-[#C2410C] ring-1 ring-orange-600/15",
    titleClass: "text-[#172B25]",
    textClass: "text-[#64748B]",
  },
  {
    title: "Bandeng Tanpa Bau Lumpur",
    text: "Ikan bandeng tambak Pangkep terkenal gurih dan bersih — tanpa bau tanah/lumpur. Dipadukan Jeruk Pamelo yang manis, menjadi ikon bumi Pangkep secara nasional.",
    icon: Fish,
    tag: "Hasil Bumi",
    cardClass: "border-[#172B25]/8 bg-white",
    iconClass: "bg-[#EAF4EF] text-[#047857] ring-1 ring-[#075B43]/10",
    titleClass: "text-[#172B25]",
    textClass: "text-[#64748B]",
  },
  {
    title: "Kuliner Legendaris Sop Saudara",
    text: "Pangkep adalah tanah kelahiran Sop Saudara yang mendunia, serta olahan bebek/ayam palekko dan dangkot yang kaya rempah.",
    icon: UtensilsCrossed,
    tag: "Kuliner",
    cardClass: "border-[#172B25]/8 bg-white",
    iconClass: "bg-amber-50 text-amber-700 ring-1 ring-amber-600/15",
    titleClass: "text-[#172B25]",
    textClass: "text-[#64748B]",
  },
];

interface AboutPangkepViewProps {
  places: Place[];
  onSelectPlace: (place: Place) => void;
  onNavigate: (page: AppPage, opts?: AboutPangkepFilter) => void;
}

export function AboutPangkepView({ places, onSelectPlace, onNavigate }: AboutPangkepViewProps) {
  const [tab, setTab] = useState<FilterTab>("all");
  const [selected, setSelected] = useState<DistrictDetail | null>(null);
  const [marineOpen, setMarineOpen] = useState(false);

  const totalUmkm = totalUmkmCount(places);

  const counts = useMemo(() => {
    const base: Record<FilterTab, number> = {
      all: DISTRICTS.length,
      daratan: 0,
      pegunungan: 0,
      kepulauan: 0,
    };
    for (const d of DISTRICTS) base[d.category] += 1;
    return base;
  }, []);

  const tabs: Array<{ id: FilterTab; label: string }> = [
    { id: "all", label: `Semua (${counts.all})` },
    { id: "daratan", label: `Daratan (${counts.daratan})` },
    { id: "pegunungan", label: `Pegunungan (${counts.pegunungan})` },
    { id: "kepulauan", label: `Kepulauan (${counts.kepulauan})` },
  ];

  const filtered = useMemo(
    () => DISTRICTS.filter((d) => tab === "all" || d.category === tab),
    [tab]
  );

  const zones = useMemo(
    () =>
      (
        [
          { id: "kepulauan" as const, label: "Kepulauan", desc: "115+ pulau Spermonde", icon: Waves },
          { id: "daratan" as const, label: "Daratan & Pesisir", desc: "Sawah, tambak & kota", icon: Wheat },
          { id: "pegunungan" as const, label: "Pegunungan Karst", desc: "Menara kapur & dataran tinggi", icon: Mountain },
        ] as const
      ).map((z) => ({ ...z, count: counts[z.id] })),
    [counts]
  );

  const openDistrict = (d: DistrictData) => {
    const { icon: _icon, ...detail } = d;
    setSelected(detail);
  };

  return (
    <div className="space-y-6 pb-12 sm:space-y-8">
      {/* 1. Hero eksklusif About Pangkep */}
      <section
        aria-label="About Pangkep"
        className="relative h-[300px] overflow-hidden rounded-[28px] shadow-[0_28px_60px_-36px_rgba(7,91,67,0.85)] sm:h-[320px]"
      >
        <img
          src="/src/assets/images/about_hero_pangkep.jpg"
          alt="Panorama udara Pangkep: sawah hijau, pegunungan karst, dan laut kepulauan saat golden hour"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#050B16]/85 via-[#050B16]/30 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#050B16]/55 via-transparent to-transparent" />
        <div className="relative flex h-full flex-col justify-end p-5 sm:p-8">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-[10px] font-bold tracking-wide text-white ring-1 ring-white/25 backdrop-blur-md sm:text-[11px]">
            <Building2 className="h-3.5 w-3.5" />
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                Wilayah.id • Kode 73.10
          </span>
          <h1 className="mt-3 max-w-xl text-[26px] leading-tight font-extrabold tracking-tight text-white drop-shadow-lg sm:text-3xl lg:text-[34px]">
            About Pangkep — Bumi Tiga Dimensi
          </h1>
          <div className="mt-4 flex flex-wrap gap-2">
            {[
              "13 Kecamatan",
              "103 Desa/Kelurahan",
              `${totalUmkm}+ UMKM Terdaftar`,
            ].map((pill) => (
              <span
                key={pill}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-md tabular-nums"
              >
                <Sparkles className="h-3 w-3 shrink-0" />
                {pill}
              </span>
            ))}
            <button
              type="button"
              onClick={() => setMarineOpen(true)}
              className="inline-flex min-h-[30px] items-center gap-1.5 rounded-full border border-sky-200/40 bg-sky-400/25 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-md transition-colors hover:bg-sky-400/40"
            >
              <Ship className="h-3 w-3 shrink-0" />
              Cek Cuaca Laut &amp; Jadwal Kapal
            </button>
          </div>
        </div>
      </section>

      {/* Blok A — Fun Facts carousel */}
      <section aria-label="Fun facts Pangkep" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <span className="text-xs font-bold tracking-wide text-[#059669]">Fun Facts Pangkep</span>
            <h2 className="mt-1 text-xl font-extrabold tracking-tight text-[#172B25] sm:text-2xl">
              Tahukah Kamu?
            </h2>
          </div>
          <p className="text-xs font-medium text-[#64748B]">Geser untuk melihat 5 fakta menarik Bumi Tiga Dimensi</p>
        </div>

        <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-1">
          {FUN_FACTS.map((fact, index) => {
            const Icon = fact.icon;
            return (
              <article
                key={fact.title}
                className={`flex w-[86%] shrink-0 snap-start flex-col justify-between rounded-[26px] border p-5 sm:w-[420px] sm:p-6 ${fact.cardClass}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${fact.iconClass}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wide ${
                      index === 0
                        ? "bg-white/15 text-white ring-1 ring-white/20"
                        : "bg-[#172B25]/5 text-[#64748B]"
                    }`}
                  >
                    {fact.tag} · 0{index + 1}
                  </span>
                </div>
                <div className="mt-4">
                  <h3 className={`text-base leading-snug font-extrabold sm:text-lg ${fact.titleClass}`}>{fact.title}</h3>
                  <p className={`mt-2 text-[13px] leading-relaxed ${fact.textClass}`}>{fact.text}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Blok B — Direktori 13 Kecamatan */}
      <section aria-label="Direktori 13 kecamatan Pangkep" className="space-y-4">
        <div>
          <span className="text-xs font-bold tracking-wide text-[#059669]">Direktori Interaktif</span>
          <h2 className="mt-1 text-xl font-extrabold tracking-tight text-[#172B25] sm:text-2xl">
            Eksplorasi Wilayah &amp; Hasil Bumi 13 Kecamatan
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#64748B]">
            Klik zona atau pin pada peta untuk membuka detail kecamatan: daftar desa/kelurahan dari wilayah.id, hasil
            bumi, dan UMKM terdaftar.
          </p>
        </div>

        {/* Peta visual 3 zona */}
        <div className="relative overflow-hidden rounded-[28px] border border-[#172B25]/8 bg-gradient-to-br from-sky-100 via-emerald-50 to-amber-50 p-4 sm:p-6">
          <div className="pointer-events-none absolute top-[8%] left-0 h-[84%] w-[30%] rounded-r-[40%] bg-sky-400/25 blur-md" aria-hidden="true" />
          <div className="pointer-events-none absolute top-[18%] left-[28%] h-[64%] w-[38%] rounded-[40%] bg-emerald-400/25 blur-md" aria-hidden="true" />
          <div className="pointer-events-none absolute top-[22%] right-0 h-[60%] w-[32%] rounded-l-[40%] bg-amber-300/30 blur-md" aria-hidden="true" />

          <div className="relative">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-[#172B25] uppercase">
                <MapPin className="h-4 w-4 text-[#059669]" />
                Peta 3 Zona Pangkep
              </p>
              <span className="rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-bold text-[#475569] ring-1 ring-[#172B25]/10 backdrop-blur">
                Kabupaten 73.10
              </span>
            </div>

            {/* Pin peta */}
            <div className="relative mt-4 h-44 sm:h-52" role="group" aria-label="Pin kecamatan pada peta 3 zona">
              {DISTRICTS.map((d) => {
                const style = CATEGORY_STYLE[d.category];
                const activeTab = tab === "all" || tab === d.category;
                return (
                  <button
                    key={d.code}
                    type="button"
                    onClick={() => openDistrict(d)}
                    aria-label={`Buka detail ${d.name}`}
                    title={`${d.name} (${d.code})`}
                    className={`absolute ${d.pinClass} flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-md ring-2 ring-white transition-all hover:scale-110 active:scale-95 ${activeTab ? "opacity-100" : "opacity-35"}`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${style.dot}`} />
                  </button>
                );
              })}
              <span className="absolute bottom-1 left-2 text-[10px] font-bold tracking-wide text-sky-800/70 uppercase">
                Laut Spermonde
              </span>
              <span className="absolute right-2 bottom-1 text-[10px] font-bold tracking-wide text-amber-800/70 uppercase">
                Karst Timur
              </span>
            </div>

            {/* Zona yang bisa diklik */}
            <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
              {zones.map((z) => {
                const Icon = z.icon;
                const active = tab === z.id;
                return (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setTab(active ? "all" : z.id)}
                    aria-pressed={active}
                    className={`flex flex-col items-center gap-1 rounded-2xl px-2 py-3 text-center backdrop-blur transition-all ${
                      active
                        ? "bg-[#075B43] text-white shadow-lg"
                        : "bg-white/80 text-[#172B25] ring-1 ring-[#172B25]/10 hover:bg-white"
                    }`}
                  >
                    <Icon className={`h-5 w-5 ${active ? "text-white" : CATEGORY_STYLE[z.id].accent}`} />
                    <span className="text-[11px] leading-tight font-extrabold sm:text-xs">{z.label}</span>
                    <span className={`text-[10px] leading-tight ${active ? "text-white/80" : "text-[#64748B]"}`}>
                      {z.count} kecamatan
                    </span>
                    <span className={`hidden text-[10px] sm:inline ${active ? "text-white/70" : "text-[#94A3B8]"}`}>{z.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Filter tab */}
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Filter wilayah kecamatan">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => setTab(t.id)}
                className={`min-h-[40px] shrink-0 rounded-full border px-4 text-xs font-bold whitespace-nowrap transition-colors ${
                  active
                    ? "border-[#059669] bg-[#059669] text-white shadow-[0_10px_22px_-14px_rgba(5,150,105,0.9)]"
                    : "border-[#172B25]/10 bg-white text-[#475569] hover:border-[#059669]/40 hover:bg-[#EAF4EF] hover:text-[#075B43]"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Kartu kecamatan ringkas */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 sm:gap-4">
          {filtered.map((d) => {
            const style = CATEGORY_STYLE[d.category];
            const Icon = d.icon;
            const umkmBadge = districtUmkmCount(places, d.shortName);
            return (
              <button
                key={d.code}
                type="button"
                onClick={() => openDistrict(d)}
                aria-label={`Buka detail ${d.name}, ${umkmBadge} UMKM terdaftar`}
                className={`group flex items-center gap-3 rounded-3xl border border-[#172B25]/8 bg-white p-4 text-left transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_22px_44px_-30px_rgba(7,91,67,0.55)] ${style.ring}`}
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EAF4EF]">
                  <Icon className={`h-5 w-5 ${style.accent}`} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] leading-snug font-extrabold text-[#172B25] sm:truncate">{d.name}</span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-[#64748B] sm:truncate">
                    {d.categoryLabel} · Kode {d.code}
                  </span>
                  <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#EAF4EF] px-2 py-0.5 text-[10px] font-bold text-[#075B43] tabular-nums">
                    <Store className="h-3 w-3" />
                    {umkmBadge} UMKM terdaftar
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#94A3B8] transition-transform group-hover:translate-x-0.5" />
              </button>
            );
          })}
        </div>

        {filtered.length === 0 && (
          <p className="py-6 text-center text-sm text-[#64748B]">Tidak ada kecamatan pada filter ini.</p>
        )}
      </section>

      {/* Blok C — CTA UMKM */}
      <section className="relative overflow-hidden rounded-[28px] border border-transparent bg-gradient-to-r from-[#075B43] via-[#047857] to-[#059669] p-6 text-white shadow-[0_28px_60px_-36px_rgba(7,91,67,0.85)] sm:p-8">
        <div className="pointer-events-none absolute -top-14 right-6 h-44 w-44 rounded-full bg-[#FDBA74]/20 blur-2xl" />
        <div className="relative flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/12 ring-1 ring-white/20 sm:flex">
              <UtensilsCrossed className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold tracking-wide text-[#EAF4EF]/80 uppercase">Peluang UMKM Lokal</p>
              <h2 className="mt-1 max-w-xl text-lg leading-snug font-extrabold sm:text-xl">
                Punya Produk Olahan Hasil Bumi Pangkep? Daftarkan Usahamu Gratis di ExplorePangkep!
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#EAF4EF]/85">
                Produk bandeng, jeruk pamelo, kopi pegunungan, kopra kepulauan, atau kerajinan khas daerahmu bisa
                langsung tampil di katalog dan terhubung ke pembeli.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("contribute")}
            className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-white px-5 text-sm font-extrabold text-[#075B43] shadow-lg transition-transform hover:-translate-y-0.5"
          >
            <Store className="h-4 w-4" />
            Daftarkan UMKM Gratis
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      <DistrictPanel
        district={selected}
        places={places}
        onClose={() => setSelected(null)}
        onNavigate={onNavigate}
        onSelectPlace={(place) => {
          setSelected(null);
          onSelectPlace(place);
        }}
      />

      <MarineInfoPanel open={marineOpen} onClose={() => setMarineOpen(false)} />
    </div>
  );
}
