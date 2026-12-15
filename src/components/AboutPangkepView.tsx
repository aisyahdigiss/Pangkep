import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Building2,
  CircleCheck,
  Citrus,
  Fish,
  Landmark,
  Layers,
  LoaderCircle,
  MapPin,
  Mountain,
  Navigation,
  RefreshCw,
  Search,
  Soup,
  Sparkles,
  Store,
  Thermometer,
  TreePalm,
  Users,
  UtensilsCrossed,
  Waves,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import {
  api,
  PANGKEP_REGION_CODE,
  type WilayahDistrictRaw,
  type WilayahVillageRaw,
} from "../api";
import type { AppPage, DistrictOverrides, Place, UmkmProfile } from "../types";
import { districtUmkmCount, districtUmkmListings, totalUmkmCount } from "../lib/umkmCounts";
import { fetchDistrictTemps, haversineKm, DISTRICT_COORDS, type DistrictTempMap } from "../lib/districtWeather";
import { fallbackVillages } from "../lib/wilayah";
import { imageFallbackHandler } from "../lib/imageCompress";
import { DistrictPanel, type DistrictDetail } from "./DistrictPanel";
import aboutHeroSrc from "../assets/images/about_hero_pangkep.jpg";
import karstHeroSrc from "../assets/images/rammang_rammang_hero_1797221897340.jpg";
import danauHijauSrc from "../assets/images/danau_hijau_1.jpg";
import tamanBatuSrc from "../assets/images/taman_batu_1.jpg";
import balleanginSrc from "../assets/images/balleangin_cambangcui_1.jpg";
import bulusaraungSrc from "../assets/images/bulusaraung_1.jpg";
import leangLonrongSrc from "../assets/images/leang_lonrong_1.jpg";
import sungaiGalaggaraSrc from "../assets/images/sungai_galaggara_1.jpg";
import mangroveSrc from "../assets/images/mangrove_biringkassi_1.jpg";
import taboTaboSrc from "../assets/images/bendungan_tabotabo_1.jpg";
import telagaBiruSrc from "../assets/images/telaga_biru_1.jpg";
import dengengSrc from "../assets/images/dengeng_highland_1.jpg";
import cambangSrc from "../assets/images/pulau_cambang_1.jpg";
import panambunganSrc from "../assets/images/panambungan_1.jpg";
import kapoposangSrc from "../assets/images/kapoposang_1.jpg";
import marineFallbackSrc from "../assets/images/pangkep_marine_island_1797221897512.jpg";
import bandengSrc from "../assets/images/pangkep_umkm_dange_craft_1797221896093.jpg";
import sunsetTambakSrc from "../assets/images/pangkep_sunset_tambak_1797221990003.jpg";

export interface AboutPangkepFilter {
  kind?: string;
  category?: string;
  region?: string;
  q?: string;
  localGemsOnly?: boolean;
}

type RegionCategory = "daratan" | "pegunungan" | "kepulauan";
type FilterTab = "all" | RegionCategory;
type VillageType = "all" | "Kelurahan" | "Desa";

type NearMeState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "done"; code: string; name: string; distanceKm: number };

interface DistrictProfile {
  code: string;
  fallbackName: string;
  aliases?: string[];
  category: RegionCategory;
  commodities: string[];
  summary: string;
  /** Koordinat ibu kota kecamatan untuk suhu live & UMKM terdekat. */
  lat: number;
  lng: number;
  /** Foto khas kecamatan (object-cover, fallback ke foto laut bila gagal). */
  photo: string;
  photoAlt: string;
}

interface District extends Omit<DistrictProfile, "fallbackName"> {
  name: string;
}

