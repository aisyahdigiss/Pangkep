import { useEffect, useMemo, useState } from "react";
import {
  Building2,
  ChevronRight,
  CircleAlert,
  Coffee,
  Fish,
  Leaf,
  Loader2,
  MapPin,
  MessageCircle,
  Mountain,
  RefreshCw,
  Search,
  Shell,
  Sparkles,
  Store,
  TreePalm,
  Wheat,
  X,
  type LucideIcon,
} from "lucide-react";
import { fetchVillages, type Village } from "../lib/wilayah";
import { imageFallbackHandler } from "../lib/imageCompress";
import { districtUmkmCount, districtUmkmListings } from "../lib/umkmCounts";
import { isValidWaNumber, resolveOrderWaTarget } from "../lib/waNumber";
import type { AppPage, Place, UmkmProfile } from "../types";

export interface DistrictDetail {
  name: string;
  shortName: string;
  code: string;
  category: "daratan" | "pegunungan" | "kepulauan";
  categoryLabel: string;
  summary: string;
  commodities: string[];
  pinClass: string;
  pinLabel: string;
}

type PanelTab = "desa" | "hasil" | "umkm";

interface DistrictPanelProps {
  district: DistrictDetail | null;
  places: Place[];
  umkmStores?: UmkmProfile[];
  defaultWhatsapp?: string;
  onClose: () => void;
  onNavigate: (page: AppPage, opts?: { kind?: string; q?: string; region?: string }) => void;
  onSelectPlace: (place: Place) => void;
}

function commodityIcon(label: string): LucideIcon {
  const t = label.toLowerCase();
  if (t.includes("pamelo") || t.includes("jeruk")) return Sparkles;
  if (t.includes("bandeng") || t.includes("ikan") || t.includes("rajungan") || t.includes("cakalang") || t.includes("tuna") || t.includes("kerapu") || t.includes("tongkol") || t.includes("tengiri") || t.includes("sunu")) return Fish;
  if (t.includes("udang") || t.includes("kepiting") || t.includes("cumi") || t.includes("teripang")) return Shell;
  if (t.includes("kopi") || t.includes("kakao") || t.includes("cengkeh")) return Coffee;
  if (t.includes("marmer") || t.includes("kapur") || t.includes("karst") || t.includes("semen")) return Mountain;
  if (t.includes("kelapa") || t.includes("kopra") || t.includes("kemiri")) return TreePalm;
  if (t.includes("padi") || t.includes("beras")) return Wheat;
  if (t.includes("gula aren") || t.includes("aren")) return Leaf;
  return Building2;
}

