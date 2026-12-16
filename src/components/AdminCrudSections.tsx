import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Check,
  Download,
  MessageCircle,
  Edit3,
  LoaderCircle,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
  Ship,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { api } from "../api";
import { compressImageFile, imageFallbackHandler } from "../lib/imageCompress";
import { isValidWaNumber, normalizeWaNumber } from "../lib/waNumber";
import { DEFAULT_HOME_SLIDES } from "../lib/siteSettings";
import { DISTRICT_COORDS } from "../lib/districtWeather";
import { fallbackVillages, DISTRICT_NAME_TO_CODE } from "../lib/wilayah";
import type {
  Category,
  Contribution,
  DistrictOverrides,
  HeroSlide,
  Place,
  RegionalEvent,
  Review,
  ShipSchedule,
  ShipScheduleInput,
  Story,
  UmkmProfile,
} from "../types";

const DISTRICT_OPTIONS = Object.keys(DISTRICT_NAME_TO_CODE);
// Ensure all 13 canonical names appear (canonical list from wilayah)
const CANONICAL_DISTRICTS = [
  "Liukang Tangaya",
  "Liukang Kalmas",
  "Liukang Tupabbiring",
  "Pangkajene",
  "Balocci",
  "Bungoro",
  "Labakkang",
  "Ma'rang",
  "Segeri",
  "Minasate'ne",
  "Mandalle",
  "Tondong Tallasa",
  "Liukang Tupabbiring Utara",
];
const ALL_DISTRICTS = Array.from(new Set([...CANONICAL_DISTRICTS, ...DISTRICT_OPTIONS]));

const inputCls =
  "mt-1 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#047857] focus:bg-white focus:outline-none";
const areaCls =
  "mt-1 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 py-2.5 text-sm focus:border-[#047857] focus:bg-white focus:outline-none";
const labelCls = "text-xs font-bold text-[#172B25]";

export function eventStatusLabel(ev: RegionalEvent): { label: string; cls: string } {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const startRaw = ev.start_date || ev.event_date || "";
  const endRaw = ev.end_date || ev.start_date || ev.event_date || "";
  const start = startRaw ? new Date(startRaw) : null;
  const end = endRaw ? new Date(endRaw) : null;
  const validStart = start && !Number.isNaN(start.getTime());
  const validEnd = end && !Number.isNaN(end.getTime());
  if (validStart && validEnd) {
    if (today < start) return { label: "Akan Datang", cls: "bg-sky-50 text-sky-800 border-sky-200" };
    if (today > end) return { label: "Selesai", cls: "bg-[#172B25]/5 text-[#64748B] border-[#172B25]/10" };
    return { label: "Sedang Berlangsung", cls: "bg-emerald-50 text-emerald-800 border-emerald-200" };
  }
  return { label: ev.event_date || "Jadwal belum diatur", cls: "bg-amber-50 text-amber-800 border-amber-200" };
}

