import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Images,
  MapPin,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { api } from "../api";
import type { GalleryPhoto, Place, UserProfile } from "../types";

interface GalleryViewProps {
  places: Place[];
  regions: string[];
  user: UserProfile | null;
  onRequireAuth: () => void;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("File harus berupa gambar (JPG, PNG, WEBP, atau GIF)."));
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      reject(new Error("Ukuran file gambar maksimal 15 MB."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.onload = () => {
      const raw = String(reader.result || "");
      const img = new Image();
      img.onerror = () => reject(new Error("Format gambar tidak didukung."));
      img.onload = () => {
        try {
          const maxDim = 1600;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(raw);
            return;
          }
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", 0.82));
        } catch {
          resolve(raw);
        }
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

interface UploadPhotoModalProps {
  places: Place[];
  regions: string[];
  onClose: () => void;
  onUploaded: (photo: GalleryPhoto) => void;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

function UploadPhotoModal({
  places,
  regions,
  onClose,
  onUploaded,
  onNotify,
}: UploadPhotoModalProps) {
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [region, setRegion] = useState(regions[0] || "Pangkajene");
  const [placeId, setPlaceId] = useState("");
  const [preview, setPreview] = useState<string>("");
  const [fileName, setFileName] = useState("");
  const [processing, setProcessing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessing(true);
    try {
      const dataUrl = await compressImageFile(file);
      setPreview(dataUrl);
      setFileName(file.name);
      if (!title.trim()) {
        const base = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
        if (base.trim().length >= 3) setTitle(base.trim().slice(0, 100));
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal memproses gambar.", "error");
    } finally {
      setProcessing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview) {
      onNotify("Pilih file gambar terlebih dahulu.", "error");
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.uploadGalleryPhoto({
        title,
        caption: caption.trim() || undefined,
        region,
        placeId: placeId ? Number(placeId) : null,
        imageDataUrl: preview,
      });
      onNotify(res.message, "success");
      onUploaded(res.photo);
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal mengunggah foto.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#172B25]/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Tambah foto ke galeri"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-[#172B25] sm:text-xl">
              Bagikan Keindahan Pangkep
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Unggah foto destinasi, kuliner, atau UMKM favorit Anda. Foto langsung tampil di galeri.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#172B25]/10 text-[#172B25] hover:bg-[#F5F5F0]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="text-xs font-bold text-[#172B25]">File Gambar *</label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="sr-only"
              onChange={handleFileChange}
            />
            {preview ? (
              <div className="relative mt-1.5 overflow-hidden rounded-2xl border border-[#172B25]/10 bg-[#F5F5F0]">
                <img
                  src={preview}
                  alt="Pratinjau foto"
                  className="max-h-64 w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute right-2 bottom-2 inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white/95 px-3 text-xs font-bold text-[#172B25] shadow-md hover:bg-white"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Ganti Foto
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={processing}
                className="mt-1.5 flex min-h-[120px] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#172B25]/15 bg-[#F8FAF9] px-4 py-6 text-center text-[#64748B] transition-colors hover:border-[#047857] hover:bg-[#EAF4EF] hover:text-[#075B43] disabled:opacity-60"
              >
                <ImagePlus className="h-7 w-7" />
                <span className="text-sm font-semibold text-[#172B25]">
                  {processing ? "Memproses gambar..." : "Ketuk untuk pilih foto"}
                </span>
                <span className="text-xs">JPG, PNG, WEBP, atau GIF · maks. 15 MB</span>
              </button>
            )}
            {fileName && (
              <p className="mt-1.5 truncate text-[11px] text-[#64748B]">{fileName}</p>
            )}
          </div>

          <div>
            <label className="text-xs font-bold text-[#172B25]">Judul Foto *</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Senja di Pulau Camba-Cambang"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#047857] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-[#172B25]">Kecamatan / Wilayah</label>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
              >
                {(regions.length > 0 ? regions : ["Pangkajene", "Balocci", "Mandalle"]).map(
                  (r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  )
                )}
                <option value="Pangkep">Pangkep (umum)</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-[#172B25]">Tempat Terkait (Opsional)</label>
              <select
                value={placeId}
                onChange={(e) => setPlaceId(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
              >
                <option value="">Tidak dikaitkan ke tempat</option>
                {places.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-[#172B25]">Cerita Singkat (Opsional)</label>
            <textarea
              rows={3}
              maxLength={600}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Ceritakan momen atau keunikan yang Anda lihat di foto ini..."
              className="mt-1.5 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] p-3.5 text-sm focus:border-[#047857] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-2 border-t border-[#172B25]/8 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-[#172B25]/12 px-5 text-sm font-bold text-[#172B25] hover:bg-[#F5F5F0]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || processing || !preview || title.trim().length < 3}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#075B43] px-6 text-sm font-bold text-white hover:bg-[#054533] disabled:opacity-60"
            >
              <Upload className="h-4 w-4" />
              <span>{submitting ? "Mengunggah..." : "Unggah ke Galeri"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function GalleryView({
  places,
  regions,
  user,
  onRequireAuth,
  onNotify,
}: GalleryViewProps) {
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [regionFilter, setRegionFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [showUpload, setShowUpload] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadGallery = useCallback(async () => {
    try {
      setLoadError(null);
      const res = await api.getGallery();
      setPhotos(res.photos);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Gagal memuat galeri.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGallery();
  }, [loadGallery]);

  const regionOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of photos) set.add(p.region);
    return Array.from(set).sort();
  }, [photos]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return photos.filter((p) => {
      if (regionFilter !== "all" && p.region !== regionFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.caption.toLowerCase().includes(q) ||
        p.uploader_name.toLowerCase().includes(q) ||
        p.region.toLowerCase().includes(q) ||
        (p.place_name || "").toLowerCase().includes(q)
      );
    });
  }, [photos, regionFilter, search]);

  const lightboxPhoto = activeIndex !== null ? filtered[activeIndex] : null;

  const closeLightbox = useCallback(() => setActiveIndex(null), []);

  useEffect(() => {
    if (activeIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveIndex(null);
      if (e.key === "ArrowRight") {
        setActiveIndex((idx) =>
          idx === null || filtered.length === 0 ? idx : (idx + 1) % filtered.length
        );
      }
      if (e.key === "ArrowLeft") {
        setActiveIndex((idx) =>
          idx === null || filtered.length === 0
            ? idx
            : (idx - 1 + filtered.length) % filtered.length
        );
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeIndex, filtered.length]);

  const canDelete = (photo: GalleryPhoto) =>
    Boolean(user && (user.id === photo.user_id || user.role === "admin"));

  const handleDelete = async (photo: GalleryPhoto) => {
    if (!canDelete(photo)) return;
    if (!window.confirm(`Hapus foto "${photo.title}" dari galeri?`)) return;
    setDeletingId(photo.id);
    try {
      const res = await api.deleteGalleryPhoto(photo.id);
      setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
      setActiveIndex(null);
      onNotify(res.message, "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menghapus foto.", "error");
    } finally {
      setDeletingId(null);
    }
  };

  const handleOpenUpload = () => {
    if (!user) {
      onNotify("Masuk terlebih dahulu untuk menambahkan foto ke galeri.", "error");
      onRequireAuth();
      return;
    }
    setShowUpload(true);
  };

  return (
    <div className="space-y-7 pb-12">
      {/* Header */}
      <section className="overflow-hidden rounded-3xl border border-[#172B25]/8 bg-gradient-to-br from-[#EAF4EF] via-white to-[#F5F5F0] p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#075B43]">
              <Camera className="h-3.5 w-3.5" />
              Galeri Keindahan Pangkep
            </span>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#172B25] sm:text-3xl">
              Jelajahi Pangkep Lewat Mata Komunitas
            </h1>
            <p className="mt-2 text-sm text-[#64748B]">
              Kumpulan foto karst Rammang-Rammang, pulau-pulau Spermonde, kuliner khas, dan UMKM
              lokal. Ikut bagikan momen terbaik Anda dari Kabupaten Pangkep.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenUpload}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#075B43] px-5 text-sm font-bold text-white transition-colors hover:bg-[#054533]"
          >
            <ImagePlus className="h-4 w-4" />
            <span>{user ? "Tambah Foto" : "Masuk untuk Unggah"}</span>
          </button>
        </div>
      </section>

      {/* Filters */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setRegionFilter("all")}
            className={`min-h-[36px] rounded-full border px-4 text-xs font-bold transition-colors ${
              regionFilter === "all"
                ? "border-[#075B43] bg-[#075B43] text-white"
                : "border-[#172B25]/12 bg-white text-[#172B25] hover:bg-[#EAF4EF]"
            }`}
          >
            Semua ({photos.length})
          </button>
          {regionOptions.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRegionFilter(r)}
              className={`min-h-[36px] rounded-full border px-4 text-xs font-bold transition-colors ${
                regionFilter === r
                  ? "border-[#075B43] bg-[#075B43] text-white"
                  : "border-[#172B25]/12 bg-white text-[#172B25] hover:bg-[#EAF4EF]"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari foto, tempat, wilayah..."
            aria-label="Cari di galeri"
            className="h-11 w-full rounded-xl border border-[#172B25]/12 bg-white pr-3 pl-9 text-sm focus:border-[#047857] focus:outline-none"
          />
        </div>
      </section>

      {/* Content */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-56 animate-pulse rounded-2xl border border-[#172B25]/8 bg-white"
            />
          ))}
        </div>
      ) : loadError ? (
        <div className="rounded-3xl border border-red-200 bg-white p-10 text-center">
          <p className="text-sm font-bold text-[#172B25]">{loadError}</p>
          <button
            type="button"
            onClick={loadGallery}
            className="mt-4 min-h-[44px] rounded-xl bg-[#064E3B] px-5 text-sm font-semibold text-white"
          >
            Coba Lagi
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-[#172B25]/15 bg-white p-12 text-center">
          <Images className="h-10 w-10 text-[#075B43]" />
          <p className="text-base font-bold text-[#172B25]">Belum ada foto di sini</p>
          <p className="max-w-sm text-sm text-[#64748B]">
            {photos.length === 0
              ? "Jadilah yang pertama membagikan keindahan Pangkep ke galeri."
              : "Coba ubah filter wilayah atau kata kunci pencarian."}
          </p>
          <button
            type="button"
            onClick={handleOpenUpload}
            className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#075B43] px-5 text-sm font-bold text-white hover:bg-[#054533]"
          >
            <ImagePlus className="h-4 w-4" />
            <span>Tambah Foto</span>
          </button>
        </div>
      ) : (
        <div className="columns-1 gap-4 sm:columns-2 lg:columns-3">
          {filtered.map((photo, idx) => (
            <figure
              key={photo.id}
              className="group relative mb-4 break-inside-avoid overflow-hidden rounded-2xl border border-[#172B25]/8 bg-white shadow-sm transition-shadow hover:shadow-lg"
            >
              <button
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`Perbesar foto ${photo.title}`}
                className="block w-full cursor-zoom-in focus:outline-none"
              >
                <img
                  src={photo.image_url}
                  alt={photo.title}
                  loading="lazy"
                  className="w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </button>
              <figcaption className="space-y-1.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#172B25]">{photo.title}</h3>
                  {canDelete(photo) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(photo);
                      }}
                      disabled={deletingId === photo.id}
                      aria-label={`Hapus foto ${photo.title}`}
                      title="Hapus foto"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#172B25]/10 text-[#64748B] transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {photo.caption && (
                  <p className="line-clamp-2 text-xs leading-relaxed text-[#64748B]">
                    {photo.caption}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] text-[#64748B]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-[#075B43]" />
                    {photo.region}
                  </span>
                  <span>oleh {photo.uploader_name}</span>
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {/* Lightbox */}
      {lightboxPhoto && activeIndex !== null && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-[#0F1F1A]/95 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={lightboxPhoto.title}
          onClick={closeLightbox}
        >
          <div className="flex items-center justify-between gap-2 px-4 py-3 text-white sm:px-6">
            <span className="text-xs font-semibold text-white/70">
              {activeIndex + 1} / {filtered.length}
            </span>
            <div className="flex items-center gap-2">
              {canDelete(lightboxPhoto) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(lightboxPhoto);
                  }}
                  disabled={deletingId === lightboxPhoto.id}
                  aria-label="Hapus foto"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-red-600 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closeLightbox();
                }}
                aria-label="Tutup"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div
            className="relative flex min-h-0 flex-1 items-center justify-center px-2 sm:px-14"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() =>
                setActiveIndex(
                  (activeIndex - 1 + filtered.length) % filtered.length
                )
              }
              aria-label="Foto sebelumnya"
              className="absolute left-2 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/25 sm:left-4 sm:h-12 sm:w-12"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <img
              src={lightboxPhoto.image_url}
              alt={lightboxPhoto.title}
              className="max-h-full max-w-full rounded-xl object-contain shadow-2xl"
            />
            <button
              type="button"
              onClick={() => setActiveIndex((activeIndex + 1) % filtered.length)}
              aria-label="Foto berikutnya"
              className="absolute right-2 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/25 sm:right-4 sm:h-12 sm:w-12"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          <div
            className="mx-auto w-full max-w-3xl px-4 py-4 text-white sm:px-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-bold sm:text-lg">{lightboxPhoto.title}</h2>
            {lightboxPhoto.caption && (
              <p className="mt-1 text-sm text-white/80">{lightboxPhoto.caption}</p>
            )}
            <p className="mt-2 text-xs text-white/60">
              oleh {lightboxPhoto.uploader_name} · {lightboxPhoto.region}
              {lightboxPhoto.place_name ? ` · ${lightboxPhoto.place_name}` : ""}
            </p>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {showUpload && (
        <UploadPhotoModal
          places={places}
          regions={regions}
          onClose={() => setShowUpload(false)}
          onUploaded={(photo) => setPhotos((prev) => [photo, ...prev])}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