function parseProducts(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

function waLink(place: Place, umkmStores: UmkmProfile[], defaultWhatsapp?: string): string | null {
  const linkedStore = umkmStores.find((s) => s.place_id === place.id);
  const infoDigits = (place.contact_info ?? "").replace(/[^\d]/g, "");
  const candidate = linkedStore?.whatsapp || (infoDigits.length >= 9 ? infoDigits : "");
  const phone = resolveOrderWaTarget(candidate, defaultWhatsapp);
  if (!isValidWaNumber(phone)) return null;
  const products = parseProducts(place.menu_or_products_json).slice(0, 3).join(", ");
  const msg = "Halo " + place.name + ", saya mau pesan " + (products || "produk UMKM") + ". Harga: " + (place.price_range ?? "mohon info") + ". Terima kasih.";
  return "https://wa.me/" + phone + "?text=" + encodeURIComponent(msg);
}

const TABS: Array<{ id: PanelTab; label: string }> = [
  { id: "desa", label: "Desa & Kelurahan" },
  { id: "hasil", label: "Hasil Bumi" },
  { id: "umkm", label: "UMKM Terdaftar" },
];

export function DistrictPanel({ district, places, umkmStores = [], defaultWhatsapp, onClose, onNavigate, onSelectPlace }: DistrictPanelProps) {
  const [tab, setTab] = useState<PanelTab>("desa");
  const [villages, setVillages] = useState<Village[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [desaQuery, setDesaQuery] = useState("");

  useEffect(() => {
    if (!district) return;
    setTab("desa");
    setDesaQuery("");
    let cancelled = false;
    setLoading(true);
    setError(null);
    setVillages([]);
    fetchVillages(district.code)
      .then((v) => {
        if (cancelled) return;
        setVillages(v);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError("Gagal memuat data desa dari wilayah.id. Periksa koneksi lalu coba lagi.");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [district, reloadKey]);

  useEffect(() => {
    if (!district) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Push a history entry so the browser Back button closes this panel
    // instead of leaving the page.
    let pushed = false;
    try {
      window.history.pushState({ pkPanel: "district" }, "", window.location.hash || "#about-pangkep");
      pushed = true;
    } catch {
      pushed = false;
    }
    const onPop = () => onClose();
    if (pushed) window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (pushed) window.removeEventListener("popstate", onPop);
      document.body.style.overflow = prevOverflow;
    };
  }, [district, onClose]);

  const filteredVillages = useMemo(() => {
    const q = desaQuery.trim().toLowerCase();
    if (!q) return villages;
    return villages.filter((v) => v.name.toLowerCase().includes(q));
  }, [villages, desaQuery]);

  const umkmListings = useMemo(
    () => (district ? districtUmkmListings(places, district.shortName) : []),
    [district, places]
  );
  const umkmTotal = district ? districtUmkmCount(places, district.shortName, umkmStores) : 0;

  if (!district) return null;

  const panelPosition =
    "fixed inset-x-0 bottom-0 z-[70] max-h-[88dvh] rounded-t-[28px] sm:inset-y-0 sm:left-auto sm:right-0 sm:flex sm:h-full sm:max-h-none sm:w-[min(460px,94vw)] sm:flex-col sm:rounded-none sm:rounded-l-[28px]";

  return (
    <div
      className="fixed inset-0 z-[65] bg-[#0B1120]/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail ${district.name}`}
      onClick={onClose}
    >
      <div
        className={`pk-sheet-up relative flex flex-col overflow-hidden bg-white shadow-2xl ${panelPosition}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-[#172B25]/15 sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 sm:px-6 sm:pt-6">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.08em] text-[#059669] uppercase">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              {district.categoryLabel} · Kode {district.code}
            </p>
            <h3 className="mt-1 text-xl leading-tight font-extrabold text-[#172B25]">{district.name}</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B]">{district.summary}</p>
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#EAF4EF] px-2.5 py-1 text-[11px] font-bold text-[#075B43]">
              <Store className="h-3.5 w-3.5" />
              {umkmTotal} UMKM terdaftar
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Tutup detail ${district.name}`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FAFAFC] text-[#334155] ring-1 ring-[#172B25]/10 transition-colors hover:bg-[#EAF4EF] hover:text-[#075B43]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-5 sm:px-6" role="tablist" aria-label={`Tab detail ${district.name}`}>
          <div className="flex gap-1 rounded-2xl bg-[#FAFAFC] p-1 ring-1 ring-[#172B25]/8">
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t.id)}
                  className={`min-h-[40px] flex-1 rounded-xl px-2 text-[11px] font-bold whitespace-nowrap transition-colors sm:text-xs ${
                    active ? "bg-[#075B43] text-white shadow-sm" : "text-[#475569] hover:bg-white hover:text-[#075B43]"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
          {tab === "desa" && (
            <div className="space-y-3">
              <p className="text-[11px] text-[#64748B]">
                Sumber: wilayah.id · Kode kecamatan {district.code} · Kabupaten Pangkep 73.10
              </p>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  type="search"
                  value={desaQuery}
                  onChange={(e) => setDesaQuery(e.target.value)}
                  placeholder="Cari nama desa / kelurahan..."
                  aria-label="Cari desa atau kelurahan"
                  className="h-10 w-full rounded-xl border border-[#172B25]/10 bg-[#FAFAFC] pr-3 pl-10 text-sm text-[#172B25] outline-none placeholder:text-[#94A3B8] focus:border-[#059669]/50 focus:bg-white focus:ring-4 focus:ring-[#059669]/10"
                />
              </div>

              {loading ? (
                <div className="flex items-center gap-2 py-8 text-sm text-[#64748B]">
                  <Loader2 className="h-5 w-5 animate-spin text-[#059669]" />
                  Memuat data desa dari wilayah.id...
                </div>
              ) : error ? (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
                  <p className="flex items-start gap-2 text-sm text-red-800">
                    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    {error}
                  </p>
                  <button
                    type="button"
                    onClick={() => setReloadKey((k) => k + 1)}
                    className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-700"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Coba lagi
                  </button>
                </div>
              ) : filteredVillages.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#64748B]">Tidak ada desa/kelurahan yang cocok dengan pencarian.</p>
              ) : (
                <>
                  <p className="text-xs font-semibold text-[#475569]">
                    {filteredVillages.length} dari {villages.length} desa/kelurahan
                  </p>
                  <ul className="space-y-2">
                    {filteredVillages.map((v) => (
                      <li
                        key={v.code}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#172B25]/8 bg-[#FAFAFC] px-3.5 py-2.5"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold text-[#172B25]">{v.name}</span>
                          <span className="block text-[11px] text-[#94A3B8]">Kode {v.code}</span>
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                            v.type === "Kelurahan"
                              ? "bg-sky-50 text-sky-800 ring-1 ring-sky-600/15"
                              : "bg-[#EAF4EF] text-[#075B43] ring-1 ring-[#075B43]/15"
                          }`}
                        >
                          {v.type}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}

          {tab === "hasil" && (
            <div className="space-y-3">
              <p className="text-sm text-[#64748B]">Komoditas unggulan {district.name}:</p>
              <div className="flex flex-wrap gap-2">
                {district.commodities.map((c) => {
                  const Icon = commodityIcon(c);
                  return (
                    <span
                      key={c}
                      className="inline-flex items-center gap-2 rounded-full bg-[#EAF4EF] px-3.5 py-2 text-xs font-bold text-[#075B43] ring-1 ring-[#075B43]/12"
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {c}
                    </span>
                  );
                })}
              </div>
              <p className="rounded-2xl bg-[#FAFAFC] p-4 text-xs leading-relaxed text-[#64748B] ring-1 ring-[#172B25]/8">
                Hasil bumi ini menjadi bahan utama produk UMKM lokal. Jelajahi produknya di tab UMKM Terdaftar atau
                daftarkan produk hasil bumimu sendiri.
              </p>
            </div>
          )}

          {tab === "umkm" && (
            <div className="space-y-3">
              <p className="text-sm text-[#64748B]">
                {umkmTotal} UMKM terdaftar di {district.name}
                {umkmListings.length > 0 ? ` · ${umkmListings.length} tampil di katalog ExplorePangkep` : ""}.
              </p>
              {umkmListings.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#172B25]/15 bg-[#FAFAFC] p-5 text-center">
                  <Store className="mx-auto h-6 w-6 text-[#059669]" />
                  <p className="mt-2 text-sm font-bold text-[#172B25]">Belum ada katalog UMKM di kecamatan ini</p>
                  <p className="mt-1 text-xs text-[#64748B]">Jadilah yang pertama mendaftarkan usahamu di sini.</p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate("contribute");
                    }}
                    className="mt-3 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#075B43] px-4 text-xs font-bold text-white hover:bg-[#047857]"
                  >
                    Daftarkan UMKM
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <ul className="space-y-3">
                  {umkmListings.map((p) => {
                    const link = waLink(p, umkmStores, defaultWhatsapp);
                    const products = parseProducts(p.menu_or_products_json);
                    return (
                      <li key={p.id} className="overflow-hidden rounded-2xl border border-[#172B25]/8 bg-white">
                        <button type="button" onClick={() => onSelectPlace(p)} className="flex w-full items-center gap-3 p-3 text-left">
                          <img
                            src={p.image_url}
                            alt={p.name}
                            onError={imageFallbackHandler("/src/assets/images/pangkep_umkm_dange_craft_1797221896093.jpg")}
                            className="h-16 w-16 shrink-0 rounded-xl object-cover"
                            loading="lazy"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-extrabold text-[#172B25]">{p.name}</span>
                            <span className="mt-0.5 flex items-center gap-1 text-[11px] text-[#64748B]">
                              <MapPin className="h-3 w-3 shrink-0" />
                              <span className="truncate">{p.address}</span>
                            </span>
                            <span className="mt-0.5 block text-xs font-bold text-[#075B43]">{p.price_range ?? "Harga di lokasi"}</span>
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-[#94A3B8]" />
                        </button>
                        {products.length > 0 && (
                          <p className="border-t border-[#172B25]/6 px-3 py-2 text-[11px] leading-relaxed text-[#64748B]">
                            {products.slice(0, 3).join(" · ")}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 border-t border-[#172B25]/6 px-3 py-2.5">
                          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-800 ring-1 ring-amber-600/15">
                            Bayar di tempat / QRIS
                          </span>
                          {link ? (
                            <a
                              href={link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#059669] px-3.5 text-[11px] font-bold text-white hover:bg-[#047857]"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              Pesan via WhatsApp
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSelectPlace(p)}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#059669] px-3.5 text-[11px] font-bold text-white hover:bg-[#047857]"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              Pesan / Bayar Nanti
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate("contribute");
                }}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#075B43]/20 bg-[#EAF4EF] px-4 text-xs font-bold text-[#075B43] hover:bg-[#075B43] hover:text-white"
              >
                <Store className="h-4 w-4" />
                Daftarkan UMKM di {district.name}
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        <div className="border-t border-[#172B25]/8 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] w-full rounded-xl bg-[#172B25] text-sm font-bold text-white hover:bg-[#075B43]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