interface Village {
  code: string;
  name: string;
  jenis: "Kelurahan" | "Desa";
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

// Profil lokal per kode resmi Kemendagri (kode kabupaten 73.10 = Pangkep).
// Nama kecamatan resmi diambil dari wilayah.id saat data tersedia.
// Foto, koordinat & ringkasan per kecamatan untuk kartu interaktif + suhu live.
const DISTRICT_PROFILES: DistrictProfile[] = [
  {
    code: "73.10.04",
    fallbackName: "Pangkajene",
    category: "daratan",
    commodities: ["Padi sawah", "Ikan bandeng", "Udang vaname", "Olahan bandeng tanpa tulang"],
    summary: "Pusat perdagangan & pengolahan hasil tambak.",
    lat: -4.839,
    lng: 119.5534,
    photo: bandengSrc,
    photoAlt: "Tambak bandeng Pangkajene saat matahari terbenam",
  },
  {
    code: "73.10.10",
    fallbackName: "Minasate'ne",
    aliases: ["Minasatene"],
    category: "daratan",
    commodities: ["Padi sawah", "Palawija (jagung, kacang tanah)", "Batu marmer", "Batu kapur karst"],
    summary: "Lumbung padi daratan & potensi tambang marmer.",
    lat: -4.8314,
    lng: 119.5745,
    photo: leangLonrongSrc,
    photoAlt: "Menara karst Leang Lonrong Minasatene",
  },
  {
    code: "73.10.06",
    fallbackName: "Bungoro",
    category: "daratan",
    commodities: ["Padi sawah", "Jeruk Pamelo", "Batu kapur & tanah liat (industri semen)", "Bandeng", "Udang"],
    summary: "Sentra industri mineral & perikanan pesisir.",
    lat: -4.8106,
    lng: 119.5427,
    photo: mangroveSrc,
    photoAlt: "Hutan mangrove Dewi Biringkassi Bungoro",
  },
  {
    code: "73.10.07",
    fallbackName: "Labakkang",
    category: "daratan",
    commodities: ["Padi sawah", "Jeruk Pamelo", "Ikan bandeng", "Udang", "Rumput laut", "Garam rakyat"],
    summary: "Sentra utama Jeruk Pamelo & garam pesisir.",
    lat: -4.776,
    lng: 119.5434,
    photo: sunsetTambakSrc,
    photoAlt: "Dermaga Maccini Baji dan tambak Labakkang saat senja",
  },
  {
    code: "73.10.08",
    fallbackName: "Marang",
    aliases: ["Ma'rang"],
    category: "daratan",
    commodities: ["Jeruk Pamelo (ikon utama)", "Padi sawah", "Ikan bandeng", "Udang", "Kepiting bakau", "Rumput laut"],
    summary: "Sentra perkebunan Jeruk Pamelo paling terkenal.",
    lat: -4.6995,
    lng: 119.5521,
    photo: taboTaboSrc,
    photoAlt: "Perbukitan hijau Ma'rang dekat bendungan",
  },
  {
    code: "73.10.09",
    fallbackName: "Segeri",
    category: "daratan",
    commodities: ["Padi sawah", "Palawija", "Ikan bandeng", "Udang", "Kepiting", "Garam rakyat"],
    summary: "Lumbung padi wilayah utara & lahan penggaraman luas.",
    lat: -4.6425,
    lng: 119.5833,
    photo: telagaBiruSrc,
    photoAlt: "Telaga Biru Palleo Segeri di antara perbukitan",
  },
  {
    code: "73.10.11",
    fallbackName: "Mandalle",
    category: "daratan",
    commodities: ["Padi sawah", "Jagung", "Kacang-kacangan", "Ikan bandeng", "Udang", "Ikan tangkap pesisir"],
    summary: "Wilayah perbatasan utara dengan produktivitas padi & perikanan kuat.",
    lat: -4.5879,
    lng: 119.5985,
    photo: marineFallbackSrc,
    photoAlt: "Pesisir Mandalle dengan perahu nelayan",
  },
  {
    code: "73.10.05",
    fallbackName: "Balocci",
    category: "pegunungan",
    commodities: ["Padi ladang/terasering", "Jagung", "Kacang tanah", "Kemiri", "Gula aren", "Batu kapur & marmer"],
    summary: "Kawasan karst pegunungan & perkebunan lahan kering.",
    lat: -4.9169,
    lng: 119.6932,
    photo: danauHijauSrc,
    photoAlt: "Danau Hijau Balocci di kaki pegunungan karst",
  },
  {
    code: "73.10.12",
    fallbackName: "Tondong Tallasa",
    category: "pegunungan",
    commodities: ["Padi", "Jagung", "Kemiri", "Kopi", "Kakao", "Cengkeh", "Gula aren", "Hasil hutan"],
    summary: "Dataran tinggi paling sejuk di Pangkep & penghasil rempah/aren.",
    lat: -4.8432,
    lng: 119.7274,
    photo: balleanginSrc,
    photoAlt: "Air terjun dan hutan pegunungan Tondong Tallasa",
  },
  {
    code: "73.10.03",
    fallbackName: "Liukang Tupabbiring",
    category: "kepulauan",
    commodities: ["Ikan karang hidup (kerapu, sunu)", "Kepiting rajungan", "Cumi-cumi", "Teripang", "Rumput laut"],
    summary: "Gugusan pulau terdekat dari daratan & sentra olahan rajungan.",
    lat: -4.9447,
    lng: 119.3986,
    photo: cambangSrc,
    photoAlt: "Pantai pasir putih Pulau Cambang-Cambang",
  },
  {
    code: "73.10.13",
    fallbackName: "Liukang Tupabbiring Utara",
    category: "kepulauan",
    commodities: ["Ikan pelagis & karang (cakalang, tongkol, kerapu)", "Teripang", "Rumput laut", "Kelapa"],
    summary: "Penghasil ikan tangkap segar & budidaya rumput laut.",
    lat: -4.7511,
    lng: 119.4319,
    photo: kapoposangSrc,
    photoAlt: "Pulau Kapoposang dengan pasir putih dan laut biru toska",
  },
  {
    code: "73.10.01",
    fallbackName: "Liukang Tangaya",
    category: "kepulauan",
    commodities: ["Ikan tangkap laut dalam (tuna, tenggiri, kerapu)", "Teripang", "Rumput laut", "Kopra/kelapa"],
    summary: "Kepulauan terjauh di barat daya dengan hasil laut melimpah.",
    lat: -7.0906,
    lng: 118.1629,
    photo: marineFallbackSrc,
    photoAlt: "Perairan kepulauan Liukang Tangaya jauh di barat daya",
  },
  {
    code: "73.10.02",
    fallbackName: "Liukang Kalmas",
    category: "kepulauan",
    commodities: ["Ikan tangkap & hasil laut Kalukuang-Masalima", "Kopra/kelapa", "Rumput laut"],
    summary: "Gugusan Kalukuang Masalima dengan potensi ikan tangkap & kopra.",
    lat: -5.193,
    lng: 117.6551,
    photo: panambunganSrc,
    photoAlt: "Pantai pulau tropis Kalmas dengan perahu kayu",
  },
];

const FALLBACK_DISTRICTS: District[] = DISTRICT_PROFILES.map(
  ({ fallbackName, ...profile }) => ({ ...profile, name: fallbackName })
);

const DEFAULT_SELECTED_CODE = "73.10.04";

const CATEGORY_LABEL: Record<RegionCategory, string> = {
  daratan: "Daratan & Pesisir",
  pegunungan: "Pegunungan & Dataran Tinggi",
  kepulauan: "Kepulauan",
};

const CATEGORY_SHORT_LABEL: Record<RegionCategory, string> = {
  daratan: "Daratan & Pesisir",
  pegunungan: "Pegunungan",
  kepulauan: "Kepulauan",
};

const REGION_ZONES: Array<{
  category: RegionCategory;
  zone: string;
  caption: string;
}> = [
  { category: "pegunungan", zone: "Wilayah Timur", caption: "Karst & dataran tinggi" },
  { category: "daratan", zone: "Wilayah Tengah", caption: "Sawah, tambak & industri" },
  { category: "kepulauan", zone: "Wilayah Barat", caption: "Pulau & hasil laut" },
];

const CATEGORY_STYLE: Record<
  RegionCategory,
  { badge: string; icon: LucideIcon; accent: string; ring: string; zoneBg: string }
> = {
  daratan: {
    badge: "bg-[#EAF4EF] text-[#075B43] border-[#075B43]/15",
    icon: Wheat,
    accent: "text-[#059669]",
    ring: "hover:border-[#059669]/45",
    zoneBg: "bg-[#EAF4EF] text-[#075B43]",
  },
  pegunungan: {
    badge: "bg-amber-50 text-amber-800 border-amber-600/20",
    icon: Mountain,
    accent: "text-amber-700",
    ring: "hover:border-amber-600/45",
    zoneBg: "bg-amber-50 text-amber-800",
  },
  kepulauan: {
    badge: "bg-sky-50 text-sky-800 border-sky-600/20",
    icon: Waves,
    accent: "text-sky-700",
    ring: "hover:border-sky-600/45",
    zoneBg: "bg-sky-50 text-sky-800",
  },
};

const FUN_FACTS: FunFact[] = [
  {
    title: "Karst Terbesar ke-2 di Dunia (UNESCO Global Geopark)",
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
    spanClass: "sm:col-span-2 lg:col-span-3",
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
    spanClass: "sm:col-span-2 lg:col-span-3",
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
    spanClass: "sm:col-span-2 lg:col-span-3",
  },
];

function applyDistrictOverrides(list: District[], overrides?: DistrictOverrides): District[] {
  if (!overrides || Object.keys(overrides).length === 0) return list;
  return list.map((d) => {
    const o = overrides[d.code];
    if (!o) return d;
    return {
      ...d,
      commodities: o.commodities && o.commodities.length > 0 ? o.commodities : d.commodities,
      summary: o.summary?.trim() ? o.summary : d.summary,
      photo: o.photo?.trim() ? o.photo : d.photo,
      photoAlt: o.photoAlt?.trim() ? o.photoAlt : d.photoAlt,
    };
  });
}

function mergeDistricts(apiDistricts: WilayahDistrictRaw[]): District[] {
  const officialNameByCode = new Map(apiDistricts.map((d) => [d.code, d.name]));
  const merged: District[] = DISTRICT_PROFILES.map(({ fallbackName, ...profile }) => ({
    ...profile,
    name: officialNameByCode.get(profile.code) ?? fallbackName,
  }));
  for (const d of apiDistricts) {
    if (!DISTRICT_PROFILES.some((p) => p.code === d.code)) {
      merged.push({
        code: d.code,
        name: d.name,
        category: "daratan",
        commodities: ["Data komoditas belum tersedia"],
        summary: "Kecamatan dari data resmi wilayah.id.",
        lat: DISTRICT_COORDS.find((c) => c.code === d.code)?.lat ?? -4.83,
        lng: DISTRICT_COORDS.find((c) => c.code === d.code)?.lng ?? 119.35,
        photo: marineFallbackSrc,
        photoAlt: "Panorama kepulauan Pangkep",
      });
    }
  }
  return merged;
}

function toVillage(raw: WilayahVillageRaw): Village {
  const segment = raw.code.split(".")[3];
  return {
    code: raw.code,
    name: raw.name,
    jenis: segment?.startsWith("1") ? "Kelurahan" : "Desa",
  };
}

function formatMetaDate(value?: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function getWilayahErrorMessage(err: unknown, fallback: string): string {
  if (
    err instanceof Error &&
    err.message &&
    !/failed to fetch|fetch failed|networkerror|load failed/i.test(err.message)
  ) {
    return err.message;
  }
  return fallback;
}

export function AboutPangkepView({
  onNavigate,
  places = [],
  umkmStores = [],
  onSelectPlace,
  aboutHeroImage,
  homeTitle,
  homeSubtitle,
  districtOverrides,
  defaultWhatsapp,
}: {
  onNavigate: (page: AppPage, opts?: AboutPangkepFilter) => void;
  places?: Place[];
  umkmStores?: UmkmProfile[];
  /** Buka detail wisata/UMKM dari panel kecamatan; App meneruskan handler-nya. */
  onSelectPlace?: (place: Place) => void;
  aboutHeroImage?: string;
  homeTitle?: string;
  homeSubtitle?: string;
  districtOverrides?: DistrictOverrides;
  defaultWhatsapp?: string;
}) {
  const heroSrc = aboutHeroImage?.trim() ? aboutHeroImage : aboutHeroSrc;
  const [tab, setTab] = useState<FilterTab>("all");
  const [query, setQuery] = useState("");

  const [districts, setDistricts] = useState<District[]>(FALLBACK_DISTRICTS);
  const [districtSource, setDistrictSource] = useState<"loading" | "live" | "fallback">("loading");
  const [districtUpdatedAt, setDistrictUpdatedAt] = useState<string | null>(null);

  const [selectedCode, setSelectedCode] = useState<string>(DEFAULT_SELECTED_CODE);
  const [villagesByCode, setVillagesByCode] = useState<Record<string, Village[]>>({});
  const [villageMetaByCode, setVillageMetaByCode] = useState<Record<string, string>>({});
  const [villageErrors, setVillageErrors] = useState<Record<string, string | undefined>>({});
  const [loadingVillages, setLoadingVillages] = useState<Record<string, boolean>>({});
  const [villageQuery, setVillageQuery] = useState("");
  const [villageType, setVillageType] = useState<VillageType>("all");

  const villageCacheRef = useRef<Map<string, Village[]>>(new Map());
  const inFlightVillagesRef = useRef<Set<string>>(new Set());
  const detailRef = useRef<HTMLElement | null>(null);
  const [districtTemps, setDistrictTemps] = useState<DistrictTempMap>({});
  const [panelDistrict, setPanelDistrict] = useState<DistrictDetail | null>(null);
  const [nearMeState, setNearMeState] = useState<NearMeState>({ kind: "idle" });

  // Suhu live per kecamatan (Open-Meteo batch, cache localStorage).
  useEffect(() => {
    let cancelled = false;
    void fetchDistrictTemps().then((temps) => {
      if (!cancelled && Object.keys(temps).length > 0) setDistrictTemps(temps);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadDistricts = useCallback(async () => {
    setDistrictSource("loading");
    try {
      const res = await api.getWilayahDistricts();
      if (!Array.isArray(res.data) || res.data.length === 0) {
        throw new Error("Data kecamatan resmi kosong.");
      }
      setDistricts(applyDistrictOverrides(mergeDistricts(res.data), districtOverrides));
      setDistrictUpdatedAt(res.meta?.updated_at ?? null);
      setDistrictSource("live");
    } catch {
      setDistricts(applyDistrictOverrides(FALLBACK_DISTRICTS, districtOverrides));
      setDistrictSource("fallback");
    }
  }, [districtOverrides]);

  // Perubahan override dari Admin langsung menimpa tampilan tanpa reload panjang.
  useEffect(() => {
    setDistricts((prev) =>
      applyDistrictOverrides(
        prev.map((d) => {
          const base = FALLBACK_DISTRICTS.find((f) => f.code === d.code);
          return base ? { ...d, ...base, name: d.name } : d;
        }),
        districtOverrides
      )
    );
  }, [districtOverrides]);

  useEffect(() => {
    void loadDistricts();
  }, [loadDistricts]);

  const loadVillages = useCallback(async (code: string, force = false) => {
    if (inFlightVillagesRef.current.has(code)) return;
    if (!force && villageCacheRef.current.has(code)) return;

    inFlightVillagesRef.current.add(code);
    setLoadingVillages((prev) => ({ ...prev, [code]: true }));
    setVillageErrors((prev) => ({ ...prev, [code]: undefined }));
    try {
      const res = await api.getWilayahVillages(code);
      const mapped = (res.data ?? []).map(toVillage);
      villageCacheRef.current.set(code, mapped);
      setVillagesByCode((prev) => ({ ...prev, [code]: mapped }));
      const updatedAt = res.meta?.updated_at;
      if (updatedAt) {
        setVillageMetaByCode((prev) => ({ ...prev, [code]: updatedAt }));
      }
    } catch (err) {
      setVillageErrors((prev) => ({
        ...prev,
        [code]: getWilayahErrorMessage(
          err,
          "Tidak dapat terhubung ke layanan wilayah.id. Periksa koneksi lalu coba lagi."
        ),
      }));
    } finally {
      inFlightVillagesRef.current.delete(code);
      setLoadingVillages((prev) => ({ ...prev, [code]: false }));
    }
  }, []);

  useEffect(() => {
    void loadVillages(selectedCode);
  }, [selectedCode, loadVillages]);

  const counts = useMemo(() => {
    const base: Record<FilterTab, number> = {
      all: districts.length,
      daratan: 0,
      pegunungan: 0,
      kepulauan: 0,
    };
    for (const d of districts) base[d.category] += 1;
    return base;
  }, [districts]);

  const tabs: Array<{ id: FilterTab; label: string }> = [
    { id: "all", label: `Semua (${counts.all})` },
    { id: "daratan", label: `Daratan & Pesisir (${counts.daratan})` },
    { id: "pegunungan", label: `Pegunungan (${counts.pegunungan})` },
    { id: "kepulauan", label: `Kepulauan (${counts.kepulauan})` },
  ];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return districts.filter((d) => {
      if (tab !== "all" && d.category !== tab) return false;
      if (!q) return true;
      const hay = `${d.code} ${d.name} ${d.aliases?.join(" ") ?? ""} ${d.summary} ${d.commodities.join(
        " "
      )} ${CATEGORY_LABEL[d.category]}`.toLowerCase();
      return hay.includes(q);
    });
  }, [districts, tab, query]);

  const selectedDistrict = useMemo(
    () => districts.find((d) => d.code === selectedCode) ?? districts[0],
    [districts, selectedCode]
  );

  const activeCode = selectedDistrict?.code ?? selectedCode;
  const selectedVillages = villagesByCode[activeCode] ?? [];
  const hasVillageData = Object.prototype.hasOwnProperty.call(villagesByCode, activeCode);
  const selectedVillagesLoading = Boolean(loadingVillages[activeCode]);
  const selectedVillagesError = villageErrors[activeCode];
  const selectedVillageMeta = villageMetaByCode[activeCode];

  const villageCounts = useMemo(() => {
    let kelurahan = 0;
    let desa = 0;
    for (const v of selectedVillages) {
      if (v.jenis === "Kelurahan") kelurahan += 1;
      else desa += 1;
    }
    return { kelurahan, desa, total: selectedVillages.length };
  }, [selectedVillages]);

  const filteredVillages = useMemo(() => {
    const q = villageQuery.trim().toLowerCase();
    return selectedVillages.filter((v) => {
      if (villageType !== "all" && v.jenis !== villageType) return false;
      if (!q) return true;
      return `${v.name} ${v.code} ${v.jenis}`.toLowerCase().includes(q);
    });
  }, [selectedVillages, villageType, villageQuery]);

  const handleSelectDistrict = (code: string, scrollOnMobile = false) => {
    setSelectedCode(code);
    setVillageQuery("");
    setVillageType("all");
    if (
      scrollOnMobile &&
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 1023px)").matches
    ) {
      window.setTimeout(() => {
        detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
    }
  };

  const totalVillagesCount = useMemo(() => {
    let total = 0;
    for (const d of DISTRICT_PROFILES) {
      const cached = villagesByCode[d.code];
      total += cached ? cached.length : fallbackVillages(d.code).length;
    }
    return total;
  }, [villagesByCode]);

  const openDistrictPanel = (d: District) => {
    const profile = DISTRICT_PROFILES.find((p) => p.code === d.code);
    setSelectedCode(d.code);
    setPanelDistrict({
      name: d.name,
      shortName: profile?.fallbackName ?? d.name,
      code: d.code,
      category: d.category,
      categoryLabel: CATEGORY_LABEL[d.category],
      summary: d.summary,
      commodities: d.commodities,
      pinClass: "",
      pinLabel: "",
    });
  };

  const handleSelectPlaceFromPanel = (place: Place) => {
    setPanelDistrict(null);
    if (onSelectPlace) onSelectPlace(place);
    else onNavigate("explore", { kind: "umkm", q: place.name });
  };

  const detectNearestDistrict = () => {
    if (!("geolocation" in navigator)) {
      setNearMeState({ kind: "error", message: "GPS tidak tersedia di perangkat ini. Silakan pilih kecamatan secara manual." });
      return;
    }
    setNearMeState({ kind: "loading" });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        let best: { code: string; name: string; distanceKm: number } | null = null;
        for (const coord of DISTRICT_COORDS) {
          const dist = haversineKm(latitude, longitude, coord.lat, coord.lng);
          if (!best || dist < best.distanceKm) {
            const district = districts.find((x) => x.code === coord.code);
            best = { code: coord.code, name: district?.name ?? coord.code, distanceKm: dist };
          }
        }
        if (best) {
          setNearMeState({ kind: "done", ...best });
          const nearest = districts.find((d) => d.code === best.code);
          if (nearest) openDistrictPanel(nearest);
        } else {
          setNearMeState({ kind: "error", message: "Tidak berhasil menentukan kecamatan terdekat." });
        }
      },
      () => {
        setNearMeState({ kind: "error", message: "Izin lokasi ditolak. Silakan pilih kecamatan secara manual di bawah." });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const resetFilters = () => {
    setQuery("");
    setTab("all");
  };

  return (
    <div className="space-y-8 pb-12">
      {/* 1. Hero About Pangkep — panorama karst & sawah, data resmi wilayah.id 73.10 */}
      <section className="relative overflow-hidden rounded-[28px] shadow-[0_28px_60px_-36px_rgba(7,91,67,0.85)]">
        <img
          src={heroSrc}
          alt="Panorama udara pegunungan karst dan hamparan sawah hijau Kabupaten Pangkajene dan Kepulauan"
          className="h-[340px] w-full object-cover sm:h-[380px] lg:h-[420px]"
          loading="eager"
          onError={imageFallbackHandler(marineFallbackSrc)}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07271D]/85 via-[#075B43]/35 to-transparent" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#075B43]/55 via-transparent to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5 text-white sm:p-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-bold tracking-wide ring-1 ring-white/30 backdrop-blur-md">
            <CircleCheck className="h-3.5 w-3.5" />
            Sumber Data Resmi: wilayah.id • Kode 73.10
          </span>
          <h1 className="mt-3 text-2xl leading-tight font-extrabold tracking-tight drop-shadow-sm sm:text-3xl lg:text-[34px]">
            Bumi Tiga Dimensi Sulawesi Selatan
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/90 sm:text-[15px]">
            Kabupaten Pangkajene dan Kepulauan (Pangkep) adalah permata Sulawesi Selatan dengan lanskap unik tiga dimensi: pegunungan karst prasejarah di timur, hamparan sawah dan tambak subur di tengah, serta gugusan lebih dari 100 pulau tropis eksotis di barat.
          </p>
          <div className="mt-5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {[
              { icon: Users, value: "365.166 Jiwa", label: "Jumlah Penduduk", note: "Data BPS" },
              { icon: MapPin, value: String(districts.length || 13), label: "Kecamatan", note: "7 daratan • 2 pegunungan • 4 kepulauan" },
              { icon: Building2, value: `${totalVillagesCount} Desa & Kelurahan`, label: "Wilayah Administratif", note: "38 Kelurahan + 65 Desa (wilayah.id)" },
              { icon: Store, value: `${totalUmkmCount(places, umkmStores)}+ UMKM`, label: "UMKM Terdaftar", note: "Dinamis — bertambah saat UMKM baru mendaftar" },
            ].map((stat) => {
              const Icon = stat.icon;
              return (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-white/25 bg-white/12 p-3.5 backdrop-blur-md sm:rounded-3xl sm:p-4"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20 ring-1 ring-white/25 sm:h-9 sm:w-9 sm:rounded-2xl">
                    <Icon className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                  </span>
                  <p className="mt-2 text-sm leading-tight font-extrabold sm:mt-3 sm:text-lg">{stat.value}</p>
                  <p className="mt-0.5 text-[11px] font-bold text-white/85">{stat.label}</p>
                  <p className="mt-0.5 hidden text-[10px] leading-snug text-white/70 sm:block">{stat.note}</p>
                </div>
              );
            })}
          </div>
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
                className={`group relative flex flex-col justify-between overflow-hidden rounded-[26px] border p-5 transition-transform duration-300 hover:-translate-y-0.5 sm:p-6 ${fact.cardClass} ${fact.spanClass}`}
              >
                {index === 0 && (
                  <>
                    <img
                      src={karstHeroSrc}
                      alt="Menara batu kapur (tower karst) Maros-Pangkep dengan lembah hijau di bawahnya"
                      className="absolute inset-0 h-full w-full object-cover"
                      loading="lazy"
                      onError={imageFallbackHandler(marineFallbackSrc)}
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07271D]/80 via-[#075B43]/25 to-transparent" />
                  </>
                )}
                <div className="relative z-10 flex items-start justify-between gap-3">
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
                <div className="relative z-10 mt-4">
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

      {/* 3. Eksplorasi Geografi Interaktif */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="text-xs font-bold tracking-wide text-[#059669]">Eksplorasi Geografi Interaktif</span>
            <h2 className="mt-1 text-xl font-extrabold tracking-tight text-[#172B25] sm:text-2xl">
              Jelajahi Wilayah &amp; Potensi 13 Kecamatan Pangkep
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-[#64748B]">
              Pilih zona wilayah atau kecamatan untuk melihat potensi unggulan serta daftar desa dan kelurahan resmi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {districtSource === "loading" && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#075B43]/15 bg-[#EAF4EF] px-3 py-1.5 text-[11px] font-bold text-[#075B43]">
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                Memuat data wilayah.id...
              </span>
            )}
            {districtSource === "live" && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#059669]/20 bg-[#EAF4EF] px-3 py-1.5 text-[11px] font-bold text-[#075B43]">
                <CircleCheck className="h-3.5 w-3.5" />
                Data resmi wilayah.id · {PANGKEP_REGION_CODE}
              </span>
            )}
            {districtSource === "fallback" && (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-600/20 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-800">
                  <RefreshCw className="h-3.5 w-3.5" />
                  Data bawaan · wilayah.id belum termuat
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void loadDistricts();
                  }}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[#075B43]/20 bg-white px-3 text-[11px] font-bold text-[#075B43] transition-colors hover:bg-[#EAF4EF]"
                >
                  <RefreshCw className="h-3 w-3" />
                  Coba Lagi
                </button>
              </>
            )}
          </div>
        </div>

        {/* Zona Geografis */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          {REGION_ZONES.map((zone) => {
            const style = CATEGORY_STYLE[zone.category];
            const Icon = style.icon;
            const active = tab === zone.category;
            return (
              <button
                key={zone.category}
                type="button"
                aria-pressed={active}
                onClick={() => setTab(active ? "all" : zone.category)}
                className={`rounded-2xl border p-3 text-left transition-all duration-200 sm:rounded-3xl sm:p-4 ${
                  active
                    ? "border-[#059669] bg-[#F3FBF8] shadow-[0_16px_34px_-26px_rgba(5,150,105,0.8)] ring-2 ring-[#059669]/15"
                    : "border-[#172B25]/8 bg-white hover:border-[#059669]/35 hover:shadow-[0_16px_34px_-28px_rgba(7,91,67,0.5)]"
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-xl sm:h-9 sm:w-9 sm:rounded-2xl ${style.zoneBg}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="text-right text-[9px] leading-tight font-bold tracking-wide text-[#94A3B8] uppercase sm:text-[10px]">
                    {zone.zone}
                  </span>
                </span>
                <span className="mt-2 block text-lg leading-none font-extrabold text-[#075B43] sm:mt-3 sm:text-2xl">
                  {counts[zone.category]}
                </span>
                <span className="mt-1 block text-[11px] leading-tight font-bold text-[#172B25] sm:text-xs">
                  {CATEGORY_SHORT_LABEL[zone.category]}
                </span>
                <span className="mt-0.5 hidden text-[10px] leading-snug font-medium text-[#64748B] sm:block">
                  {zone.caption}
                </span>
              </button>
            );
          })}
        </div>

        {/* Pencarian & Filter */}
        <div className="space-y-3 rounded-3xl border border-[#172B25]/8 bg-white p-4 sm:p-5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari kecamatan, kode (73.10.xx), atau komoditas..."
              aria-label="Cari kecamatan, kode wilayah, atau komoditas hasil bumi Pangkep"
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

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Panel Detail Kecamatan */}
          <aside
            ref={detailRef}
            className="no-scrollbar order-first scroll-mt-32 lg:sticky lg:top-24 lg:order-last lg:col-span-5 lg:max-h-[calc(100vh-7.5rem)] lg:scroll-mt-24 lg:overflow-y-auto xl:col-span-4"
          >
            {selectedDistrict && (
              <div className="overflow-hidden rounded-[26px] border border-[#075B43]/12 bg-white shadow-[0_26px_54px_-38px_rgba(7,91,67,0.65)]">
                <div className="relative overflow-hidden bg-gradient-to-br from-[#075B43] via-[#047857] to-[#059669] p-5 text-white">
                  <div className="pointer-events-none absolute -top-12 -right-8 h-36 w-36 rounded-full bg-white/10 blur-2xl" />
                  <div className="relative flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 text-[10px] font-bold tracking-wide text-[#EAF4EF] ring-1 ring-white/20">
                        <MapPin className="h-3 w-3" />
                        Detail Kecamatan
                      </span>
                      <h3 className="mt-2.5 text-2xl leading-tight font-extrabold break-words">
                        {selectedDistrict.name}
                      </h3>
                      <p className="mt-1 font-mono text-[11px] font-semibold tracking-wider text-[#EAF4EF]/80">
                        KODE {selectedDistrict.code}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold ${
                        CATEGORY_STYLE[selectedDistrict.category].badge
                      }`}
                    >
                      {(() => {
                        const Icon = CATEGORY_STYLE[selectedDistrict.category].icon;
                        return <Icon className="h-3 w-3" />;
                      })()}
                      {CATEGORY_SHORT_LABEL[selectedDistrict.category]}
                    </span>
                  </div>
                </div>

                <div className="space-y-4 p-5">
                  <p className="text-[13px] leading-relaxed text-[#475569]">
                    {selectedDistrict.summary}
                  </p>

                  <div>
                    <p className="text-[11px] font-bold tracking-wide text-[#059669] uppercase">
                      Komoditas &amp; Potensi Unggulan
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {selectedDistrict.commodities.map((c) => (
                        <span
                          key={c}
                          className="rounded-lg bg-[#FAFAFC] px-2 py-1 text-[11px] leading-snug font-medium text-[#334155] ring-1 ring-[#172B25]/6"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#172B25]/8 bg-[#FAFAFC] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="flex items-center gap-1.5 text-sm font-extrabold text-[#172B25]">
                          <Building2 className="h-4 w-4 text-[#059669]" />
                          Wilayah Administratif
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#64748B]">
                          Kelurahan &amp; desa dari data resmi wilayah.id
                        </p>
                      </div>
                      {hasVillageData && !selectedVillagesLoading && (
                        <span className="shrink-0 rounded-full bg-[#EAF4EF] px-2.5 py-1 text-[10px] font-bold text-[#075B43]">
                          {villageCounts.total} wilayah
                        </span>
                      )}
                    </div>

                    {selectedVillagesLoading && !hasVillageData && (
                      <div className="mt-4 space-y-2" aria-label="Memuat data desa dan kelurahan">
                        {[0, 1, 2, 3].map((i) => (
                          <div key={i} className="h-11 animate-pulse rounded-xl bg-[#172B25]/6" />
                        ))}
                        <p className="flex items-center justify-center gap-1.5 pt-1 text-[11px] font-semibold text-[#64748B]">
                          <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                          Memuat data desa &amp; kelurahan...
                        </p>
                      </div>
                    )}

                    {selectedVillagesError && !hasVillageData && !selectedVillagesLoading && (
                      <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-center">
                        <p className="text-xs font-bold text-red-800">
                          Data desa &amp; kelurahan belum dapat dimuat.
                        </p>
                        <p className="mt-1 text-[11px] leading-relaxed text-red-700">
                          {selectedVillagesError}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            void loadVillages(selectedDistrict.code, true);
                          }}
                          className="mt-3 inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl bg-[#075B43] px-4 text-[11px] font-bold text-white transition-colors hover:bg-[#047857]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Coba Lagi
                        </button>
                      </div>
                    )}

                    {hasVillageData && (
                      <>
                        <div className="mt-4 grid grid-cols-3 gap-2">
                          <div className="rounded-xl border border-[#172B25]/6 bg-white px-2.5 py-2">
                            <p className="text-[10px] font-semibold text-[#64748B]">Kelurahan</p>
                            <p className="mt-0.5 text-lg leading-none font-extrabold text-[#075B43]">
                              {villageCounts.kelurahan}
                            </p>
                          </div>
                          <div className="rounded-xl border border-[#172B25]/6 bg-white px-2.5 py-2">
                            <p className="text-[10px] font-semibold text-[#64748B]">Desa</p>
                            <p className="mt-0.5 text-lg leading-none font-extrabold text-[#075B43]">
                              {villageCounts.desa}
                            </p>
                          </div>
                          <div className="rounded-xl border border-[#172B25]/6 bg-white px-2.5 py-2">
                            <p className="text-[10px] font-semibold text-[#64748B]">Total</p>
                            <p className="mt-0.5 text-lg leading-none font-extrabold text-[#075B43]">
                              {villageCounts.total}
                            </p>
                          </div>
                        </div>

                        {villageCounts.total > 0 ? (
                          <>
                            <div className="mt-3 flex flex-wrap gap-1.5">
                              {(
                                [
                                  { id: "all" as VillageType, label: "Semua", count: villageCounts.total },
                                  { id: "Kelurahan" as VillageType, label: "Kelurahan", count: villageCounts.kelurahan },
                                  { id: "Desa" as VillageType, label: "Desa", count: villageCounts.desa },
                                ]
                              ).map((vt) => {
                                const active = villageType === vt.id;
                                return (
                                  <button
                                    key={vt.id}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => setVillageType(vt.id)}
                                    className={`min-h-[34px] rounded-full border px-3 text-[11px] font-bold transition-colors ${
                                      active
                                        ? "border-[#059669] bg-[#059669] text-white"
                                        : "border-[#172B25]/10 bg-white text-[#475569] hover:border-[#059669]/40 hover:bg-[#EAF4EF] hover:text-[#075B43]"
                                    }`}
                                  >
                                    {vt.label} ({vt.count})
                                  </button>
                                );
                              })}
                            </div>

                            <div className="relative mt-2.5">
                              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                              <input
                                type="search"
                                value={villageQuery}
                                onChange={(e) => setVillageQuery(e.target.value)}
                                placeholder="Cari desa atau kelurahan..."
                                aria-label={`Cari desa atau kelurahan di ${selectedDistrict.name}`}
                                className="h-10 w-full rounded-xl border border-[#172B25]/10 bg-white pr-3 pl-9 text-xs text-[#172B25] outline-none transition-colors placeholder:text-[#94A3B8] focus:border-[#059669]/50 focus:ring-4 focus:ring-[#059669]/12"
                              />
                            </div>

                            {filteredVillages.length === 0 ? (
                              <div className="mt-3 rounded-xl border border-dashed border-[#172B25]/15 bg-white p-4 text-center">
                                <p className="text-xs font-bold text-[#172B25]">
                                  Tidak ada desa atau kelurahan yang cocok
                                </p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setVillageQuery("");
                                    setVillageType("all");
                                  }}
                                  className="mt-2 text-[11px] font-bold text-[#075B43] underline underline-offset-2"
                                >
                                  Reset pencarian
                                </button>
                              </div>
                            ) : (
                              <ul className="no-scrollbar mt-2.5 max-h-72 space-y-1.5 overflow-y-auto pr-1">
                                {filteredVillages.map((v, idx) => (
                                  <li
                                    key={v.code}
                                    className="flex items-center justify-between gap-2 rounded-xl border border-[#172B25]/6 bg-white px-3 py-2"
                                  >
                                    <div className="flex min-w-0 items-center gap-2">
                                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EAF4EF] text-[10px] font-bold text-[#075B43]">
                                        {idx + 1}
                                      </span>
                                      <div className="min-w-0">
                                        <p className="truncate text-xs font-bold text-[#172B25]">{v.name}</p>
                                        <p className="font-mono text-[10px] text-[#94A3B8]">{v.code}</p>
                                      </div>
                                    </div>
                                    <span
                                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                        v.jenis === "Kelurahan"
                                          ? "bg-[#EAF4EF] text-[#075B43]"
                                          : "bg-slate-100 text-slate-600"
                                      }`}
                                    >
                                      {v.jenis}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </>
                        ) : (
                          <div className="mt-3 rounded-xl border border-dashed border-[#172B25]/15 bg-white p-4 text-center">
                            <p className="text-xs font-bold text-[#172B25]">
                              Belum ada data desa atau kelurahan untuk kecamatan ini.
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                void loadVillages(selectedDistrict.code, true);
                              }}
                              className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-[#075B43]"
                            >
                              <RefreshCw className="h-3 w-3" />
                              Muat ulang
                            </button>
                          </div>
                        )}
                      </>
                    )}

                    <p className="mt-3 text-[10px] leading-relaxed font-medium text-[#94A3B8]">
                      Sumber: wilayah.id (Kemendagri)
                      {selectedVillageMeta
                        ? ` · diperbarui ${formatMetaDate(selectedVillageMeta) ?? selectedVillageMeta}`
                        : ""}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate("explore", { kind: "umkm", q: selectedDistrict.name })}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#075B43] px-3.5 text-xs font-bold text-white transition-colors hover:bg-[#047857]"
                  >
                    <Store className="h-4 w-4" />
                    Lihat UMKM Terkait di {selectedDistrict.name}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </aside>

          {/* Daftar Kecamatan */}
          <div className="order-last lg:order-first lg:col-span-7 xl:col-span-8">
            {filtered.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#172B25]/15 bg-white p-10 text-center">
                <Search className="mx-auto h-8 w-8 text-[#059669]" />
                <p className="mt-3 text-sm font-bold text-[#172B25]">
                  Tidak ada kecamatan atau komoditas yang cocok
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Coba kata kunci lain, misalnya &ldquo;Padi&rdquo;, &ldquo;Jeruk Pamelo&rdquo;, atau kode &ldquo;73.10.04&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 min-h-[40px] rounded-xl bg-[#075B43] px-4 text-xs font-bold text-white"
                >
                  Reset Filter
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {filtered.map((d) => {
                  const style = CATEGORY_STYLE[d.category];
                  const Icon = style.icon;
                  const selected = d.code === activeCode;
                  const cachedVillages = villagesByCode[d.code];
                  return (
                    <article
                      key={d.code}
                      className={`flex flex-col rounded-[24px] border p-4 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_22px_44px_-30px_rgba(7,91,67,0.55)] ${
                        selected
                          ? "border-[#059669] bg-[#F6FCF9] ring-2 ring-[#059669]/15"
                          : `border-[#172B25]/8 bg-white ${style.ring}`
                      }`}
                    >
                      <button
                        type="button"
                        aria-pressed={selected}
                        aria-haspopup="dialog"
                        onClick={() => openDistrictPanel(d)}
                        className="flex-1 rounded-xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#059669]/50"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-md bg-[#172B25]/5 px-2 py-0.5 font-mono text-[10px] font-bold text-[#64748B]">
                            {d.code}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${style.badge}`}
                          >
                            <Icon className="h-3 w-3" />
                            {CATEGORY_SHORT_LABEL[d.category]}
                          </span>
                        </div>

                        <div className="relative mt-3 overflow-hidden rounded-2xl">
                          <img
                            src={d.photo}
                            alt={d.photoAlt}
                            className="h-32 w-full object-cover sm:h-36"
                            loading="lazy"
                            onError={imageFallbackHandler(marineFallbackSrc)}
                          />
                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />
                          <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-sm">
                            <Thermometer className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                            {typeof districtTemps[d.code] === "number"
                              ? `${districtTemps[d.code].toFixed(1).replace(".", ",")}°C`
                              : "Suhu live…"}
                          </span>
                        </div>

                        <div className="mt-3 flex items-center gap-2.5">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#EAF4EF] text-[#075B43]">
                            <Icon className={`h-4 w-4 ${style.accent}`} />
                          </span>
                          <h3 className="text-[15px] leading-tight font-extrabold text-[#172B25]">
                            {d.name}
                          </h3>
                        </div>

                        <p className="mt-2 text-xs leading-relaxed text-[#64748B]">{d.summary}</p>

                        <span className="mt-2.5 inline-flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF4EF] px-2.5 py-1 text-[11px] font-bold text-[#075B43]">
                            <Store className="h-3.5 w-3.5" aria-hidden="true" />
                            {districtUmkmCount(places, d.name, umkmStores)} UMKM
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-bold text-[#475569] ring-1 ring-[#172B25]/6">
                            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {(villagesByCode[d.code]?.length ?? fallbackVillages(d.code).length)} Desa/Kelurahan
                          </span>
                        </span>

                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {d.commodities.map((c) => (
                            <span
                              key={c}
                              className="rounded-lg bg-[#FAFAFC] px-2 py-1 text-[11px] leading-snug font-medium text-[#334155] ring-1 ring-[#172B25]/6"
                            >
                              {c}
                            </span>
                          ))}
                        </div>

                        <span
                          className={`mt-3 inline-flex items-center gap-1 text-[11px] font-bold ${
                            selected ? "text-[#075B43]" : "text-[#64748B]"
                          }`}
                        >
                          {cachedVillages
                            ? `${cachedVillages.length} desa/kelurahan`
                            : "Buka detail desa, hasil bumi & UMKM"}
                          <ArrowRight className="h-3 w-3" />
                        </span>
                      </button>

                      <button
                        type="button"
                        aria-label={`Lihat UMKM terkait di ${d.name}`}
                        onClick={() => onNavigate("explore", { kind: "umkm", q: d.name })}
                        className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#075B43]/15 bg-[#EAF4EF] px-3.5 text-xs font-bold text-[#075B43] transition-colors hover:bg-[#075B43] hover:text-white"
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

            <p className="mt-4 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-[#64748B]">
              <MapPin className="h-3.5 w-3.5 text-[#059669]" />
              Data kewilayahan resmi: wilayah.id (Kemendagri) · Kode kabupaten {PANGKEP_REGION_CODE} — Kabupaten Pangkajene dan Kepulauan
              {districtUpdatedAt ? ` · diperbarui ${formatMetaDate(districtUpdatedAt) ?? districtUpdatedAt}` : ""}
            </p>
          </div>
        </div>
      </section>

      {/* 3b. Cek UMKM Terdekat — GPS atau pilih kecamatan */}
      <section className="space-y-3 rounded-[26px] border border-[#172B25]/8 bg-white p-5 shadow-[0_20px_44px_-36px_rgba(7,91,67,0.55)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold tracking-wide text-[#059669] uppercase">Cek UMKM Terdekat</span>
            <h2 className="mt-1 text-lg font-extrabold tracking-tight text-[#172B25] sm:text-xl">
              Temukan UMKM di Kecamatan Terdekat
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-[#64748B] sm:text-[13px]">
              Aktifkan GPS untuk langsung diarahkan ke kecamatan terdekat, atau pilih kecamatan secara manual. Daftar UMKM diambil dari data yang sama dengan panel detail kecamatan.
            </p>
          </div>
          <button
            type="button"
            onClick={detectNearestDistrict}
            disabled={nearMeState.kind === "loading"}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#059669] px-4 text-xs font-bold text-white shadow-[0_14px_28px_-16px_rgba(5,150,105,0.9)] transition-transform hover:-translate-y-0.5 disabled:cursor-wait disabled:opacity-70"
          >
            <Navigation className="h-4 w-4" />
            {nearMeState.kind === "loading" ? "Mendeteksi lokasi…" : "Gunakan Lokasi Saya"}
          </button>
        </div>

        {nearMeState.kind === "error" && (
          <p className="rounded-xl border border-amber-600/20 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
            {nearMeState.message}
          </p>
        )}
        {nearMeState.kind === "done" && (
          <p className="rounded-xl border border-[#059669]/25 bg-[#EAF4EF] px-3 py-2 text-xs font-semibold text-[#075B43]">
            Kecamatan terdekat: <strong>{nearMeState.name}</strong> (±{nearMeState.distanceKm.toFixed(1).replace(".", ",")} km dari lokasi Anda) — panel detailnya sudah dibuka.
          </p>
        )}

        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Pilih kecamatan untuk cek UMKM terdekat">
          {districts.map((d) => {
            const listings = districtUmkmListings(places, d.name);
            const active = nearMeState.kind === "done" && nearMeState.code === d.code;
            return (
              <button
                key={d.code}
                type="button"
                aria-pressed={active}
                onClick={() => openDistrictPanel(d)}
                className={`${active ? "border-[#059669] bg-[#059669] text-white" : "border-[#172B25]/10 bg-white text-[#475569] hover:border-[#059669]/40 hover:bg-[#EAF4EF] hover:text-[#075B43]"}`}
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {d.name}
                <span className={active ? "text-white/85" : "text-[#94A3B8]"}>({districtUmkmCount(places, d.name, umkmStores)})</span>
                {listings.length > 0 && <span className="sr-only"> — {listings.length} UMKM terdaftar</span>}
              </button>
            );
          })}
        </div>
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
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-white ring-1 ring-white/20">
                <Store className="h-3.5 w-3.5" aria-hidden="true" />
                {totalUmkmCount(places, umkmStores)}+ UMKM terdaftar saat ini
              </p>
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

      <DistrictPanel
        district={panelDistrict}
        places={places}
        umkmStores={umkmStores}
        defaultWhatsapp={defaultWhatsapp}
        onClose={() => setPanelDistrict(null)}
                onNavigate={(page, opts) => onNavigate(page, opts)}
        onSelectPlace={handleSelectPlaceFromPanel}
      />
    </div>
  );
}
