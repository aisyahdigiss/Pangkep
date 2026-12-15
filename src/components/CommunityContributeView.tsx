import { useEffect, useState } from "react";
import { CheckCircle2, Clock, Send, ShieldCheck, XCircle } from "lucide-react";
import { api } from "../api";
import { DISTRICT_NAME_TO_CODE, PANGKEP_REGION_NAMES, fetchVillages, type Village } from "../lib/wilayah";
import { compressImageFile, imageFallbackHandler } from "../lib/imageCompress";
import type { Contribution, Place, UserProfile } from "../types";

interface CommunityContributeViewProps {
  places: Place[];
  regions: string[];
  user: UserProfile | null;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

export function CommunityContributeView({
  places,
  regions,
  user,
  onNotify,
}: CommunityContributeViewProps) {
  const [contributionType, setContributionType] = useState<
    "destination" | "umkm" | "photo" | "correction"
  >("umkm");
  const [submitterName, setSubmitterName] = useState(user?.name || "");
  const [placeId, setPlaceId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [categoryLabel, setCategoryLabel] = useState("Produk UMKM");
  const [region, setRegion] = useState(regions[0] || "Pangkajene");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [villages, setVillages] = useState<Village[]>([]);
  const [village, setVillage] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"qris" | "bayar_nanti">("bayar_nanti");
  const [qrisImageUrl, setQrisImageUrl] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [myContributions, setMyContributions] = useState<Contribution[]>([]);

  const loadMine = () => {
    if (!user) return;
    api
      .getMyContributions()
      .then((res) => setMyContributions(res.contributions))
      .catch(() => {});
  };

  useEffect(() => {
    let active = true;
    const code = DISTRICT_NAME_TO_CODE[region];
    setVillage("");
    if (!code) { setVillages([]); return; }
    fetchVillages(code).then((list) => { if (active) setVillages(list); }).catch(() => { if (active) setVillages([]); });
    return () => { active = false; };
  }, [region]);

  useEffect(() => {
    loadMine();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) return onNotify("Judul minimal 3 karakter.", "error");
    if (description.trim().length < 10) return onNotify("Deskripsi minimal 10 karakter.", "error");
    if (contributionType === "umkm" && paymentMethod === "qris" && !qrisImageUrl) return onNotify("Upload foto QRIS atau pilih Belum Punya QRIS.", "error");
    setSubmitting(true);
    try {
      const res = await api.submitContribution({
        submitterName: submitterName.trim() || undefined,
        contributionType,
        placeId: placeId ? Number(placeId) : null,
        title,
        categoryLabel,
        region,
        village: village || undefined,
        paymentMethod: contributionType === "umkm" ? paymentMethod : undefined,
        qrisImageUrl: contributionType === "umkm" && paymentMethod === "qris" ? qrisImageUrl || undefined : undefined,
        address: address.trim() || undefined,
        description,
        photoUrl: photoUrl.trim() || undefined,
        contactInfo: contactInfo.trim() || undefined,
      });
      onNotify(res.message, "success");
      setTitle("");
      setAddress("");
      setDescription("");
      setPhotoUrl("");
      setContactInfo("");
      loadMine();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Gagal mengirim kontribusi",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8 pb-12">
      <div className="space-y-2">
        <span className="text-xs font-semibold text-[#075B43]">
          Partisipasi Masyarakat Kabupaten Pangkep
        </span>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#172B25] md:text-3xl">
          Kontribusi Destinasi &amp; UMKM Lokal
        </h1>
        <p className="text-sm text-[#64748B]">
          Bantu mempromosikan potensi wisata tersembunyi, kuliner khas, dan produk UMKM Pangkep. Setiap usulan akan diverifikasi oleh tim admin sebelum dipublikasikan secara terbuka.
        </p>
      </div>

      {/* Type Tabs */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          { id: "umkm", label: "Daftarkan UMKM" },
          { id: "destination", label: "Usulkan Wisata" },
          { id: "photo", label: "Kirim Foto" },
          { id: "correction", label: "Lapor Koreksi Data" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setContributionType(
                t.id as "destination" | "umkm" | "photo" | "correction"
              );
              if (t.id === "umkm") setCategoryLabel("Produk UMKM");
              if (t.id === "destination") setCategoryLabel("Wisata Alam");
            }}
            className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
              contributionType === t.id
                ? "border-[#075B43] bg-[#075B43] text-white"
                : "border-[#172B25]/10 bg-white text-[#172B25] hover:bg-[#F5F5F0]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Submission Form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-3xl border border-[#172B25]/8 bg-white p-6 md:p-8"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {!user && (
            <div>
              <label className="text-xs font-bold text-[#172B25]">Nama Pengirim</label>
              <input
                type="text"
                value={submitterName}
                onChange={(e) => setSubmitterName(e.target.value)}
                placeholder="Nama lengkap atau komunitas"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#047857] focus:bg-white focus:outline-none"
              />
            </div>
          )}

          {(contributionType === "photo" || contributionType === "correction") && (
            <div>
              <label className="text-xs font-bold text-[#172B25]">
                Tempat Terkait
              </label>
              <select
                value={placeId}
                onChange={(e) => setPlaceId(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
              >
                <option value="">Pilih tempat di katalog (opsional)</option>
                {places.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={user && contributionType !== "photo" && contributionType !== "correction" ? "md:col-span-2" : ""}>
            <label className="text-xs font-bold text-[#172B25]">
              {contributionType === "umkm"
                ? "Nama Usaha / Kuliner / Produk UMKM *"
                : contributionType === "destination"
                  ? "Nama Destinasi Wisata *"
                  : "Judul Kontribusi / Laporan *"}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Dapur Bandeng Asap Bungoro"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#047857] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-[#172B25]">Kategori</label>
            <select
              value={categoryLabel}
              onChange={(e) => setCategoryLabel(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
            >
              <option value="Wisata Alam">Wisata Alam</option>
              <option value="Wisata Bahari">Wisata Bahari</option>
              <option value="Budaya & Sejarah">Budaya & Sejarah</option>
              <option value="Geosite & Geopark">Geosite & Geopark</option>
              <option value="Makanan Khas">Makanan Khas</option>
              <option value="Restoran & Rumah Makan">Restoran & Rumah Makan</option>
              <option value="Jajanan Lokal">Jajanan Lokal</option>
              <option value="Oleh-Oleh">Oleh-Oleh</option>
              <option value="Produk UMKM">Produk UMKM</option>
              <option value="Kerajinan Lokal">Kerajinan Lokal</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-[#172B25]">Kecamatan / Wilayah</label>
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#047857] focus:bg-white focus:outline-none"
            >
              {(regions.length >= 13 ? PANGKEP_REGION_NAMES : regions).map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-[#172B25]">Desa/Kelurahan (wilayah.id)</label>
            <select
              value={village}
              onChange={(e) => setVillage(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#047857] focus:bg-white focus:outline-none"
            >
              <option value="">Pilih Desa/Kelurahan (opsional)</option>
              {villages.map((v) => (
                <option key={v.code} value={v.name}>{v.type} {v.name}</option>
              ))}
            </select>
            <p className="mt-1 text-[10px] text-[#64748B]">{villages.length} desa/kelurahan · Kec. {region}</p>
          </div>

          {contributionType === "umkm" && (
            <div className="md:col-span-2">
              <span className="text-xs font-bold text-[#172B25]">Pembayaran UMKM</span>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {[
                  { id: "qris" as const, label: "Punya QRIS" },
                  { id: "bayar_nanti" as const, label: "Belum Punya QRIS (Bayar Nanti/COD)" },
                ].map((opt) => (
                  <button key={opt.id} type="button" onClick={() => setPaymentMethod(opt.id)} className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold ${paymentMethod === opt.id ? "border-[#075B43] bg-[#ECFDF5] text-[#075B43]" : "border-[#172B25]/12 bg-white text-[#64748B]"}`}>{opt.label}</button>
                ))}
              </div>
              {paymentMethod === "qris" && (
                <div className="mt-3">
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-[#075B43]/30 bg-[#ECFDF5] px-4 text-xs font-bold text-[#075B43]">
                    <span>{qrisImageUrl ? "Ganti Foto QRIS" : "Upload Foto QRIS"}</span>
                    <input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { setQrisImageUrl(await compressImageFile(f)); onNotify("Foto QRIS terkompresi dan siap.", "success"); } catch (err) { onNotify(err instanceof Error ? err.message : "Gagal memproses foto QRIS", "error"); } }} />
                  </label>
                  {qrisImageUrl && <img src={qrisImageUrl} alt="QRIS" onError={imageFallbackHandler("/src/assets/images/pangkep_umkm_dange_craft_1797221896093.jpg")} className="mt-2 h-32 w-32 rounded-xl object-cover" />}
                </div>
              )}
            </div>
          )}

          <div className="md:col-span-2">
            <label className="text-xs font-bold text-[#172B25]">Alamat / Patokan Lokasi</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Jalan, desa, atau patokan akses menuju lokasi"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#047857] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="text-xs font-bold text-[#172B25]">
              Deskripsi Lengkap / Detail Koreksi *
            </label>
            <textarea
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Jelaskan keunikan tempat, produk unggulan, jam buka jika diketahui, atau informasi yang perlu diperbaiki..."
              className="mt-1.5 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] p-3.5 text-sm focus:border-[#047857] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-[#172B25]">Foto Lokasi/Produk (Opsional)</label>
            <label className="mt-1.5 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#075B43]/30 bg-[#ECFDF5] px-4 text-xs font-bold text-[#075B43]">
              <span>Upload Foto (terkompresi)</span>
              <input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { setPhotoUrl(await compressImageFile(f)); onNotify("Foto terkompresi dan siap dikirim.", "success"); } catch (err) { onNotify(err instanceof Error ? err.message : "Gagal mengompres foto", "error"); } }} />
            </label>
            {photoUrl.startsWith("data:") && <img src={photoUrl} alt="Pratinjau foto" onError={imageFallbackHandler("/src/assets/images/rammang_rammang_hero_1797221897340.jpg")} className="mt-2 h-24 w-36 rounded-xl object-cover" />}
            <label className="mt-3 block text-xs font-bold text-[#172B25]">…atau Tautan Foto</label>
            <input
              type="url"
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              placeholder="https://..."
              className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#047857] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-[#172B25]">
              Kontak / Media Sosial Pemilik (Opsional)
            </label>
            <input
              type="text"
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
              placeholder="WhatsApp / Instagram usaha"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#047857] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-[#172B25]/8 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2 text-xs text-[#64748B]">
            <ShieldCheck className="h-4 w-4 text-[#075B43]" />
            Diverifikasi admin sebelum tampil ke publik.
          </span>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#075B43] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#054533] disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            <span>{submitting ? "Mengirim..." : "Kirim Kontribusi"}</span>
          </button>
        </div>
      </form>

      {/* User's Submission History */}
      {user && myContributions.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-[#172B25]">Status Kontribusi Anda</h2>
          <div className="space-y-2.5">
            {myContributions.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#172B25]/8 bg-white p-4"
              >
                <div>
                  <p className="text-sm font-bold text-[#172B25]">{c.title}</p>
                  <p className="text-xs text-[#64748B]">
                    {c.category_label} · Kec. {c.region} · {c.created_at}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                  {c.status === "approved" ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-[#047857]" />
                      <span className="text-[#047857]">Disetujui</span>
                    </>
                  ) : c.status === "rejected" ? (
                    <>
                      <XCircle className="h-4 w-4 text-red-600" />
                      <span className="text-red-600">Ditolak</span>
                    </>
                  ) : (
                    <>
                      <Clock className="h-4 w-4 text-amber-600" />
                      <span className="text-amber-700">Menunggu Verifikasi</span>
                    </>
                  )}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
