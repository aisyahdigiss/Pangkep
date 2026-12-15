import { useMemo, useState } from "react";
import {
  ArrowRight,
  Citrus,
  Fish,
  Landmark,
  Layers,
  MapPin,
  Mountain,
  Search,
  Soup,
  Sparkles,
  Store,
  TreePalm,
  UtensilsCrossed,
  Waves,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import type { AppPage } from "../types";

export interface AboutPangkepFilter {
  kind?: string;
  category?: string;
  region?: string;
  q?: string;
  localGemsOnly?: boolean;
}

type RegionCategory = "daratan" | "pegunungan" | "kepulauan";
type FilterTab = "all" | RegionCategory;

interface District {
  name: string;
  category: RegionCategory;
  commodities: string[];
  summary: string;
}

interface FunFact {
  title: string;
  text: string;
  icon: LucideIcon;
  tag: string;
  cardClass: string;
  iconClass: string;
  titleClass: string;
  textClass: string;
  spanClass: string;
}

const DISTRICTS: District[] = [
  {
    name: "Kec. Pangkajene",
    category: "daratan",
    commodities: ["Padi sawah", "Ikan bandeng", "Udang vaname", "Olahan bandeng tanpa tulang"],
    summary: "Pusat perdagangan & pengolahan hasil tambak.",
  },
  {
    name: "Kec. Minasatene",
    category: "daratan",
    commodities: ["Padi sawah", "Palawija (jagung, kacang tanah)", "Batu marmer", "Batu kapur karst"],
    summary: "Lumbung padi daratan & potensi tambang marmer.",
  },
  {
    name: "Kec. Bungoro",
    category: "daratan",
    commodities: ["Padi sawah", "Jeruk Pamelo", "Batu kapur & tanah liat (industri semen)", "Bandeng", "Udang"],
    summary: "Sentra industri mineral & perikanan pesisir.",
  },
  {
    name: "Kec. Labakkang",
    category: "daratan",
    commodities: ["Padi sawah", "Jeruk Pamelo", "Ikan bandeng", "Udang", "Rumput laut", "Garam rakyat"],
    summary: "Sentra utama Jeruk Pamelo & garam pesisir.",
  },
  {
    name: "Kec. Ma'rang",
    category: "daratan",
    commodities: ["Jeruk Pamelo (ikon utama)", "Padi sawah", "Ikan bandeng", "Udang", "Kepiting bakau", "Rumput laut"],
    summary: "Sentra perkebunan Jeruk Pamelo paling terkenal.",
  },
  {
    name: "Kec. Segeri",
    category: "daratan",
    commodities: ["Padi sawah", "Palawija", "Ikan bandeng", "Udang", "Kepiting", "Garam rakyat"],
    summary: "Lumbung padi wilayah utara & lahan penggaraman luas.",
  },
  {
    name: "Kec. Mandalle",
    category: "daratan",
    commodities: ["Padi sawah", "Jagung", "Kacang-kacangan", "Ikan bandeng", "Udang", "Ikan tangkap pesisir"],
    summary: "Wilayah perbatasan utara dengan produktivitas padi & perikanan kuat.",
  },
  {
    name: "Kec. Balocci",
    category: "pegunungan",
    commodities: ["Padi ladang/terasering", "Jagung", "Kacang tanah", "Kemiri", "Gula aren", "Batu kapur & marmer"],
    summary: "Kawasan karst pegunungan & perkebunan lahan kering.",
  },
  {
    name: "Kec. Tondong Tallasa",
    category: "pegunungan",
    commodities: ["Padi", "Jagung", "Kemiri", "Kopi", "Kakao", "Cengkeh", "Gula aren", "Hasil hutan"],
    summary: "Dataran tinggi paling sejuk di Pangkep & penghasil rempah/aren.",
  },
  {
    name: "Kec. Liukang Tupabbiring",
    category: "kepulauan",
    commodities: ["Ikan karang hidup (kerapu, sunu)", "Kepiting rajungan", "Cumi-cumi", "Teripang", "Rumput laut"],
    summary: "Gugusan pulau terdekat dari daratan & sentra olahan rajungan.",
  },
  {
    name: "Kec. Liukang Tupabbiring Utara",
    category: "kepulauan",
    commodities: ["Ikan pelagis & karang (cakalang, tongkol, kerapu)", "Teripang", "Rumput laut", "Kelapa"],
    summary: "Penghasil ikan tangkap segar & budidaya rumput laut.",
  },
  {
    name: "Kec. Liukang Tangaya",
    category: "kepulauan",
    commodities: ["Ikan tangkap laut dalam (tuna, tenggiri, kerapu)", "Teripang", "Rumput laut", "Kopra/kelapa"],
    summary: "Kepulauan terjauh di barat daya dengan hasil laut melimpah.",
  },
  {
    name: "Kec. Liukang Kalmas",
    category: "kepulauan",
    commodities: ["Ikan pelagis & karang", "Cumi-cumi", "Teripang", "Rumput laut", "Kelapa/kopra"],
    summary: "Gugusan Kalukuang Masalima dengan potensi ikan tangkap & kopra.",
  },
];

const CATEGORY_LABEL: Record<RegionCategory, string> = {
  daratan: "Daratan & Pesisir",
  pegunungan: "Pegunungan & Dataran Tinggi",
  kepulauan: "Kepulauan",
};

const CATEGORY_STYLE: Record<
  RegionCategory,
  { badge: string; icon: LucideIcon; accent: string; ring: string }
> = {
  daratan: {
    badge: "bg-[#EAF4EF] text-[#075B43] border-[#075B43]/15",
    icon: Wheat,
    accent: "text-[#059669]",
    ring: "hover:border-[#059669]/45",
  },
  pegunungan: {
    badge: "bg-amber-50 text-amber-800 border-amber-600/20",
    icon: Mountain,
    accent: "text-amber-700",
    ring: "hover:border-amber-600/45",
  },
  kepulauan: {
    badge: "bg-sky-50 text-sky-800 border-sky-600/20",
    icon: Waves,
    accent: "text-sky-700",
    ring: "hover:border-sky-600/45",
  },
};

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
    spanClass: "sm:col-span-2 lg:col-span-3 lg:row-span-2",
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
    spanClass: "sm:col-span-2 lg:col-span-3",
  },
  {
    title: "Jejak Manusia Purba",
    text: "Goa-goa karst di Pangkep seperti Leang Sumpang Bita menyimpan lukisan telapak tangan manusia purba berusia puluhan ribu tahun.",
    icon: Landmark,
    tag: "Sejarah",
    cardClass: "border-[#172B25]/8 bg-white",
    iconClass: "bg-orange-50 text-[#C2410C] ring-1 ring-orange-600/15",
    titleClass: "text-[#172B25]",
    textClass: "text-[#64748B]",
    spanClass: "lg:col-span-2",
  },
  {
    title: "Ikon Jeruk Pamelo & Bandeng Tanpa Bau Lumpur",
    text: "Pangkep terkenal secara nasional sebagai sentra Jeruk Pamelo (jeruk besar manis) dan ikan bandeng tambak yang rasanya gurih tanpa bau tanah/lumpur.",
    icon: Citrus,
    tag: "Hasil Bumi",
    cardClass: "border-[#172B25]/8 bg-white",
    iconClass: "bg-[#EAF4EF] text-[#047857] ring-1 ring-[#075B43]/10",
    titleClass: "text-[#172B25]",
    textClass: "text-[#64748B]",
    spanClass: "lg:col-span-2",
  },
  {
    title: "Kuliner Legendaris Dangkot & Sop Saudara",
    text: "Pangkep adalah tanah kelahiran Sop Saudara yang mendunia serta olahan bebek/ayam palekko dan dangkot yang kaya rempah.",
    icon: Soup,
    tag: "Kuliner",
    cardClass: "border-[#172B25]/8 bg-white",
    iconClass: "bg-amber-50 text-amber-700 ring-1 ring-amber-600/15",
    titleClass: "text-[#172B25]",
    textClass: "text-[#64748B]",
    spanClass: "sm:col-span-2 lg:col-span-2",
  },
];

