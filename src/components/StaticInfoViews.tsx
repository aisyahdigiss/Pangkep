import { useState } from "react";
import { Compass, Download, Heart, HelpCircle, Info, ShieldCheck } from "lucide-react";
import type { AppPage, Place, SavedItinerary } from "../types";
import { PlaceCard } from "./PlaceCard";

export function FavoritesView({
  places,
  favoriteIds,
  savedItineraries,
  onToggleFavorite,
  onSelectPlace,
  onNavigate,
}: {
  places: Place[];
  favoriteIds: number[];
  savedItineraries: SavedItinerary[];
  onToggleFavorite: (id: number) => void;
  onSelectPlace: (place: Place) => void;
  onNavigate: (page: AppPage) => void;
}) {
  const [tab, setTab] = useState<"all" | "destination" | "culinary" | "umkm">("all");
  const favPlaces = places.filter((p) => favoriteIds.includes(p.id));
  const shown = tab === "all" ? favPlaces : favPlaces.filter((p) => p.kind === tab);

  return (
    <div className="space-y-8 pb-12">
      <div>
        <span className="text-xs font-semibold text-[#075B43]">Koleksi Pribadi</span>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#172B25] md:text-3xl">
          Tempat Favorit &amp; Riwayat Perjalanan
        </h1>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: "all", label: `Semua (${favPlaces.length})` },
          { id: "destination", label: "Wisata" },
          { id: "culinary", label: "Kuliner" },
          { id: "umkm", label: "UMKM" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as "all" | "destination" | "culinary" | "umkm")}
            className={`min-h-[40px] rounded-xl px-4 text-xs font-semibold ${
              tab === t.id
                ? "bg-[#075B43] text-white"
                : "border border-[#172B25]/10 bg-white text-[#64748B]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="rounded-3xl border border-[#172B25]/8 bg-white p-12 text-center">
          <Heart className="mx-auto h-10 w-10 text-[#075B43]" />
          <h2 className="mt-3 text-lg font-bold text-[#172B25]">Belum ada tempat tersimpan</h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Jelajahi destinasi alam, pulau, kuliner, atau UMKM Pangkep lalu simpan ke favorit Anda.
          </p>
          <button
            type="button"
            onClick={() => onNavigate("explore")}
            className="mt-5 min-h-[44px] rounded-xl bg-[#075B43] px-5 text-sm font-semibold text-white"
          >
            Jelajahi Pangkep
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {shown.map((p) => (
            <PlaceCard
              key={p.id}
              place={p}
              isFavorite={true}
              onToggleFavorite={onToggleFavorite}
              onSelect={onSelectPlace}
            />
          ))}
        </div>
      )}

      {savedItineraries.length > 0 && (
        <section className="space-y-3 border-t border-[#172B25]/8 pt-6">
          <h2 className="text-lg font-bold text-[#172B25]">Riwayat &amp; Itinerary Tersimpan</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {savedItineraries.map((it) => (
              <div
                key={it.id}
                className="flex items-center justify-between rounded-2xl border border-[#172B25]/8 bg-white p-4"
              >
                <div>
                  <p className="text-sm font-bold text-[#172B25]">{it.title}</p>
                  <p className="text-xs text-[#64748B] tabular-nums">
                    {it.start_date ? `Mulai ${it.start_date} · ` : ""}
                    {it.duration_days} Hari · Kode {it.share_code}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("itinerary")}
                  className="min-h-[40px] rounded-xl bg-[#EAF4EF] px-3.5 py-2 text-xs font-semibold text-[#075B43]"
                >
                  Buka
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function AboutView({ onNavigate }: { onNavigate: (page: AppPage) => void }) {
  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-12">
      <div className="rounded-3xl bg-[#075B43] p-8 text-white">
        <span className="text-xs font-semibold text-[#EAF4EF]">Tentang Aplikasi</span>
        <h1 className="mt-2 text-3xl font-extrabold">ExplorePangkep</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#EAF4EF]/90">
          Discover Pangkep, Plan Your Journey — platform digital pariwisata dan penggerak ekonomi lokal Kabupaten Pangkajene dan Kepulauan, Sulawesi Selatan.
        </p>
      </div>

      <div className="space-y-4 rounded-3xl border border-[#172B25]/8 bg-white p-6 md:p-8">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#075B43]" />
          <div>
            <h2 className="text-base font-bold text-[#172B25]">Misi Kami</h2>
            <p className="mt-1 text-sm leading-relaxed text-[#64748B]">
              Menghubungkan wisatawan dengan keindahan alam karst, kepulauan Spermonde, warisan geopark, kuliner khas seperti Sop Saudara dan kue Dange, serta pelaku UMKM lokal Pangkep melalui teknologi perencanaan perjalanan yang ramah digunakan.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3 border-t border-[#172B25]/6 pt-4">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#075B43]" />
          <div>
            <h2 className="text-base font-bold text-[#172B25]">Keakuratan Informasi Lokal</h2>
            <p className="mt-1 text-sm leading-relaxed text-[#64748B]">
              Informasi harga tiket, jam buka, dan agenda acara yang belum terverifikasi langsung oleh pengelola disajikan sebagai perkiraan. Rating dan ulasan yang ditampilkan berasal dari pengguna ExplorePangkep setelah proses moderasi admin.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate("contribute")}
            className="min-h-[44px] rounded-xl bg-[#075B43] px-5 text-sm font-semibold text-white hover:bg-[#054533]"
          >
            Ikut Berkontribusi Data Lokal
          </button>
          <a
            href="/api/download-source"
            download="ExplorePangkep-source.zip"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#075B43]/25 bg-[#EAF4EF] px-5 text-sm font-semibold text-[#075B43] hover:bg-[#D1FAE5]"
          >
            <Download className="h-4 w-4" />
            Unduh Source Code (.zip)
          </a>
        </div>
      </div>
    </div>
  );
}

export function HelpCenterView({ onNavigate }: { onNavigate: (page: AppPage) => void }) {
  const faqs = [
    {
      q: "Bagaimana cara kerja Smart Itinerary Planner?",
      a: "Pilih tanggal mulai, durasi (1–3 hari atau custom), minat perjalanan (termasuk Wisata Keluarga), budget, dan destinasi wajib. Sistem otomatis menyusun urutan kunjungan berdasarkan jarak geografis antarlokasi dan menyisipkan rincian kalkulator anggaran.",
    },
    {
      q: "Apakah informasi jam buka, event, dan harga tiket bersifat resmi?",
      a: "Sebagian data harga dan jam operasional bersifat perkiraan apabila belum terverifikasi langsung oleh pengelola setempat, sehingga wisatawan disarankan melakukan konfirmasi di lokasi.",
    },
    {
      q: "Bagaimana cara mendaftarkan UMKM atau wisata baru?",
      a: "Buka halaman Kontribusi Masyarakat, pilih jenis usulan (Daftarkan UMKM atau Usulkan Wisata), lalu lengkapi formulir. Tim admin akan meninjau sebelum dipublikasikan ke peta dan direktori.",
    },
    {
      q: "Bagaimana cara membagikan rencana perjalanan?",
      a: "Pada halaman Smart Itinerary, tekan tombol Simpan Rencana untuk mendapatkan kode berbagi unik (misalnya PKP-XXXXXX) yang dapat dibuka kembali kapan saja.",
    },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-12">
      <div>
        <span className="text-xs font-semibold text-[#075B43]">Pusat Bantuan</span>
        <h1 className="mt-1 text-2xl font-extrabold text-[#172B25] md:text-3xl">
          Pertanyaan yang Sering Diajukan
        </h1>
      </div>

      <div className="space-y-3">
        {faqs.map((item) => (
          <div
            key={item.q}
            className="rounded-2xl border border-[#172B25]/8 bg-white p-5"
          >
            <h2 className="flex items-start gap-2.5 text-base font-bold text-[#172B25]">
              <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#075B43]" />
              <span>{item.q}</span>
            </h2>
            <p className="mt-2 pl-7 text-sm leading-relaxed text-[#64748B]">{item.a}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#EAF4EF] p-5">
        <div className="flex items-center gap-3">
          <Compass className="h-6 w-6 text-[#075B43]" />
          <div>
            <p className="text-sm font-bold text-[#075B43]">Butuh rekomendasi cepat?</p>
            <p className="text-xs text-[#075B43]/80">Coba Smart Travel Assistant untuk tanya jawab langsung.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("assistant")}
          className="min-h-[42px] rounded-xl bg-[#075B43] px-4 text-xs font-bold text-white"
        >
          Buka Assistant
        </button>
      </div>
    </div>
  );
}