function Modal({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6 ${wide ? "max-w-3xl" : "max-w-2xl"}`}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-base font-extrabold text-[#172B25] sm:text-lg">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F8FAF9] hover:bg-[#EAF4EF]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function PhotoField({
  label,
  value,
  onChange,
  onNotify,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  onNotify: (msg: string, type?: "success" | "error") => void;
}) {
  const [busy, setBusy] = useState(false);
  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const dataUrl = await compressImageFile(file);
      onChange(dataUrl);
      onNotify("Foto terkompresi otomatis (maks 1000px).", "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal mengompres foto", "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <label className={labelCls}>{label}</label>
      {value ? (
        <img
          src={value}
          alt=""
          className="mt-2 h-36 w-full rounded-2xl object-cover"
          onError={imageFallbackHandler("/src/assets/images/pangkep_marine_island_1797221897512.jpg")}
        />
      ) : null}
      <div className="mt-2 flex flex-wrap gap-2">
        <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-[#075B43]/25 bg-[#EAF4EF] px-3.5 text-xs font-bold text-[#075B43]">
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          {busy ? "Mengompres..." : "Upload Foto (otomatis kompres)"}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
        </label>
        {value ? (
          <button
            type="button"
            onClick={() => onChange("")}
            className="min-h-[40px] rounded-xl border border-red-200 px-3.5 text-xs font-bold text-red-700 hover:bg-red-50"
          >
            Hapus Foto
          </button>
        ) : null}
      </div>
      <input
        type="text"
        value={value.startsWith("data:") ? "" : value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="...atau tempel URL gambar (https://...)"
        className={inputCls}
      />
    </div>
  );
}

function DistrictSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className={labelCls}>{label}</label>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
        {ALL_DISTRICTS.map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
      </select>
    </div>
  );
}

function ActionButtons({
  onEdit,
  onDelete,
  editLabel,
  deleteLabel,
}: {
  onEdit: () => void;
  onDelete: () => void;
  editLabel: string;
  deleteLabel: string;
}) {
  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        aria-label={editLabel}
        title={editLabel}
        onClick={onEdit}
        className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#172B25]/12 text-[#172B25] hover:bg-[#EAF4EF]"
      >
        <Edit3 className="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label={deleteLabel}
        title={deleteLabel}
        onClick={onDelete}
        className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-200 text-red-700 hover:bg-red-50"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}

async function confirmDelete(label: string): Promise<boolean> {
  return window.confirm(`Hapus "${label}"?\n\nTindakan ini tidak bisa dibatalkan.`);
}

// ---------------------------------------------------------------------------
// 1. Hero & Banner
// ---------------------------------------------------------------------------
export function AdminHeroSection({
  onRefreshPublicData,
  onNotify,
}: {
  onRefreshPublicData: () => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error") => void;
}) {
  const [slides, setSlides] = useState<HeroSlide[]>(DEFAULT_HOME_SLIDES);
  const [maritimeHero, setMaritimeHero] = useState("");
  const [aboutHero, setAboutHero] = useState("");
  const [homeTitle, setHomeTitle] = useState("");
  const [homeSubtitle, setHomeSubtitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.getAdminSiteSettings();
        if (cancelled) return;
        const s = res.settings ?? {};
        if (s["site_home_slides"]) {
          try {
            const arr = JSON.parse(s["site_home_slides"]) as HeroSlide[];
            if (Array.isArray(arr) && arr.length > 0) setSlides(arr);
          } catch { /* keep default */ }
        }
        setMaritimeHero(s["site_maritime_hero_image"] ?? "");
        setAboutHero(s["site_about_hero_image"] ?? "");
        setHomeTitle(s["site_home_title"] ?? "");
        setHomeSubtitle(s["site_home_subtitle"] ?? "");
      } catch {
        // keep defaults
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const saveAll = async () => {
    setSaving(true);
    try {
      await api.adminSaveSiteSettings({
        site_home_slides: JSON.stringify(slides),
        site_maritime_hero_image: maritimeHero,
        site_about_hero_image: aboutHero,
        site_home_title: homeTitle,
        site_home_subtitle: homeSubtitle,
      });
      onNotify("Hero & banner berhasil disimpan. Perubahan langsung tampil di halaman publik.", "success");
      await onRefreshPublicData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menyimpan hero & banner.", "error");
    } finally {
      setSaving(false);
    }
  };

  const updateSlide = (idx: number, patch: Partial<HeroSlide>) => {
    setSlides((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#172B25]/8 bg-white p-8 text-xs font-semibold text-[#64748B]">
        <LoaderCircle className="h-4 w-4 animate-spin" /> Memuat pengaturan hero...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#172B25]/8 bg-white p-5">
        <h2 className="text-base font-bold text-[#172B25]">Hero Carousel Home</h2>
        <p className="mt-1 text-xs text-[#64748B]">
          Atur gambar, judul, subjudul, dan teks tiap slide yang tampil di beranda.
        </p>
        <div className="mt-4 space-y-3">
          {slides.map((slide, idx) => (
            <div key={slide.id + "-" + idx} className="flex items-center gap-3 rounded-2xl border border-[#172B25]/8 bg-[#F8FAF9] p-3">
              <img
                src={slide.image}
                alt={slide.alt}
                className="h-14 w-20 shrink-0 rounded-xl object-cover"
                onError={imageFallbackHandler("/src/assets/images/pangkep_marine_island_1797221897512.jpg")}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-[#172B25]">{slide.title}</p>
                <p className="truncate text-xs text-[#64748B]">{slide.eyebrow} · {slide.description}</p>
              </div>
              <ActionButtons
                editLabel={`Edit slide ${slide.title}`}
                deleteLabel={`Hapus slide ${slide.title}`}
                onEdit={() => setEditingIdx(idx)}
                onDelete={() => {
                  void (async () => {
                    if (slides.length <= 1) { onNotify("Minimal harus ada 1 slide hero.", "error"); return; }
                    if (!(await confirmDelete(slide.title))) return;
                    setSlides((prev) => prev.filter((_, i) => i !== idx));
                  })();
                }}
              />
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            const newSlide: HeroSlide = {
              id: `slide-${Date.now()}`,
              image: "/src/assets/images/rammang_rammang_hero_1797221897340.jpg",
              alt: "Slide hero baru Pangkep",
              eyebrow: "Pangkep",
              title: "Judul Slide Baru",
              description: "Deskripsikan keindahan slide ini.",
            };
            setSlides((prev) => [...prev, newSlide]);
            setEditingIdx(slides.length);
          }}
          className="mt-3 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#075B43] px-4 text-xs font-bold text-white hover:bg-[#054533]"
        >
          <Plus className="h-4 w-4" /> Tambah Slide
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#172B25]/8 bg-white p-5">
          <PhotoField label="Foto Hero Cuaca & Kapal (Kepulauan)" value={maritimeHero} onChange={setMaritimeHero} onNotify={onNotify} />
          <p className="mt-2 text-[11px] text-[#64748B]">Kosongkan untuk memakai foto bawaan Kepulauan Spermonde.</p>
        </div>
        <div className="rounded-2xl border border-[#172B25]/8 bg-white p-5">
          <PhotoField label="Foto Hero About Pangkep" value={aboutHero} onChange={setAboutHero} onNotify={onNotify} />
          <p className="mt-2 text-[11px] text-[#64748B]">Kosongkan untuk memakai foto bawaan panorama karst.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#172B25]/8 bg-white p-5 sm:grid-cols-2">
        <div>
          <label className={labelCls}>Judul Utama Home (opsional)</label>
          <input type="text" value={homeTitle} onChange={(e) => setHomeTitle(e.target.value)} placeholder="Judul hero kustom" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Subjudul Home (opsional)</label>
          <input type="text" value={homeSubtitle} onChange={(e) => setHomeSubtitle(e.target.value)} placeholder="Subjudul hero kustom" className={inputCls} />
        </div>
      </div>

      <button
        type="button"
        disabled={saving}
        onClick={() => void saveAll()}
        className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#064E3B] px-5 text-sm font-bold text-white hover:bg-[#047857] disabled:opacity-60"
      >
        {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
        Simpan Hero & Banner
      </button>

      {editingIdx !== null && slides[editingIdx] ? (
        <Modal title={`Edit Slide: ${slides[editingIdx].title}`} onClose={() => setEditingIdx(null)} wide>
          <form
            onSubmit={(e) => { e.preventDefault(); setEditingIdx(null); }}
            className="space-y-4"
          >
            <PhotoField
              label="Foto Slide"
              value={slides[editingIdx].image}
              onChange={(v) => updateSlide(editingIdx, { image: v })}
              onNotify={onNotify}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Judul Slide *</label>
                <input type="text" required value={slides[editingIdx].title} onChange={(e) => updateSlide(editingIdx, { title: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Subjudul Kecil (Eyebrow)</label>
                <input type="text" value={slides[editingIdx].eyebrow} onChange={(e) => updateSlide(editingIdx, { eyebrow: e.target.value })} className={inputCls} />
              </div>
            </div>
            <div>
              <label className={labelCls}>Deskripsi Slide</label>
              <textarea rows={3} value={slides[editingIdx].description} onChange={(e) => updateSlide(editingIdx, { description: e.target.value })} className={areaCls} />
            </div>
            <div>
              <label className={labelCls}>Teks Alternatif Gambar (Alt)</label>
              <input type="text" value={slides[editingIdx].alt} onChange={(e) => updateSlide(editingIdx, { alt: e.target.value })} className={inputCls} />
            </div>
            <div className="flex gap-2 pt-1">
              <button type="submit" className="min-h-[44px] flex-1 rounded-xl bg-[#064E3B] text-sm font-bold text-white hover:bg-[#047857]">
                Selesai Edit Slide
              </button>
              <button type="button" onClick={() => setEditingIdx(null)} className="min-h-[44px] rounded-xl border border-[#172B25]/12 px-5 text-sm font-bold">
                Tutup
              </button>
            </div>
            <p className="text-[11px] text-[#64748B]">Setelah selesai mengedit slide, tekan “Simpan Hero & Banner” di atas agar perubahan tampil di publik.</p>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Budaya & Cerita Rakyat (Stories)
// ---------------------------------------------------------------------------
export function AdminBudayaSection({
  onRefreshPublicData,
  onNotify,
}: {
  onRefreshPublicData: () => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error") => void;
}) {
  const [stories, setStories] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<"none" | "create" | "edit">("none");
  const [editing, setEditing] = useState<Story | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Budaya Pangkep");
  const [region, setRegion] = useState("Balocci");
  const [content, setContent] = useState("");
  const [meaning, setMeaning] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [author, setAuthor] = useState("Tim Editorial ExplorePangkep");
  const [publishedAt, setPublishedAt] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getAdminStories();
      setStories(res.stories ?? []);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal memuat cerita budaya.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const openCreate = () => {
    setEditing(null);
    setTitle(""); setCategory("Budaya Pangkep"); setRegion("Balocci");
    setContent(""); setMeaning(""); setExcerpt(""); setImageUrl("");
    setAuthor("Tim Editorial ExplorePangkep");
    setPublishedAt(new Date().toISOString().slice(0, 10));
    setModal("create");
  };

  const openEdit = (s: Story) => {
    setEditing(s);
    setTitle(s.title); setCategory(s.category); setRegion(s.region ?? "Balocci");
    setContent(s.content); setMeaning(s.meaning ?? ""); setExcerpt(s.excerpt);
    setImageUrl(s.image_url); setAuthor(s.author); setPublishedAt(s.published_at);
    setModal("edit");
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title, category, region, content, meaning, excerpt,
        imageUrl: imageUrl || undefined, author, publishedAt,
      };
      if (modal === "create") {
        await api.adminCreateStory(payload);
        onNotify("Cerita budaya baru berhasil ditambahkan.", "success");
      } else if (editing) {
        await api.adminUpdateStory(editing.id, payload);
        onNotify("Cerita budaya berhasil diperbarui.", "success");
      }
      setModal("none");
      await load();
      await onRefreshPublicData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menyimpan cerita budaya.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#172B25]">Budaya & Cerita Rakyat Pangkep</h2>
          <p className="text-xs text-[#64748B]">Kelola kisah seperti Ritual Mappalili, Leang Sumpang Bita, Budaya Maritim Spermonde, dan Sokko Patanrupa.</p>
        </div>
        <button type="button" onClick={openCreate} className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#075B43] px-4 text-xs font-bold text-white hover:bg-[#054533]">
          <Plus className="h-4 w-4" /> Tambah Cerita Budaya
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#172B25]/8 bg-white p-8 text-xs font-semibold text-[#64748B]">
          <LoaderCircle className="h-4 w-4 animate-spin" /> Memuat cerita budaya...
        </div>
      ) : stories.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-[#64748B]">Belum ada cerita budaya. Klik “Tambah Cerita Budaya” untuk menambahkan.</div>
      ) : (
        <div className="space-y-3">
          {stories.map((s) => (
            <div key={s.id} className="flex flex-col gap-3 rounded-2xl border border-[#172B25]/8 bg-white p-4 sm:flex-row sm:items-center">
              <img src={s.image_url} alt={s.title} className="h-20 w-full shrink-0 rounded-xl object-cover sm:w-28" onError={imageFallbackHandler("/src/assets/images/pangkep_marine_island_1797221897512.jpg")} />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-[#047857]">{s.category} · Kec. {s.region || "-"}</p>
                <h3 className="truncate text-sm font-bold text-[#172B25]">{s.title}</h3>
                <p className="line-clamp-2 text-xs text-[#64748B]">{s.excerpt}</p>
              </div>
              <ActionButtons
                editLabel={`Edit cerita ${s.title}`}
                deleteLabel={`Hapus cerita ${s.title}`}
                onEdit={() => openEdit(s)}
                onDelete={() => {
                  void (async () => {
                    if (!(await confirmDelete(s.title))) return;
                    try {
                      await api.adminDeleteStory(s.id);
                      onNotify("Cerita budaya dihapus.", "success");
                      await load();
                      await onRefreshPublicData();
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : "Gagal menghapus cerita budaya.", "error");
                    }
                  })();
                }}
              />
            </div>
          ))}
        </div>
      )}

      {modal !== "none" ? (
        <Modal title={modal === "create" ? "Tambah Cerita Budaya Baru" : `Edit: ${editing?.title}`} onClose={() => setModal("none")} wide>
          <form onSubmit={save} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Judul Budaya *</label>
                <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="mis. Ritual Mappalili & Bissu" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Kategori</label>
                <input type="text" value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls} />
              </div>
              <DistrictSelect label="Kecamatan Asal" value={region} onChange={setRegion} />
              <div>
                <label className={labelCls}>Tanggal Terbit</label>
                <input type="date" value={publishedAt} onChange={(e) => setPublishedAt(e.target.value)} className={inputCls} />
              </div>
            </div>
            <div>
              <label className={labelCls}>Cerita Sejarah *</label>
              <textarea required rows={6} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Tuliskan sejarah / cerita lengkap..." className={areaCls} />
            </div>
            <div>
              <label className={labelCls}>Makna & Filosofi</label>
              <textarea rows={3} value={meaning} onChange={(e) => setMeaning(e.target.value)} placeholder="Makna dan pelajaran yang terkandung..." className={areaCls} />
            </div>
            <div>
              <label className={labelCls}>Ringkasan Singkat (Excerpt)</label>
              <textarea rows={2} value={excerpt} onChange={(e) => setExcerpt(e.target.value)} className={areaCls} />
            </div>
            <PhotoField label="Foto Budaya" value={imageUrl} onChange={setImageUrl} onNotify={onNotify} />
            <div>
              <label className={labelCls}>Penulis</label>
              <input type="text" value={author} onChange={(e) => setAuthor(e.target.value)} className={inputCls} />
            </div>
            <button type="submit" disabled={saving} className="min-h-[46px] w-full rounded-xl bg-[#064E3B] text-sm font-bold text-white hover:bg-[#047857] disabled:opacity-60">
              {saving ? "Menyimpan..." : "Simpan Cerita Budaya"}
            </button>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Events dengan tanggal mulai/selesai + badge status otomatis
// ---------------------------------------------------------------------------
export function AdminEventsSection({
  events,
  onRefreshPublicData,
  onNotify,
}: {
  events: RegionalEvent[];
  onRefreshPublicData: () => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error") => void;
}) {
  const [modal, setModal] = useState<"none" | "create" | "edit">("none");
  const [editing, setEditing] = useState<RegionalEvent | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Budaya & Tradisi");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [eventTime, setEventTime] = useState("");
  const [location, setLocation] = useState("");
  const [region, setRegion] = useState("Pangkajene");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditing(null); setTitle(""); setCategory("Budaya & Tradisi");
    setStartDate(""); setEndDate(""); setEventTime(""); setLocation("");
    setRegion("Pangkajene"); setDescription(""); setImageUrl("");
    setModal("create");
  };
  const openEdit = (ev: RegionalEvent) => {
    setEditing(ev); setTitle(ev.title); setCategory(ev.category);
    setStartDate(ev.start_date || ev.event_date || ""); setEndDate(ev.end_date || ev.start_date || ev.event_date || "");
    setEventTime(ev.event_time ?? ""); setLocation(ev.location); setRegion(ev.region);
    setDescription(ev.description); setImageUrl(ev.image_url);
    setModal("edit");
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        title, category, startDate, endDate, eventTime,
        eventDate: startDate,
        location, region, description,
        imageUrl: imageUrl || undefined,
        isDemo: false,
      };
      if (modal === "create") {
        await api.adminCreateEvent(payload as never);
        onNotify("Event baru berhasil ditambahkan.", "success");
      } else if (editing) {
        await api.adminUpdateEvent(editing.id, payload as never);
        onNotify("Data event berhasil diperbarui.", "success");
      }
      setModal("none");
      await onRefreshPublicData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menyimpan event.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[#172B25]"><Calendar className="h-4 w-4 text-[#075B43]" /> Events & Agenda Pangkep</h2>
          <p className="text-xs text-[#64748B]">Badge status (Akan Datang / Sedang Berlangsung / Selesai) otomatis mengikuti tanggal mulai & selesai.</p>
        </div>
        <button type="button" onClick={openCreate} className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#075B43] px-4 text-xs font-bold text-white hover:bg-[#054533]">
          <Plus className="h-4 w-4" /> Tambah Event Baru
        </button>
      </div>

      {events.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-[#64748B]">Belum ada event. Klik “Tambah Event Baru” untuk menambahkan.</div>
      ) : (
        <div className="space-y-3">
          {events.map((ev) => {
            const st = eventStatusLabel(ev);
            return (
              <div key={ev.id} className="flex flex-col gap-3 rounded-2xl border border-[#172B25]/8 bg-white p-4 sm:flex-row sm:items-center">
                <img src={ev.image_url} alt={ev.title} className="h-20 w-full shrink-0 rounded-xl object-cover sm:w-28" onError={imageFallbackHandler("/src/assets/images/pangkep_marine_island_1797221897512.jpg")} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${st.cls}`}>{st.label}</span>
                    <span className="text-[11px] font-bold text-[#047857]">{ev.category}</span>
                  </div>
                  <h3 className="mt-1 truncate text-sm font-bold text-[#172B25]">{ev.title}</h3>
                  <p className="text-xs text-[#64748B]">
                    {ev.start_date || ev.event_date}{ev.end_date && ev.end_date !== ev.start_date ? ` s/d ${ev.end_date}` : ""}
                    {ev.event_time ? ` · ${ev.event_time}` : ""} · {ev.location} (Kec. {ev.region})
                  </p>
                </div>
                <ActionButtons
                  editLabel={`Edit event ${ev.title}`}
                  deleteLabel={`Hapus event ${ev.title}`}
                  onEdit={() => openEdit(ev)}
                  onDelete={() => {
                    void (async () => {
                      if (!(await confirmDelete(ev.title))) return;
                      try {
                        await api.adminDeleteEvent(ev.id);
                        onNotify("Event dihapus.", "success");
                        await onRefreshPublicData();
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : "Gagal menghapus event.", "error");
                      }
                    })();
                  }}
                />
              </div>
            );
          })}
        </div>
      )}

      {modal !== "none" ? (
        <Modal title={modal === "create" ? "Tambah Event / Festival Baru" : `Edit: ${editing?.title}`} onClose={() => setModal("none")} wide>
          <form onSubmit={save} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Nama Acara *</label>
                <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Kategori</label>
                <input type="text" value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Tanggal Mulai *</label>
                <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Tanggal Selesai</label>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Jam Acara</label>
                <input type="text" value={eventTime} onChange={(e) => setEventTime(e.target.value)} placeholder="mis. 08.00 – 17.00 WITA" className={inputCls} />
              </div>
              <DistrictSelect label="Lokasi Kecamatan" value={region} onChange={setRegion} />
            </div>
            <div>
              <label className={labelCls}>Lokasi Detail *</label>
              <input type="text" required value={location} onChange={(e) => setLocation(e.target.value)} placeholder="mis. Alun-Alun Taman Musafir Pangkajene" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Deskripsi Acara</label>
              <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} className={areaCls} />
            </div>
            <PhotoField label="Poster / Foto Event" value={imageUrl} onChange={setImageUrl} onNotify={onNotify} />
            <button type="submit" disabled={saving} className="min-h-[46px] w-full rounded-xl bg-[#064E3B] text-sm font-bold text-white hover:bg-[#047857] disabled:opacity-60">
              {saving ? "Menyimpan..." : "Simpan Event"}
            </button>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. UMKM full CRUD + produk + QRIS + desa wilayah.id
// ---------------------------------------------------------------------------
interface ProductDraft {
  name: string;
  price: string;
  unit: string;
  description: string;
  imageUrl: string;
  isAvailable: boolean;
}

export function AdminUmkmSection({
  onRefreshPublicData,
  onNotify,
  places: placesProp,
}: {
  onRefreshPublicData: () => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error") => void;
  places?: Place[];
}) {
  const [partners, setPartners] = useState<Array<UmkmProfile & { owner_email?: string; product_count?: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<"none" | "create" | "edit">("none");
  const [editing, setEditing] = useState<UmkmProfile | null>(null);
  const [businessName, setBusinessName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [category, setCategory] = useState("Produk UMKM");
  const [region, setRegion] = useState("Pangkajene");
  const [village, setVillage] = useState("");
  const [villages, setVillages] = useState<Array<{ code: string; name: string }>>([]);
  const [paymentMethod, setPaymentMethod] = useState<"qris" | "bayar_nanti">("bayar_nanti");
  const [qrisImage, setQrisImage] = useState("");
  const [status, setStatus] = useState("approved");
  const [products, setProducts] = useState<ProductDraft[]>([]);
  const [placeId, setPlaceId] = useState<string>("");
  const [places, setPlaces] = useState<Place[]>(placesProp ?? []);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusBusy, setStatusBusy] = useState<number | null>(null);

  const load = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await api.getAdminUmkmPartners();
      setPartners((res.partners ?? []) as never);
      setLoadError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat mitra UMKM.";
      setLoadError(msg);
      onNotify(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(true);
    // Muat ulang otomatis berkala agar pendaftar baru langsung terlihat di admin.
    const timer = window.setInterval(() => { void load(); }, 20000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (placesProp && placesProp.length > 0) {
      setPlaces(placesProp);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await api.getPlaces({});
        if (!cancelled) setPlaces(res.places ?? []);
      } catch {
        // ignore
      }
    })();
    return () => { cancelled = true; };
  }, [placesProp]);

  const setPartnerStatus = async (
    partner: UmkmProfile,
    nextStatus: "approved" | "inactive"
  ) => {
    setStatusBusy(partner.id);
    try {
      await api.updateUmkmStatus(partner.id, nextStatus);
      onNotify(
        nextStatus === "approved"
          ? `${partner.business_name} diverifikasi dan tampil di katalog publik.`
          : `${partner.business_name} dinonaktifkan.`,
        "success"
      );
      await load();
      if (nextStatus === "approved") await onRefreshPublicData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal mengubah status toko.", "error");
    } finally {
      setStatusBusy(null);
    }
  };

  // Load villages for selected district (wilayah.id 73.10)
  useEffect(() => {
    const code = DISTRICT_NAME_TO_CODE[region];
    if (!code) { setVillages([]); return; }
    let cancelled = false;
    (async () => {
      try {
        const res = await api.getWilayahVillages(code);
        if (!cancelled) {
          const list = (res.data ?? []).map((v) => ({ code: v.code, name: v.name }));
          setVillages(list.length ? list : fallbackVillages(code).map((v) => ({ code: v.code, name: v.name })));
        }
      } catch {
        if (!cancelled) setVillages(fallbackVillages(code).map((v) => ({ code: v.code, name: v.name })));
      }
    })();
    return () => { cancelled = true; };
  }, [region]);

  const openCreate = () => {
    setEditing(null); setBusinessName(""); setOwnerName(""); setWhatsapp("");
    setCategory("Produk UMKM"); setRegion("Pangkajene"); setVillage("");
    setPaymentMethod("bayar_nanti"); setQrisImage(""); setStatus("approved"); setPlaceId("");
    setProducts([{ name: "", price: "", unit: "porsi", description: "", imageUrl: "", isAvailable: true }]);
    setModal("create");
  };

  const openEdit = (p: UmkmProfile & { owner_email?: string }) => {
    setEditing(p); setBusinessName(p.business_name); setOwnerName(p.owner_name);
    setWhatsapp(p.whatsapp); setCategory(p.category); setRegion(p.region);
    setVillage(p.village ?? ""); setPaymentMethod(p.payment_method === "qris" ? "qris" : "bayar_nanti");
    setQrisImage(p.qris_image_url ?? ""); setStatus(p.status);
    setPlaceId(p.place_id ? String(p.place_id) : "");
    setProducts([{ name: "", price: "", unit: "porsi", description: "", imageUrl: "", isAvailable: true }]);
    setModal("edit");
    // Load existing products via public store endpoint if available
    void (async () => {
      try {
        const res = await api.getUmkmStore(p.id);
        if (res?.store?.products?.length) {
          setProducts(res.store.products.map((pr) => ({
            name: pr.name, price: String(pr.price ?? ""), unit: pr.unit || "porsi",
            description: pr.description ?? "", imageUrl: pr.image_url ?? "",
            isAvailable: pr.is_available !== 0,
          })));
        }
      } catch { /* keep blank draft row */ }
    })();
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanProducts = products
        .filter((p) => p.name.trim())
        .map((p) => ({
          name: p.name.trim(), price: Number(p.price) || 0, unit: p.unit || "porsi",
          description: p.description, imageUrl: p.imageUrl || undefined, isAvailable: p.isAvailable,
        }));
      if (modal === "create") {
        await api.adminCreateUmkm({
          businessName, ownerName, whatsapp, category, region, village: village || undefined,
          paymentMethod, qrisImageUrl: paymentMethod === "qris" ? (qrisImage || undefined) : undefined,
          placeId: placeId ? Number(placeId) : null,
          products: cleanProducts.length ? cleanProducts : undefined,
        });
        onNotify("UMKM baru berhasil ditambahkan. Counter 135 + N bertambah otomatis.", "success");
      } else if (editing) {
        await api.adminUpdateUmkm(editing.id, {
          businessName, ownerName, whatsapp, category, region,
          village, paymentMethod,
          qrisImageUrl: paymentMethod === "qris" ? qrisImage : "",
          status, placeId: placeId ? Number(placeId) : null,
          products: cleanProducts,
        });
        onNotify("Data UMKM berhasil diperbarui. Counter diperbarui otomatis.", "success");
      }
      setModal("none");
      await load();
      await onRefreshPublicData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menyimpan UMKM.", "error");
    } finally {
      setSaving(false);
    }
  };

  const pendingPartners = partners.filter((p) => p.status === "pending");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#172B25]">Direktori 135+ UMKM &amp; Produk</h2>
          <p className="text-xs text-[#64748B]">Tambah, edit, dan hapus toko UMKM. Setiap perubahan langsung memperbarui counter di seluruh halaman.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load(true)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#172B25]/12 bg-white px-4 text-xs font-bold text-[#172B25] hover:bg-[#FAFAFC]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Muat Ulang
          </button>
          <button type="button" onClick={openCreate} className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#075B43] px-4 text-xs font-bold text-white hover:bg-[#054533]">
            <Plus className="h-4 w-4" /> Tambah UMKM Baru
          </button>
        </div>
      </div>

      {loadError && !loading && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
          <p className="font-bold">Daftar mitra gagal dimuat: {loadError}</p>
          <button
            type="button"
            onClick={() => void load(true)}
            className="mt-2 inline-flex min-h-[36px] items-center gap-2 rounded-full bg-[#075B43] px-4 font-bold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Coba Lagi
          </button>
        </div>
      )}

      {!loading && pendingPartners.length > 0 && (
        <div className="rounded-2xl border border-amber-300/70 bg-amber-50/70 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-amber-900">
                Verifikasi Mitra UMKM Baru ({pendingPartners.length})
              </h3>
              <p className="mt-1 text-xs text-amber-800/80">
                Pendaftar yang menunggu persetujuan. Klik Setujui agar toko langsung tampil di katalog publik.
              </p>
            </div>
          </div>
          <div className="mt-3 space-y-2">
            {pendingPartners.map((p) => (
              <div key={p.id} className="flex flex-col gap-3 rounded-xl border border-amber-300/60 bg-white p-4 sm:flex-row sm:items-center">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-sm font-extrabold text-amber-800">
                  {p.business_name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[#172B25]">{p.business_name}</p>
                  <p className="truncate text-xs text-[#64748B]">
                    {p.owner_name} · {p.category} · Kec. {p.region}{p.village ? ` · ${p.village}` : ""}
                  </p>
                  <p className="truncate text-[11px] text-[#64748B]">
                    WA {p.whatsapp}{p.owner_email ? ` · ${p.owner_email}` : ""} · Pembayaran: {p.payment_method === "qris" ? "QRIS" : "Bayar Nanti/COD"}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={statusBusy === p.id}
                    onClick={() => void setPartnerStatus(p, "approved")}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-60"
                  >
                    <Check className="h-3.5 w-3.5" /> {statusBusy === p.id ? "Memproses..." : "Setujui"}
                  </button>
                  <button
                    type="button"
                    disabled={statusBusy === p.id}
                    onClick={() => void setPartnerStatus(p, "inactive")}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-red-200 px-4 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-60"
                  >
                    <X className="h-3.5 w-3.5" /> Tolak
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#172B25]/8 bg-white p-8 text-xs font-semibold text-[#64748B]">
          <LoaderCircle className="h-4 w-4 animate-spin" /> Memuat UMKM...
        </div>
      ) : partners.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center text-sm text-[#64748B]">Belum ada UMKM terdaftar via admin. Klik “Tambah UMKM Baru”.</div>
      ) : (
        <div className="space-y-3">
          {partners.map((p) => (
            <div key={p.id} className="flex flex-col gap-3 rounded-2xl border border-[#172B25]/8 bg-white p-4 sm:flex-row sm:items-center">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EAF4EF] text-sm font-extrabold text-[#075B43]">
                {p.business_name.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-[#172B25]">{p.business_name}</p>
                <p className="truncate text-xs text-[#64748B]">
                  {p.owner_name} · WA {p.whatsapp} · Kec. {p.region}{p.village ? ` · ${p.village}` : ""} · {p.category}
                </p>
                <p className="text-[11px] text-[#64748B]">
                  Status: <span className="font-bold">{p.status}</span> · Pembayaran: {p.payment_method === "qris" ? "QRIS" : "Bayar Nanti/COD"}
                  {typeof p.product_count === "number" ? ` · ${p.product_count} produk` : ""}
                </p>
              </div>
              {p.status !== "approved" && (
                <button
                  type="button"
                  disabled={statusBusy === p.id}
                  onClick={() => void setPartnerStatus(p, "approved")}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-60"
                >
                  <Check className="h-3.5 w-3.5" /> Setujui
                </button>
              )}
              <ActionButtons
                editLabel={`Edit UMKM ${p.business_name}`}
                deleteLabel={`Hapus UMKM ${p.business_name}`}
                onEdit={() => openEdit(p)}
                onDelete={() => {
                  void (async () => {
                    if (!(await confirmDelete(p.business_name))) return;
                    try {
                      await api.adminDeleteUmkm(p.id);
                      onNotify("UMKM dihapus. Counter 135 + N berkurang otomatis.", "success");
                      await load();
                      await onRefreshPublicData();
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : "Gagal menghapus UMKM.", "error");
                    }
                  })();
                }}
              />
            </div>
          ))}
        </div>
      )}

      {modal !== "none" ? (
        <Modal title={modal === "create" ? "Tambah UMKM Baru" : `Edit: ${editing?.business_name}`} onClose={() => setModal("none")} wide>
          <form onSubmit={save} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Nama Usaha *</label>
                <input type="text" required value={businessName} onChange={(e) => setBusinessName(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Nama Pemilik</label>
                <input type="text" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Nomor WhatsApp Penjual *</label>
                <input type="tel" required value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="08xxxxxxxxxx" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Kategori</label>
                <input type="text" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="mis. Kuliner, Kerajinan" className={inputCls} />
              </div>
              <DistrictSelect label="Kecamatan (wilayah.id 73.10)" value={region} onChange={(v) => { setRegion(v); setVillage(""); }} />
              <div>
                <label className={labelCls}>Desa / Kelurahan</label>
                <select value={village} onChange={(e) => setVillage(e.target.value)} className={inputCls}>
                  <option value="">— Pilih desa/kelurahan —</option>
                  {villages.map((v) => (
                    <option key={v.code} value={v.name}>{v.name} ({v.code})</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Hubungkan ke Halaman Tempat (opsional)</label>
                <select value={placeId} onChange={(e) => setPlaceId(e.target.value)} className={inputCls}>
                  <option value="">— Tidak dihubungkan (toko belum tertaut) —</option>
                  {places.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.region})</option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-[#64748B]">
                  Pilih tempat agar pengunjung bisa klik “Buka Toko & Pesan” dan memesan produk.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#172B25]/8 bg-[#F8FAF9] p-4">
              <p className={labelCls}>Metode Pembayaran Toko</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("bayar_nanti")}
                  className={`min-h-[40px] rounded-xl px-4 text-xs font-bold ${paymentMethod === "bayar_nanti" ? "bg-[#075B43] text-white" : "border border-[#172B25]/12 bg-white"}`}
                >
                  Bayar Nanti / COD
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod("qris")}
                  className={`min-h-[40px] rounded-xl px-4 text-xs font-bold ${paymentMethod === "qris" ? "bg-[#075B43] text-white" : "border border-[#172B25]/12 bg-white"}`}
                >
                  QRIS Merchant Toko
                </button>
              </div>
              {paymentMethod === "qris" ? (
                <div className="mt-3">
                  <PhotoField label="Gambar QRIS Merchant Toko" value={qrisImage} onChange={setQrisImage} onNotify={onNotify} />
                </div>
              ) : null}
            </div>

            {modal === "edit" ? (
              <div>
                <label className={labelCls}>Status Toko</label>
                <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
                  <option value="approved">Aktif (Approved)</option>
                  <option value="pending">Menunggu (Pending)</option>
                  <option value="inactive">Nonaktif (Inactive)</option>
                </select>
              </div>
            ) : null}

            <div>
              <div className="flex items-center justify-between">
                <p className={labelCls}>Daftar Menu / Produk & Harga</p>
                <button
                  type="button"
                  onClick={() => setProducts((prev) => [...prev, { name: "", price: "", unit: "porsi", description: "", imageUrl: "", isAvailable: true }])}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#EAF4EF] px-3 text-xs font-bold text-[#075B43]"
                >
                  <Plus className="h-3.5 w-3.5" /> Tambah Produk
                </button>
              </div>
              <div className="mt-2 space-y-3">
                {products.map((prod, idx) => (
                  <div key={idx} className="rounded-2xl border border-[#172B25]/8 bg-white p-3">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div className="col-span-2">
                        <label className={labelCls}>Nama Produk</label>
                        <input type="text" value={prod.name} onChange={(e) => setProducts((prev) => prev.map((x, i) => i === idx ? { ...x, name: e.target.value } : x))} className={inputCls} />
                      </div>
                      <div>
                        <label className={labelCls}>Harga (Rp)</label>
                        <input type="number" min={0} value={prod.price} onChange={(e) => setProducts((prev) => prev.map((x, i) => i === idx ? { ...x, price: e.target.value } : x))} className={inputCls} />
                      </div>
                      <div>
                        <label className={labelCls}>Satuan</label>
                        <input type="text" value={prod.unit} onChange={(e) => setProducts((prev) => prev.map((x, i) => i === idx ? { ...x, unit: e.target.value } : x))} className={inputCls} />
                      </div>
                    </div>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
                      <input type="text" value={prod.description} onChange={(e) => setProducts((prev) => prev.map((x, i) => i === idx ? { ...x, description: e.target.value } : x))} placeholder="Deskripsi singkat produk (opsional)" className={inputCls} />
                      <div className="flex items-center gap-2">
                        <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#075B43]/25 bg-[#EAF4EF] px-3 text-xs font-bold text-[#075B43]">
                          <Upload className="h-3.5 w-3.5" /> Foto
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              try {
                                const url = await compressImageFile(f);
                                setProducts((prev) => prev.map((x, i) => i === idx ? { ...x, imageUrl: url } : x));
                                onNotify("Foto produk terkompresi (maks 1000px).", "success");
                              } catch (err) {
                                onNotify(err instanceof Error ? err.message : "Gagal mengompres foto produk.", "error");
                              }
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setProducts((prev) => prev.filter((_, i) => i !== idx))}
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-red-200 text-red-700 hover:bg-red-50"
                          aria-label={`Hapus produk baris ${idx + 1}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    {prod.imageUrl ? (
                      <img src={prod.imageUrl} alt={prod.name || "Produk"} className="mt-2 h-24 w-full rounded-xl object-cover" />
                    ) : null}
                  </div>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-[#64748B]">Produk hanya disimpan saat UMKM dibuat/di-edit. Kosongkan nama produk yang tidak dipakai.</p>
            </div>

            <button type="submit" disabled={saving} className="min-h-[46px] w-full rounded-xl bg-[#064E3B] text-sm font-bold text-white hover:bg-[#047857] disabled:opacity-60">
              {saving ? "Menyimpan..." : modal === "create" ? "Tambah UMKM & Produk" : "Simpan Perubahan UMKM"}
            </button>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Kecamatan / Hasil Bumi
// ---------------------------------------------------------------------------
export function AdminDistrictsSection({
  onRefreshPublicData,
  onNotify,
}: {
  onRefreshPublicData: () => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error") => void;
}) {
  const [overrides, setOverrides] = useState<DistrictOverrides>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [commoditiesText, setCommoditiesText] = useState("");
  const [summary, setSummary] = useState("");
  const [photo, setPhoto] = useState("");
  const [photoAlt, setPhotoAlt] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.getAdminDistrictOverrides();
        if (!cancelled) setOverrides(res.overrides ?? {});
      } catch {
        // keep empty
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const saveAll = async (next: DistrictOverrides) => {
    setSaving(true);
    try {
      await api.adminSaveDistrictOverrides(next);
      setOverrides(next);
      onNotify("Data kecamatan & hasil bumi disimpan. Perubahan langsung tampil di About Pangkep.", "success");
      await onRefreshPublicData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menyimpan data kecamatan.", "error");
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (code: string) => {
    const o = overrides[code];
    setEditingCode(code);
    setCommoditiesText((o?.commodities ?? []).join(", "));
    setSummary(o?.summary ?? "");
    setPhoto(o?.photo ?? "");
    setPhotoAlt(o?.photoAlt ?? "");
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCode) return;
    const next: DistrictOverrides = {
      ...overrides,
      [editingCode]: {
        commodities: commoditiesText.split(",").map((c) => c.trim()).filter(Boolean),
        summary: summary.trim(),
        photo: photo.trim(),
        photoAlt: photoAlt.trim(),
      },
    };
    setEditingCode(null);
    await saveAll(next);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#172B25]/8 bg-white p-8 text-xs font-semibold text-[#64748B]">
        <LoaderCircle className="h-4 w-4 animate-spin" /> Memuat data kecamatan...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-base font-bold text-[#172B25]"><MapPin className="h-4 w-4 text-[#075B43]" /> Data Kecamatan / Hasil Bumi</h2>
        <p className="text-xs text-[#64748B]">Edit komoditas hasil bumi, ringkasan, dan foto ikon per kecamatan yang tampil di halaman About Pangkep (kode 73.10).</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {DISTRICT_COORDS.map((c) => {
          const name = Object.entries(DISTRICT_NAME_TO_CODE).find(([, code]) => code === c.code)?.[0] ?? c.code;
          const o = overrides[c.code];
          return (
            <div key={c.code} className="overflow-hidden rounded-2xl border border-[#172B25]/8 bg-white">
              {o?.photo ? (
                <img src={o.photo} alt={o.photoAlt || name} className="h-28 w-full object-cover" onError={imageFallbackHandler("/src/assets/images/pangkep_marine_island_1797221897512.jpg")} />
              ) : (
                <div className="flex h-28 items-center justify-center bg-[#EAF4EF] text-xs font-bold text-[#075B43]">Foto bawaan</div>
              )}
              <div className="p-4">
                <p className="font-mono text-[11px] text-[#64748B]">{c.code}</p>
                <h3 className="text-sm font-bold text-[#172B25]">{name}</h3>
                {o?.commodities?.length ? (
                  <p className="mt-1 line-clamp-2 text-xs text-[#64748B]">{o.commodities.join(" · ")}</p>
                ) : (
                  <p className="mt-1 text-xs text-[#94A3B8]">Komoditas bawaan (belum diubah admin)</p>
                )}
                <button
                  type="button"
                  onClick={() => openEdit(c.code)}
                  className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#075B43]/25 bg-[#EAF4EF] px-3.5 text-xs font-bold text-[#075B43]"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Edit Kecamatan
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {editingCode ? (
        <Modal title={`Edit Kecamatan ${editingCode}`} onClose={() => setEditingCode(null)} wide>
          <form onSubmit={saveEdit} className="space-y-4">
            <div>
              <label className={labelCls}>Komoditas Hasil Bumi (pisahkan dengan koma)</label>
              <textarea rows={3} value={commoditiesText} onChange={(e) => setCommoditiesText(e.target.value)} placeholder="mis. Padi sawah, Ikan bandeng, Jeruk Pamelo" className={areaCls} />
            </div>
            <div>
              <label className={labelCls}>Ringkasan Singkat Kecamatan</label>
              <textarea rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} className={areaCls} />
            </div>
            <PhotoField label="Foto Ikon Kecamatan" value={photo} onChange={setPhoto} onNotify={onNotify} />
            <div>
              <label className={labelCls}>Teks Alternatif Foto</label>
              <input type="text" value={photoAlt} onChange={(e) => setPhotoAlt(e.target.value)} className={inputCls} />
            </div>
            <button type="submit" disabled={saving} className="min-h-[46px] w-full rounded-xl bg-[#064E3B] text-sm font-bold text-white hover:bg-[#047857] disabled:opacity-60">
              {saving ? "Menyimpan..." : "Simpan Data Kecamatan"}
            </button>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. Backup & Reset
// ---------------------------------------------------------------------------

function AdminDefaultWhatsappField({
  onRefreshPublicData,
  onNotify,
}: {
  onRefreshPublicData: () => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error") => void;
}) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getAdminSiteSettings()
      .then((res) => {
        if (active) setValue(res.settings["site_default_whatsapp"] || "");
      })
      .catch(() => {
        // Nilai tetap bisa diisi manual; bootstrap publik tetap jadi sumber awal.
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async () => {
    const normalized = normalizeWaNumber(value);
    if (normalized && !isValidWaNumber(normalized)) {
      onNotify("Nomor WhatsApp Default / Demo tidak valid. Gunakan format 08xxx atau 628xxx.", "error");
      return;
    }
    setBusy(true);
    try {
      await api.adminSaveSiteSettings({ site_default_whatsapp: normalized });
      onNotify(
        normalized
          ? "Nomor WhatsApp Default / Demo tersimpan. Produk tanpa nomor penjual kini diarahkan ke nomor ini."
          : "Nomor WhatsApp Default / Demo dikosongkan.",
        "success"
      );
      await onRefreshPublicData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menyimpan nomor WhatsApp default.", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="block rounded-2xl border border-[#172B25]/8 bg-white p-5">
      <span className="flex items-center gap-2 text-sm font-bold text-[#172B25]">
        <MessageCircle className="h-4 w-4 text-[#075B43]" /> Nomor WhatsApp Default / Demo
      </span>
      <span className="mt-1 block text-xs leading-relaxed text-[#64748B]">
        Nomor ini dipakai otomatis saat pembeli menekan Kirim Pesanan ke WhatsApp Penjual
        tetapi produk tersebut belum memiliki nomor WhatsApp asli (data bawaan/seed).
        Isi dengan nomor WhatsApp pribadi Admin, format 628xxxxxxxxxx (08 juga diterima,
        spasi dan strip dihapus otomatis). Hapus isinya lalu Simpan untuk menonaktifkan.
      </span>
      <input
        type="tel"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => setValue(normalizeWaNumber(value))}
        placeholder="628xxxxxxxxxx"
        className={inputCls}
      />
      {value.trim() && (
        <span className="mt-1 block text-[11px] text-[#64748B]">
          Tersimpan sebagai {normalizeWaNumber(value) || "-"} · tujuan wa.me/{normalizeWaNumber(value) || "..."}
        </span>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => void handleSave()}
        className="mt-3 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#064E3B] px-4 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-60"
      >
        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />}
        Simpan Nomor Default
      </button>
    </div>
  );
}

export function AdminDataTools({
  onRefreshPublicData,
  onNotify,
}: {
  onRefreshPublicData: () => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error") => void;
}) {
  const [busy, setBusy] = useState<"export" | "reset" | "wa" | null>(null);
  const [resetText, setResetText] = useState("");

  const handleExport = async () => {
    setBusy("export");
    try {
      const data = await api.getAdminBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `explorepangkep-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify("Backup JSON berhasil diunduh.", "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal membuat backup.", "error");
    } finally {
      setBusy(null);
    }
  };

  const handleReset = async () => {
    if (resetText.trim() !== "RESET") {
      onNotify("Ketik RESET dengan huruf besar untuk mengonfirmasi reset.", "error");
      return;
    }
    if (!window.confirm("Yakin ingin mereset pengaturan hero & kecamatan ke data awal?\n\nData wisata, budaya, event, UMKM, dan jadwal kapal TIDAK dihapus.")) return;
    setBusy("reset");
    try {
      const res = await api.adminResetData(resetText.trim());
      onNotify(res.message, "success");
      setResetText("");
      await onRefreshPublicData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal mereset data.", "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <AdminDefaultWhatsappField onRefreshPublicData={onRefreshPublicData} onNotify={onNotify} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#172B25]/8 bg-white p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-[#172B25]"><Download className="h-4 w-4 text-[#075B43]" /> Export / Backup Data JSON</h3>
        <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
          Unduh seluruh data (wisata, budaya, event, UMKM, produk, jadwal kapal, kategori, dan pengaturan) sebagai file JSON agar aman dipindahkan kapan saja.
        </p>
        <button
          type="button"
          disabled={busy === "export"}
          onClick={() => void handleExport()}
          className="mt-3 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#064E3B] px-4 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-60"
        >
          {busy === "export" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          Download Backup JSON
        </button>
      </div>

      <div className="rounded-2xl border border-red-200 bg-red-50/50 p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-red-800"><RotateCcw className="h-4 w-4" /> Reset ke Data Awal</h3>
        <p className="mt-1 text-xs leading-relaxed text-red-700">
          Mengembalikan pengaturan hero & banner serta data kecamatan ke bawaan. Data wisata, budaya, event, UMKM, dan jadwal kapal tetap tersimpan.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={resetText}
            onChange={(e) => setResetText(e.target.value)}
            placeholder="Ketik RESET"
            className="h-11 min-w-[160px] flex-1 rounded-xl border border-red-200 bg-white px-3.5 text-sm"
          />
        <button
          type="button"
          disabled={busy === "reset"}
          onClick={() => void handleReset()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60"
        >
          {busy === "reset" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
          Reset Data Awal
        </button>
        </div>
      </div>
      </div>
    </div>
  );
}

export { Modal as AdminModal, PhotoField as AdminPhotoField, ActionButtons as AdminActionButtons, inputCls as adminInputCls, areaCls as adminAreaCls, labelCls as adminLabelCls, DistrictSelect as AdminDistrictSelect };
export type { Contribution, Review, ShipSchedule, ShipScheduleInput, Category, Place };