export function AboutPangkepView({
  onNavigate,
}: {
  onNavigate: (page: AppPage, opts?: AboutPangkepFilter) => void;
}) {
  const [tab, setTab] = useState<FilterTab>("all");
  const [query, setQuery] = useState("");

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
    { id: "daratan", label: `Daratan & Pesisir (${counts.daratan})` },
    { id: "pegunungan", label: `Pegunungan (${counts.pegunungan})` },
    { id: "kepulauan", label: `Kepulauan (${counts.kepulauan})` },
  ];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DISTRICTS.filter((d) => {
      if (tab !== "all" && d.category !== tab) return false;
      if (!q) return true;
      const hay = `${d.name} ${d.summary} ${d.commodities.join(" ")} ${CATEGORY_LABEL[d.category]}`.toLowerCase();
      return hay.includes(q);
    });
  }, [tab, query]);

  return (
    <div className="space-y-8 pb-12">
      {/* 1. Header & Profil Singkat */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="relative overflow-hidden rounded-[28px] border border-transparent bg-gradient-to-br from-[#075B43] via-[#047857] to-[#059669] p-6 text-white shadow-[0_28px_60px_-36px_rgba(7,91,67,0.85)] sm:p-8 lg:col-span-8">
          <div className="pointer-events-none absolute -top-16 -right-10 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-[#FDBA74]/20 blur-2xl" />
          <span className="relative inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-bold tracking-wide text-[#EAF4EF] ring-1 ring-white/20">
            <Sparkles className="h-3.5 w-3.5" />
            Profil Kabupaten
          </span>
          <h1 className="relative mt-4 text-2xl leading-tight font-extrabold tracking-tight sm:text-3xl lg:text-[34px]">
            About Pangkep — Bumi Tiga Dimensi Sulawesi Selatan
          </h1>
          <p className="relative mt-3 max-w-2xl text-sm leading-relaxed text-[#EAF4EF]/90 sm:text-[15px]">
            Kabupaten Pangkajene dan Kepulauan (Pangkep) adalah permata Sulawesi Selatan yang memiliki lanskap geografis unik tiga dimensi: pegunungan karst prasejarah di timur, hamparan sawah dan tambak subur di tengah, serta gugusan lebih dari 100 pulau tropis eksotis di barat.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 lg:col-span-4">
          {[
            { icon: MapPin, value: "13", label: "Kecamatan", note: "7 daratan, 2 pegunungan, 4 kepulauan" },
            { icon: TreePalm, value: "115+", label: "Pulau Tropis", note: "Membentang di selat hingga perairan Bali" },
            { icon: Mountain, value: "#2", label: "Karst Dunia", note: "Setelah Tiongkok Selatan" },
            { icon: Fish, value: "2", label: "Ikon Bumi", note: "Jeruk Pamelo & bandeng tanpa lumpur" },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="flex flex-col justify-between rounded-3xl border border-[#172B25]/8 bg-white p-4 transition-shadow hover:shadow-[0_18px_36px_-26px_rgba(7,91,67,0.6)]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#EAF4EF] text-[#075B43]">
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <div className="mt-3">
                  <p className="text-2xl leading-none font-extrabold text-[#075B43]">{stat.value}</p>
                  <p className="mt-1 text-xs font-bold text-[#172B25]">{stat.label}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#64748B]">{stat.note}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Fun Facts Bento */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <span className="text-xs font-bold tracking-wide text-[#059669]">Fun Facts Pangkep</span>
            <h2 className="mt-1 text-xl font-extrabold tracking-tight text-[#172B25] sm:text-2xl">
              Tahukah Kamu?
            </h2>
          </div>
          <p className="text-xs font-medium text-[#64748B]">5 fakta menarik tentang Bumi Tiga Dimensi</p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {FUN_FACTS.map((fact, index) => {
            const Icon = fact.icon;
            return (
              <article
                key={fact.title}
                className={`group relative flex flex-col justify-between rounded-[26px] border p-5 transition-transform duration-300 hover:-translate-y-0.5 sm:p-6 ${fact.cardClass} ${fact.spanClass}`}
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
                  <h3 className={`text-base leading-snug font-extrabold sm:text-lg ${fact.titleClass}`}>
                    {fact.title}
                  </h3>
                  <p className={`mt-2 text-[13px] leading-relaxed ${fact.textClass}`}>{fact.text}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. Direktori Interaktif 13 Kecamatan */}
      <section className="space-y-4">
        <div>
          <span className="text-xs font-bold tracking-wide text-[#059669]">Direktori Interaktif</span>
          <h2 className="mt-1 text-xl font-extrabold tracking-tight text-[#172B25] sm:text-2xl">
            Hasil Bumi &amp; Potensi 13 Kecamatan Pangkep
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Cari kecamatan atau komoditas unggulan, misalnya &ldquo;Padi&rdquo;, &ldquo;Jeruk Pamelo&rdquo;, atau &ldquo;Bandeng&rdquo;.
          </p>
        </div>

        <div className="space-y-3 rounded-3xl border border-[#172B25]/8 bg-white p-4 sm:p-5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari kecamatan atau komoditas..."
              aria-label="Cari kecamatan atau komoditas hasil bumi Pangkep"
              className="h-11 w-full rounded-2xl border border-[#172B25]/10 bg-[#FAFAFC] pr-10 pl-11 text-sm text-[#172B25] outline-none transition-colors placeholder:text-[#94A3B8] focus:border-[#059669]/50 focus:bg-white focus:ring-4 focus:ring-[#059669]/12"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Hapus pencarian"
                className="absolute top-1/2 right-3 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-xs font-bold text-[#64748B] hover:bg-[#EAF4EF] hover:text-[#075B43]"
              >
                ✕
              </button>
            )}
          </div>

          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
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
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#172B25]/15 bg-white p-10 text-center">
            <Search className="mx-auto h-8 w-8 text-[#059669]" />
            <p className="mt-3 text-sm font-bold text-[#172B25]">
              Tidak ada kecamatan atau komoditas yang cocok
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              Coba kata kunci lain, misalnya &ldquo;Padi&rdquo;, &ldquo;Jeruk Pamelo&rdquo;, atau &ldquo;Bandeng&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setTab("all");
              }}
              className="mt-4 min-h-[40px] rounded-xl bg-[#075B43] px-4 text-xs font-bold text-white"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((d) => {
              const style = CATEGORY_STYLE[d.category];
              const Icon = style.icon;
              return (
                <article
                  key={d.name}
                  className={`flex flex-col rounded-[24px] border border-[#172B25]/8 bg-white p-5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_22px_44px_-30px_rgba(7,91,67,0.55)] ${style.ring}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EAF4EF] text-[#075B43]">
                        <Icon className={`h-4.5 w-4.5 ${style.accent}`} />
                      </span>
                      <h3 className="text-[15px] leading-tight font-extrabold text-[#172B25]">
                        {d.name}
                      </h3>
                    </div>
                  </div>

                  <span
                    className={`mt-3 inline-flex w-fit items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold ${style.badge}`}
                  >
                    {CATEGORY_LABEL[d.category]}
                  </span>

                  <p className="mt-2.5 text-xs leading-relaxed text-[#64748B]">{d.summary}</p>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {d.commodities.map((c) => (
                      <span
                        key={c}
                        className="rounded-lg bg-[#FAFAFC] px-2 py-1 text-[11px] leading-snug font-medium text-[#334155] ring-1 ring-[#172B25]/6"
                      >
                        {c}
                      </span>
                    ))}
                  </div>

                  <div className="mt-4 flex-1" />
                  <button
                    type="button"
                    onClick={() => onNavigate("explore", { kind: "umkm", q: d.name })}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#075B43]/15 bg-[#EAF4EF] px-3.5 text-xs font-bold text-[#075B43] transition-colors hover:bg-[#075B43] hover:text-white"
                  >
                    <Store className="h-3.5 w-3.5" />
                    Lihat UMKM Terkait
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Banner CTA UMKM */}
      <section className="relative overflow-hidden rounded-[28px] border border-transparent bg-gradient-to-r from-[#075B43] via-[#047857] to-[#059669] p-6 text-white shadow-[0_28px_60px_-36px_rgba(7,91,67,0.85)] sm:p-8">
        <div className="pointer-events-none absolute -top-14 right-6 h-44 w-44 rounded-full bg-[#FDBA74]/20 blur-2xl" />
        <div className="relative flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/12 ring-1 ring-white/20 sm:flex">
              <UtensilsCrossed className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold tracking-wide text-[#EAF4EF]/80 uppercase">
                Peluang UMKM Lokal
              </p>
              <h2 className="mt-1 max-w-xl text-lg leading-snug font-extrabold sm:text-xl">
                Punya Produk Olahan Hasil Bumi Pangkep? Daftarkan Usahamu Gratis di ExplorePangkep!
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#EAF4EF]/85">
                Produk olahan bandeng, jeruk pamelo, kopra, kemiri, atau kerajinan khas daerahmu bisa tampil di katalog dan langsung terhubung ke pembeli.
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
    </div>
  );
}
