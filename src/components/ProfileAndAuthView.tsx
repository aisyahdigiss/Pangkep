import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  DoorClosed,
  ImagePlus,
  QrCode,
  CheckCircle2,
  ChevronRight,
  Clock,
  Heart,
  HelpCircle,
  History,
  Info,
  LogOut,
  MapPin,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  Ship,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Trash2,
  User,
  Users,
} from "lucide-react";
import { api, setAuthToken } from "../api";
import { DISTRICT_NAME_TO_CODE, fetchVillages, type Village } from "../lib/wilayah";
import { compressImageFile, imageFallbackHandler } from "../lib/imageCompress";
import type {
  AppPage,
  Place,
  Product,
  SavedItinerary,
  UmkmProfile,
  UserProfile,
} from "../types";
import { PlaceCard } from "./PlaceCard";
import { PreferenceMatcherModal } from "./PreferenceMatcherModal";

interface ProfileAndAuthViewProps {
  user: UserProfile | null;
  places: Place[];
  favoriteIds: number[];
  likedIds: number[];
  dislikedIds: number[];
  onSetPreferenceFeedback: (placeId: number, status: "like" | "dislike" | "none") => void;
  savedItineraries: SavedItinerary[];
  onAuthSuccess: (user: UserProfile, token: string) => void;
  onLogout: () => void;
  onToggleFavorite: (id: number) => void;
  onSelectPlace: (place: Place) => void;
  onNavigate: (page: AppPage) => void;
  onPreferencesUpdated: (prefs: string[]) => void;
  onUserUpdated: (user: UserProfile) => void;
  onRefreshPublicData?: () => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

const PREF_ITEMS = [
  { id: "alam", label: "Wisata Alam & Karst" },
  { id: "bahari", label: "Wisata Bahari & Pulau" },
  { id: "kuliner", label: "Kuliner Khas" },
  { id: "budaya", label: "Budaya & Geopark" },
  { id: "keluarga", label: "Wisata Keluarga" },
  { id: "umkm", label: "UMKM & Kerajinan" },
];

const BUSINESS_CATEGORIES = ["Oleh-oleh", "Kuliner", "Kerajinan"];

const PANGKEP_REGIONS = [
  "Pangkajene",
  "Balocci",
  "Minasatene",
  "Mandalle",
  "Tondong Tallasa",
  "Labakkang",
  "Ma'rang",
  "Segeri",
  "Bungoro",
  "Liukang Tupabbiring",
  "Liukang Tupabbiring Utara",
  "Liukang Kalmas",
  "Liukang Tangaya",
];

const REGION_TO_CODE = DISTRICT_NAME_TO_CODE;

const PRODUCT_FALLBACK = "/src/assets/images/pangkep_umkm_dange_craft_1797221896093.jpg";

const DEMO_ACCOUNTS = [
  { role: "Mitra UMKM", email: "umkm@explorepangkep.id", password: "umkm123" },
  { role: "Pembeli", email: "pembeli@explorepangkep.id", password: "pembeli123" },
];

const IMAGE_PRESETS = [
  { label: "Kue Dange", url: "/src/assets/images/pangkep_umkm_dange_craft_1797221896093.jpg" },
  { label: "Bandeng Olahan", url: "/src/assets/images/pangkep_kuliner_sop_saudara_1797221897812.jpg" },
  { label: "Karst Pangkep", url: "/src/assets/images/rammang_rammang_hero_1797221897340.jpg" },
];

function formatRupiah(value: number): string {
  return `Rp${Math.round(value).toLocaleString("id-ID")}`;
}

function statusBadge(status: string) {
  if (status === "approved") {
    return { label: "Terverifikasi", className: "bg-[#D1FAE5] text-[#047857]" };
  }
  if (status === "inactive") {
    return { label: "Dinonaktifkan", className: "bg-red-50 text-red-700" };
  }
  return { label: "Menunggu Verifikasi Admin", className: "bg-amber-50 text-amber-700" };
}

export function ProfileAndAuthView({
  user,
  places,
  favoriteIds,
  likedIds,
  dislikedIds,
  onSetPreferenceFeedback,
  savedItineraries,
  onAuthSuccess,
  onLogout,
  onToggleFavorite,
  onSelectPlace,
  onNavigate,
  onPreferencesUpdated,
  onUserUpdated,
  onRefreshPublicData,
  onNotify,
}: ProfileAndAuthViewProps) {
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [signupRole, setSignupRole] = useState<"pembeli" | "umkm">("pembeli");

  // Shared fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");

  // UMKM fields
  const [ownerName, setOwnerName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [businessCategory, setBusinessCategory] = useState("Oleh-oleh");
  const [region, setRegion] = useState("Pangkajene");
  const [villages, setVillages] = useState<Village[]>([]);
  const [village, setVillage] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"qris" | "bayar_nanti">("bayar_nanti");
  const [qrisImageUrl, setQrisImageUrl] = useState("");
  const [whatsapp, setWhatsapp] = useState("");

  const [regPrefs, setRegPrefs] = useState<string[]>(["alam", "kuliner"]);
  const [submitting, setSubmitting] = useState(false);
  const [showMatcher, setShowMatcher] = useState(false);

  useEffect(() => {
    let active = true;
    const code = REGION_TO_CODE[region];
    setVillage("");
    if (!code) { setVillages([]); return; }
    fetchVillages(code).then((list) => { if (active) setVillages(list); }).catch(() => { if (active) setVillages([]); });
    return () => { active = false; };
  }, [region]);

  const favoritePlaces = places.filter((p) => favoriteIds.includes(p.id));

  const togglePref = async (prefId: string) => {
    if (!user) {
      setRegPrefs((prev) =>
        prev.includes(prefId) ? prev.filter((p) => p !== prefId) : [...prev, prefId]
      );
      return;
    }
    const next = user.preferences.includes(prefId)
      ? user.preferences.filter((p) => p !== prefId)
      : [...user.preferences, prefId];
    const finalPrefs = next.length > 0 ? next : ["alam"];
    try {
      await api.updatePreferences(finalPrefs);
      onPreferencesUpdated(finalPrefs);
      onNotify("Preferensi perjalanan diperbarui.", "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menyimpan preferensi", "error");
    }
  };

  const normalizeWa = (value: string) => {
    const digits = value.replace(/[^\d]/g, "");
    if (!digits) return "";
    if (digits.startsWith("62")) return digits;
    if (digits.startsWith("0")) return `62${digits.slice(1)}`;
    if (digits.startsWith("8")) return `62${digits}`;
    return digits;
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authMode === "register" && signupRole === "umkm") {
      if (ownerName.trim().length < 2) return onNotify("Nama pemilik minimal 2 karakter.", "error");
      if (businessName.trim().length < 2) return onNotify("Nama usaha/toko minimal 2 karakter.", "error");
      if (normalizeWa(whatsapp || phone).length < 10) return onNotify("Nomor WhatsApp toko tidak valid (min. 10 digit).", "error");
      if (paymentMethod === "qris" && !qrisImageUrl) return onNotify("Upload gambar QRIS atau pilih Belum Punya QRIS.", "error");
      if (email.trim() && !email.includes("@")) return onNotify("Format email tidak valid.", "error");
    }
    setSubmitting(true);
    try {
      if (authMode === "register") {
        const payload =
          signupRole === "umkm"
            ? {
                name: ownerName || name,
                email,
                password,
                preferences: regPrefs,
                role: "umkm" as const,
                ownerName,
                businessName,
                businessCategory,
                region,
                village: village || undefined,
                paymentMethod,
                qrisImageUrl: paymentMethod === "qris" ? qrisImageUrl : undefined,
                whatsapp: normalizeWa(whatsapp || phone),
              }
            : {
                name,
                email,
                password,
                preferences: regPrefs,
                role: "pembeli" as const,
                phone: normalizeWa(phone),
              };

        const res = await api.register(payload);
        setAuthToken(res.token);
        onAuthSuccess(res.user, res.token);
        onNotify(
          signupRole === "umkm"
            ? "Akun mitra UMKM dibuat. Toko menunggu verifikasi admin."
            : `Selamat datang, ${res.user.name}!`,
          "success"
        );
      } else {
        const res = await api.login({ email, password });
        setAuthToken(res.token);
        onAuthSuccess(res.user, res.token);
        onNotify(`Berhasil masuk sebagai ${res.user.name}.`, "success");
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Autentikasi gagal", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoFill = (demoEmail: string, demoPassword: string) => {
    setAuthMode("login");
    setEmail(demoEmail);
    setPassword(demoPassword);
    onNotify("Akun demo terisi. Tekan Masuk Sekarang.", "success");
  };

  if (!user) {
    return (
      <div className="mx-auto grid max-w-4xl grid-cols-1 gap-8 pb-12 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#ECFDF5] text-[#047857]">
              <User className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-[#172B25]">Halo, Traveler!</h1>
              <p className="text-xs text-[#64748B]">
                Masuk sebagai pembeli, mitra UMKM, atau admin Pangkep.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate("favorites")}
            className="flex w-full items-center justify-between gap-4 rounded-2xl bg-[#047857] p-4 text-left text-white shadow-md hover:bg-[#064E3B]"
          >
            <div className="flex items-center gap-3.5">
              <img
                src="/src/assets/images/pangkep_marine_island_1797221897512.jpg"
                alt="Destinasi Favorit"
                referrerPolicy="no-referrer"
                className="h-12 w-12 rounded-xl object-cover"
              />
              <div>
                <p className="text-sm font-extrabold">Destinasi Favorit</p>
                <p className="text-xs text-[#ECFDF5] tabular-nums">
                  {favoriteIds.length} tempat tersimpan
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[#ECFDF5]" />
          </button>

          <div className="divide-y divide-[#172B25]/8 overflow-hidden rounded-2xl border border-[#172B25]/8 bg-white">
            {[
              { label: "Sesuaikan Minat Wisata", icon: SlidersHorizontal, onClick: () => setShowMatcher(true) },
              { label: "Budaya, Event & Hidden Gems", icon: Calendar, onClick: () => onNavigate("culture") },
              { label: "Kontribusi UMKM & Wisata", icon: MapPin, onClick: () => onNavigate("contribute") },
              { label: "Pusat Bantuan", icon: HelpCircle, onClick: () => onNavigate("help") },
            ].map((row) => {
              const Icon = row.icon;
              return (
                <button
                  key={row.label}
                  type="button"
                  onClick={row.onClick}
                  className="flex min-h-[52px] w-full items-center justify-between px-4 text-sm font-semibold text-[#172B25] hover:bg-[#FAFAFC]"
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 text-[#047857]" />
                    {row.label}
                  </span>
                  <ChevronRight className="h-4 w-4 text-[#64748B]" />
                </button>
              );
            })}
          </div>

          <p className="px-1 text-[11px] leading-relaxed text-[#64748B]">
            Sesi login tersimpan di perangkat Anda (localStorage). Akun baru tidak bisa mendaftar
            sebagai admin.
          </p>
        </div>

        <div className="rounded-3xl border border-[#172B25]/8 bg-white p-6 shadow-sm md:p-8 lg:col-span-7">
          <h2 className="text-lg font-extrabold text-[#172B25]">Masuk atau Buat Akun</h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Satu akun untuk jelajah, pesan produk UMKM, dan kelola toko.
          </p>

          <div className="mt-4 flex gap-2 rounded-xl bg-[#F8FAF9] p-1">
            <button
              type="button"
              onClick={() => setAuthMode("login")}
              className={`min-h-[40px] flex-1 rounded-lg text-xs font-bold transition-colors ${
                authMode === "login" ? "bg-[#047857] text-white" : "text-[#64748B]"
              }`}
            >
              Masuk (Sign In)
            </button>
            <button
              type="button"
              onClick={() => setAuthMode("register")}
              className={`min-h-[40px] flex-1 rounded-lg text-xs font-bold transition-colors ${
                authMode === "register" ? "bg-[#047857] text-white" : "text-[#64748B]"
              }`}
            >
              Daftar Akun (Sign Up)
            </button>
          </div>

          {authMode === "login" && (
            <div className="mt-4 rounded-xl border border-[#059669]/20 bg-[#ECFDF5] p-3">
              <p className="text-[11px] font-bold text-[#047857]">Isi Cepat Akun Demo</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => handleDemoFill(acc.email, acc.password)}
                    className="rounded-full border border-[#047857]/25 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#047857] hover:bg-[#D1FAE5]"
                  >
                    {acc.role}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[10px] text-[#047857]/80">
                umkm@explorepangkep.id / umkm123 · pembeli@explorepangkep.id / pembeli123
              </p>
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
            {authMode === "register" && (
              <div>
                <span className="text-xs font-bold text-[#172B25]">Daftar Sebagai</span>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[
                    { id: "pembeli" as const, label: "Pembeli / Wisatawan", icon: ShoppingBag },
                    { id: "umkm" as const, label: "Mitra UMKM Pangkep", icon: Store },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = signupRole === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSignupRole(opt.id)}
                        className={`flex min-h-[46px] items-center gap-2 rounded-xl border px-3 text-xs font-bold transition-colors ${
                          active
                            ? "border-[#059669] bg-[#ECFDF5] text-[#047857]"
                            : "border-[#172B25]/12 bg-white text-[#64748B] hover:bg-[#FAFAFC]"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {authMode === "register" && signupRole === "umkm" ? (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-bold text-[#172B25]">Nama Pemilik</label>
                    <input
                      type="text"
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Nama pemilik usaha"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#059669] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#172B25]">Nama Usaha / Toko</label>
                    <input
                      type="text"
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="Contoh: Dange Bu Haji"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#059669] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#172B25]">Kategori Usaha</label>
                    <select
                      value={businessCategory}
                      onChange={(e) => setBusinessCategory(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm focus:border-[#059669] focus:bg-white focus:outline-none"
                    >
                      {BUSINESS_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#172B25]">Kecamatan Pangkep</label>
                    <select
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm focus:border-[#059669] focus:bg-white focus:outline-none"
                    >
                      {PANGKEP_REGIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#172B25]">Desa/Kelurahan</label>
                    <select
                      value={village}
                      onChange={(e) => setVillage(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm focus:border-[#059669] focus:bg-white focus:outline-none"
                    >
                      <option value="">Pilih Desa/Kelurahan (opsional)</option>
                      {villages.map((v) => (
                        <option key={v.code} value={v.name}>
                          {v.type} {v.name}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[10px] text-[#64748B]">{villages.length} desa/kelurahan di Kec. {region} (wilayah.id 73.10)</p>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#172B25]">
                      Nomor WhatsApp Toko
                    </label>
                    <input
                      type="tel"
                      required
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      onBlur={() => setWhatsapp(normalizeWa(whatsapp))}
                      placeholder="0812xxxxxxx"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#059669] focus:bg-white focus:outline-none"
                    />
                    <p className="mt-1 text-[10px] text-[#64748B]">
                      Otomatis disimpan dengan format {whatsapp ? normalizeWa(whatsapp) : "628..."}
                    </p>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#172B25]">Email</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="toko@email.com"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#059669] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <span className="text-xs font-bold text-[#172B25]">Pembayaran Toko</span>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {[
                      { id: "qris" as const, label: "Punya QRIS", icon: QrCode },
                      { id: "bayar_nanti" as const, label: "Belum Punya QRIS (Bayar Nanti/COD)", icon: DoorClosed },
                    ].map((opt) => { const Icon = opt.icon; const active = paymentMethod === opt.id; return (
                      <button key={opt.id} type="button" onClick={() => setPaymentMethod(opt.id)} className={`flex min-h-[46px] items-center gap-2 rounded-xl border px-3 text-xs font-bold ${active ? "border-[#059669] bg-[#ECFDF5] text-[#047857]" : "border-[#172B25]/12 bg-white text-[#64748B]"}`}>
                        <Icon className="h-4 w-4" />{opt.label}
                      </button> ); })}
                  </div>
                  {paymentMethod === "qris" && (
                    <div className="mt-3">
                      <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-[#059669]/30 bg-[#ECFDF5] px-4 text-xs font-bold text-[#047857]">
                        <ImagePlus className="h-4 w-4" />
                        <span>{qrisImageUrl ? "Ganti Foto QRIS" : "Upload Foto QRIS"}</span>
                        <input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { setQrisImageUrl(await compressImageFile(f)); onNotify("Foto QRIS terkompresi dan siap.", "success"); } catch (err) { onNotify(err instanceof Error ? err.message : "Gagal memproses foto QRIS", "error"); } }} />
                      </label>
                      {qrisImageUrl && <img src={qrisImageUrl} alt="QRIS toko" onError={imageFallbackHandler(PRODUCT_FALLBACK)} className="mt-2 h-36 w-36 rounded-xl object-cover" />}
                      <p className="mt-1 text-[10px] text-[#64748B]">Otomatis dikompresi maks 1000px, kualitas 0.8.</p>
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-xs font-bold text-[#172B25]">Kata Sandi</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#059669] focus:bg-white focus:outline-none"
                  />
                </div>
              </>
            ) : (
              <>
                {authMode === "register" && (
                  <div>
                    <label className="text-xs font-bold text-[#172B25]">Nama Lengkap</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nama Anda"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#059669] focus:bg-white focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="text-xs font-bold text-[#172B25]">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#059669] focus:bg-white focus:outline-none"
                  />
                </div>

                {authMode === "register" && (
                  <div>
                    <label className="text-xs font-bold text-[#172B25]">No. WhatsApp</label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      onBlur={() => setPhone(normalizeWa(phone))}
                      placeholder="0812xxxxxxx"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#059669] focus:bg-white focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="text-xs font-bold text-[#172B25]">Kata Sandi</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#059669] focus:bg-white focus:outline-none"
                  />
                </div>
              </>
            )}

            {authMode === "register" && (
              <div>
                <span className="text-xs font-bold text-[#172B25]">Minat Eksplorasi</span>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {PREF_ITEMS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => togglePref(item.id)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                        regPrefs.includes(item.id)
                          ? "bg-[#D1FAE5] text-[#064E3B]"
                          : "bg-[#F8FAF9] text-[#64748B]"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[46px] w-full rounded-full bg-[#047857] text-sm font-bold text-white hover:bg-[#064E3B] disabled:opacity-60"
            >
              {submitting
                ? "Memproses..."
                : authMode === "register"
                  ? signupRole === "umkm"
                    ? "Daftar Sebagai Mitra UMKM"
                    : "Buat Akun Pembeli"
                  : "Masuk Sekarang"}
            </button>
          </form>
        </div>

        {showMatcher && (
          <PreferenceMatcherModal
            places={places}
            likedIds={likedIds}
            dislikedIds={dislikedIds}
            onSetFeedback={onSetPreferenceFeedback}
            onClose={() => setShowMatcher(false)}
          />
        )}
      </div>
    );
  }

  const role = user.role === "admin" ? "admin" : user.role === "umkm" ? "umkm" : "pembeli";

  return (
    <div className="space-y-8 pb-12">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex flex-col justify-between gap-4 rounded-3xl border border-[#172B25]/8 bg-white p-6 lg:col-span-7">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#ECFDF5] text-[#047857]">
              {role === "admin" ? (
                <Shield className="h-7 w-7" />
              ) : role === "umkm" ? (
                <Store className="h-7 w-7" />
              ) : (
                <User className="h-7 w-7" />
              )}
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-[#172B25]">Halo, {user.name}!</h1>
              <p className="text-xs text-[#64748B]">{user.email}</p>
              <span className="mt-1 inline-block rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#047857]">
                {role === "admin" ? "Admin" : role === "umkm" ? "Mitra UMKM" : "Pembeli / Wisatawan"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {role === "admin" && (
              <button
                type="button"
                onClick={() => onNavigate("admin")}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#047857] px-4 text-xs font-bold text-white hover:bg-[#064E3B]"
              >
                <Shield className="h-3.5 w-3.5" />
                <span>Buka Dashboard Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowMatcher(true)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#ECFDF5] px-4 text-xs font-bold text-[#047857]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Sesuaikan Kartu Minat</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-red-200 px-4 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar (Logout)</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate("favorites")}
          className="flex items-center justify-between gap-4 rounded-3xl bg-[#047857] p-6 text-left text-white shadow-md hover:bg-[#064E3B] lg:col-span-5"
        >
          <div className="flex items-center gap-4">
            <img
              src="/src/assets/images/pangkep_marine_island_1797221897512.jpg"
              alt="Destinasi Favorit"
              referrerPolicy="no-referrer"
              className="h-16 w-16 rounded-2xl object-cover"
            />
            <div>
              <p className="text-base font-extrabold">Destinasi Favorit</p>
              <p className="mt-0.5 text-sm text-[#ECFDF5] tabular-nums">
                {favoritePlaces.length} tempat tersimpan
              </p>
            </div>
          </div>
          <ChevronRight className="h-6 w-6 text-[#ECFDF5]" />
        </button>
      </div>

      {role !== "admin" && (
        <EditAccountCard user={user} onUserUpdated={onUserUpdated} onNotify={onNotify} />
      )}

      {role === "pembeli" && (
        <>
          <section className="rounded-3xl border border-[#172B25]/8 bg-white p-6">
            <h2 className="text-base font-bold text-[#172B25]">Akses Pembeli</h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Lihat wishlist dan pesan produk UMKM langsung ke WhatsApp toko.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onNavigate("favorites")}
                className="flex min-h-[52px] items-center gap-3 rounded-xl border border-[#172B25]/10 px-4 text-sm font-semibold text-[#172B25] hover:bg-[#ECFDF5]"
              >
                <Heart className="h-4 w-4 text-[#047857]" />
                <span>Riwayat Favorit / Wishlist ({favoritePlaces.length})</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate("explore")}
                className="flex min-h-[52px] items-center gap-3 rounded-xl border border-[#172B25]/10 px-4 text-sm font-semibold text-[#172B25] hover:bg-[#ECFDF5]"
              >
                <ShoppingBag className="h-4 w-4 text-[#047857]" />
                <span>Pesan Produk UMKM</span>
              </button>
            </div>
          </section>

          <BuyerOrdersPanel />

          <section className="rounded-3xl border border-[#172B25]/8 bg-white p-6">
            <h2 className="text-base font-bold text-[#172B25]">Minat Eksplorasi Anda</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {PREF_ITEMS.map((item) => {
                const active = user.preferences.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => togglePref(item.id)}
                    className={`min-h-[40px] rounded-xl px-4 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[#047857] text-white"
                        : "bg-[#FAFAFC] text-[#64748B] hover:text-[#172B25]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="divide-y divide-[#172B25]/8 overflow-hidden rounded-3xl border border-[#172B25]/8 bg-white">
            {[
              {
                label: `Riwayat Perjalanan (${savedItineraries.length})`,
                icon: History,
                onClick: () => onNavigate("itinerary"),
              },
              {
                label: "Budaya, Event & Hidden Gems",
                icon: Calendar,
                onClick: () => onNavigate("culture"),
              },
              {
                label: "Kontribusi Masyarakat & UMKM",
                icon: MapPin,
                onClick: () => onNavigate("contribute"),
              },
              {
                label: "Cuaca Laut & Jadwal Kapal",
                icon: Ship,
                onClick: () => onNavigate("maritime"),
              },
              { label: "Tentang Aplikasi", icon: Info, onClick: () => onNavigate("about") },
              { label: "Pusat Bantuan", icon: HelpCircle, onClick: () => onNavigate("help") },
            ].map((row) => {
              const Icon = row.icon;
              return (
                <button
                  key={row.label}
                  type="button"
                  onClick={row.onClick}
                  className="flex min-h-[56px] w-full items-center justify-between px-6 text-sm font-semibold text-[#172B25] hover:bg-[#FAFAFC]"
                >
                  <span className="flex items-center gap-3.5">
                    <Icon className="h-4 w-4 text-[#047857]" />
                    {row.label}
                  </span>
                  <ChevronRight className="h-4 w-4 text-[#64748B]" />
                </button>
              );
            })}
          </section>

          {favoritePlaces.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-lg font-bold text-[#172B25]">
                  <Heart className="h-5 w-5 text-[#047857]" />
                  <span>Disimpan Terbaru</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate("favorites")}
                  className="text-xs font-bold text-[#047857]"
                >
                  Lihat Semua →
                </button>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {favoritePlaces.slice(0, 4).map((p) => (
                  <PlaceCard
                    key={p.id}
                    place={p}
                    isFavorite={true}
                    onToggleFavorite={onToggleFavorite}
                    onSelect={onSelectPlace}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {role === "umkm" && user.umkm && (
        <UmkmPartnerPanel
          store={user.umkm}
          onNotify={onNotify}
          onSelectPlace={onSelectPlace}
          places={places}
          onStoreUpdated={(store) => onUserUpdated({ ...user, umkm: store })}
        />
      )}

      {role === "umkm" && !user.umkm && (
        <section className="rounded-3xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
          Profil toko belum terhubung ke akun ini. Hubungi admin ExplorePangkep untuk
          menghubungkan akun dengan toko Anda.
        </section>
      )}

      {role === "admin" && (
        <AdminUmkmPanel
          places={places}
          onNotify={onNotify}
          onRefreshPublicData={onRefreshPublicData}
        />
      )}

      {showMatcher && (
        <PreferenceMatcherModal
          places={places}
          likedIds={likedIds}
          dislikedIds={dislikedIds}
          onSetFeedback={onSetPreferenceFeedback}
          onClose={() => setShowMatcher(false)}
        />
      )}
    </div>
  );
}

function BuyerOrdersPanel() {
  const [orders] = useState<Array<Record<string, unknown>>>(() => {
    try {
      const raw = localStorage.getItem("explorepangkep.orders.v1");
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  });

  if (orders.length === 0) return null;

  const fmt = (n: unknown) => `Rp${Number(n || 0).toLocaleString("id-ID")}`;

  return (
    <section className="rounded-3xl border border-[#172B25]/8 bg-white p-6">
      <h2 className="flex items-center gap-2 text-base font-bold text-[#172B25]">
        <ShoppingBag className="h-4 w-4 text-[#047857]" />
        Pesanan Saya
      </h2>
      <p className="mt-1 text-xs text-[#64748B]">
        Riwayat pesanan dari perangkat ini, termasuk bukti bayar QRIS yang di-upload.
      </p>
      <div className="mt-4 space-y-2">
        {orders.map((o, idx) => {
          const proof = typeof o.proofImage === "string" ? o.proofImage : "";
          const code = typeof o.code === "string" ? o.code : "-";
          return (
            <div
              key={`${code}-${idx}`}
              className="flex items-center gap-3 rounded-xl border border-[#172B25]/8 px-3.5 py-3"
            >
              {proof ? (
                <img
                  src={proof}
                  alt={`Bukti bayar ${code}`}
                  onError={imageFallbackHandler(PRODUCT_FALLBACK)}
                  className="h-12 w-12 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#047857]">
                  <ShoppingBag className="h-5 w-5" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#172B25]">
                  #{code} · {typeof o.storeName === "string" ? o.storeName : "-"}
                </p>
                <p className="truncate text-[11px] text-[#64748B]">
                  {typeof o.itemsText === "string" ? o.itemsText : "-"}
                </p>
                <p className="text-[11px] text-[#64748B]">
                  {o.paymentMethod === "qris" ? "QRIS Dinamis" : "Bayar Nanti (COD)"}
                  {proof ? " · Bukti tersimpan" : " · Tanpa bukti (COD)"}
                  {typeof o.createdAt === "string"
                    ? ` · ${new Date(o.createdAt).toLocaleString("id-ID")}`
                    : ""}
                </p>
              </div>
              <p className="shrink-0 text-sm font-extrabold text-[#047857] tabular-nums">
                {fmt(o.total)}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function EditAccountCard({
  user,
  onUserUpdated,
  onNotify,
}: {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onNotify: (msg: string, type?: "success" | "error") => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(user.name);
    setPhone(user.phone || "");
  }, [user.id, user.name, user.phone]);

  const normalizeWa = (value: string) => {
    const digits = value.replace(/[^\d]/g, "");
    if (!digits) return "";
    if (digits.startsWith("62")) return digits;
    if (digits.startsWith("0")) return `62${digits.slice(1)}`;
    if (digits.startsWith("8")) return `62${digits}`;
    return digits;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      onNotify("Nama minimal 2 karakter.", "error");
      return;
    }
    const wa = normalizeWa(phone);
    if (wa && (wa.length < 10 || wa.length > 15)) {
      onNotify("Nomor WhatsApp tidak valid (10-15 digit, format 08xxx/628xxx).", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await api.updateProfile({ name: name.trim(), phone: wa });
      onUserUpdated(res.user);
      setPhone(res.user.phone || "");
      setEditing(false);
      onNotify(res.message || "Profil berhasil diperbarui.", "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal memperbarui profil.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-3xl border border-[#172B25]/8 bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[#172B25]">
            <User className="h-4 w-4 text-[#047857]" />
            Profil Akun
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Ubah nama dan nomor WhatsApp akun Anda sendiri. Nomor ini dipakai untuk dihubungi pembeli.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#047857]/25 bg-white px-4 text-xs font-bold text-[#047857] hover:bg-[#ECFDF5]"
        >
          <Pencil className="h-3.5 w-3.5" />
          {editing ? "Tutup" : "Edit Profil"}
        </button>
      </div>

      {!editing ? (
        <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-[#FAFAFC] p-3.5">
            <dt className="text-[10px] font-bold tracking-wide text-[#64748B] uppercase">Nama</dt>
            <dd className="mt-1 text-sm font-bold break-words text-[#172B25]">{user.name}</dd>
          </div>
          <div className="rounded-2xl bg-[#FAFAFC] p-3.5">
            <dt className="text-[10px] font-bold tracking-wide text-[#64748B] uppercase">Email</dt>
            <dd className="mt-1 text-sm font-bold break-all text-[#172B25]">{user.email}</dd>
          </div>
          <div className="rounded-2xl bg-[#FAFAFC] p-3.5">
            <dt className="text-[10px] font-bold tracking-wide text-[#64748B] uppercase">WhatsApp</dt>
            <dd className="mt-1 text-sm font-bold break-words text-[#172B25]">
              {user.phone ? user.phone : <span className="font-medium text-[#94A3B8]">Belum diisi</span>}
            </dd>
          </div>
        </dl>
      ) : (
        <form onSubmit={handleSave} className="mt-4 grid grid-cols-1 gap-3 rounded-2xl bg-[#FAFAFC] p-4 sm:grid-cols-2">
          <div>
            <label className="text-xs font-bold text-[#172B25]">Nama Lengkap</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama Anda"
              className="mt-1 h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3.5 text-sm focus:border-[#059669] focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-[#172B25]">Nomor WhatsApp</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              onBlur={() => setPhone(normalizeWa(phone))}
              placeholder="0812xxxxxxx"
              className="mt-1 h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3.5 text-sm focus:border-[#059669] focus:outline-none"
            />
            <p className="mt-1 text-[10px] text-[#64748B]">
              Format otomatis menjadi 628xxx. Kosongkan jika belum punya.
            </p>
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-bold text-[#172B25]">Email</label>
            <input
              type="email"
              disabled
              value={user.email}
              className="mt-1 h-11 w-full cursor-not-allowed rounded-xl border border-[#172B25]/12 bg-[#F1F5F9] px-3.5 text-sm text-[#64748B]"
            />
          </div>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#047857] disabled:opacity-60"
            >
              {saving ? "Menyimpan..." : "Simpan Profil"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="inline-flex min-h-[42px] items-center rounded-full border border-[#172B25]/12 px-5 text-sm font-semibold text-[#64748B]"
            >
              Batal
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function UmkmPartnerPanel({
  store,
  places,
  onSelectPlace,
  onNotify,
  onStoreUpdated,
}: {
  store: UmkmProfile;
  places: Place[];
  onSelectPlace: (place: Place) => void;
  onNotify: (msg: string, type?: "success" | "error") => void;
  onStoreUpdated: (store: UmkmProfile) => void;
}) {
  const badge = statusBadge(store.status);
  const [showProducts, setShowProducts] = useState(false);
  const [editing, setEditing] = useState(false);
  const linkedPlace = store.place_id ? places.find((p) => p.id === store.place_id) : null;

  const [ownerName, setOwnerName] = useState(store.owner_name);
  const [businessName, setBusinessName] = useState(store.business_name);
  const [category, setCategory] = useState(store.category || "Kuliner");
  const [region, setRegion] = useState(store.region || "Pangkajene");
  const [village, setVillage] = useState(store.village || "");
  const [villages, setVillages] = useState<Village[]>([]);
  const [whatsapp, setWhatsapp] = useState(store.whatsapp || "");
  const [paymentMethod, setPaymentMethod] = useState<"qris" | "bayar_nanti">(
    store.payment_method === "qris" ? "qris" : "bayar_nanti"
  );
  const [qrisImageUrl, setQrisImageUrl] = useState(store.qris_image_url || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    setOwnerName(store.owner_name);
    setBusinessName(store.business_name);
    setCategory(store.category || "Kuliner");
    setRegion(store.region || "Pangkajene");
    setVillage(store.village || "");
    setWhatsapp(store.whatsapp || "");
    setPaymentMethod(store.payment_method === "qris" ? "qris" : "bayar_nanti");
    setQrisImageUrl(store.qris_image_url || "");
  }, [editing, store]);

  useEffect(() => {
    if (!editing) return;
    let active = true;
    const code = REGION_TO_CODE[region];
    if (!code) {
      setVillages([]);
      return;
    }
    fetchVillages(code)
      .then((list) => {
        if (active) setVillages(list);
      })
      .catch(() => {
        if (active) setVillages([]);
      });
    return () => {
      active = false;
    };
  }, [editing, region]);

  const normalizeWa = (value: string) => {
    const digits = value.replace(/[^\d]/g, "");
    if (!digits) return "";
    if (digits.startsWith("62")) return digits;
    if (digits.startsWith("0")) return `62${digits.slice(1)}`;
    if (digits.startsWith("8")) return `62${digits}`;
    return digits;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ownerName.trim().length < 2) {
      onNotify("Nama pemilik minimal 2 karakter.", "error");
      return;
    }
    if (businessName.trim().length < 2) {
      onNotify("Nama usaha/toko minimal 2 karakter.", "error");
      return;
    }
    const wa = normalizeWa(whatsapp);
    if (!wa || wa.length < 10 || wa.length > 15) {
      onNotify("Nomor WhatsApp toko tidak valid (10-15 digit, format 08xxx/628xxx).", "error");
      return;
    }
    if (paymentMethod === "qris" && !qrisImageUrl) {
      onNotify("Upload foto QRIS atau pilih Belum Punya QRIS.", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await api.updateMyUmkmStore({
        ownerName: ownerName.trim(),
        businessName: businessName.trim(),
        category,
        region,
        village: village || null,
        whatsapp: wa,
        paymentMethod,
        qrisImageUrl: paymentMethod === "qris" ? qrisImageUrl : null,
      });
      onStoreUpdated(res.store);
      setEditing(false);
      onNotify(res.message || "Profil toko berhasil diperbarui.", "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal memperbarui profil toko.", "error");
    } finally {
      setSaving(false);
    }
  };

  const categoryOptions = BUSINESS_CATEGORIES.includes(category)
    ? BUSINESS_CATEGORIES
    : [category, ...BUSINESS_CATEGORIES];
  const regionOptions = PANGKEP_REGIONS.includes(region) ? PANGKEP_REGIONS : [region, ...PANGKEP_REGIONS];

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-[#172B25]/8 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#047857]">Profil Mitra UMKM</p>
            <h2 className="mt-1 text-xl font-extrabold text-[#172B25]">
              {store.business_name}
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              {store.category} · Kec. {store.region} · {store.owner_name}
            </p>
            <p className="text-xs text-[#64748B]">
              WhatsApp toko:{" "}
              {store.whatsapp ? (
                <a
                  href={`https://wa.me/${store.whatsapp}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#047857] underline"
                >
                  {store.whatsapp}
                </a>
              ) : (
                "Belum diisi"
              )}
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${badge.className}`}>
            {badge.label}
          </span>
        </div>

        {store.status !== "approved" && (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-800">
            Toko Anda sedang menunggu persetujuan Admin. Produk belum bisa dipajang ke pembeli
            sampai status toko terverifikasi. Anda tetap bisa melengkapi profil toko dan nomor
            WhatsApp di bawah.
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#047857]/25 px-5 text-sm font-bold text-[#047857] hover:bg-[#ECFDF5]"
          >
            <Pencil className="h-4 w-4" />
            <span>{editing ? "Tutup Form Edit" : "Edit Toko Saya"}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowProducts(true)}
            disabled={store.status !== "approved"}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#047857] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Package className="h-4 w-4" />
            <span>Kelola Produk Saya</span>
          </button>
          {linkedPlace && (
            <button
              type="button"
              onClick={() => onSelectPlace(linkedPlace)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#047857]/25 px-5 text-sm font-bold text-[#047857] hover:bg-[#ECFDF5]"
            >
              <MapPin className="h-4 w-4" />
              <span>Lihat Halaman Toko</span>
            </button>
          )}
        </div>

        {editing && (
          <form onSubmit={handleSave} className="mt-5 grid grid-cols-1 gap-4 rounded-2xl bg-[#FAFAFC] p-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-[#172B25]">Nama Pemilik</label>
              <input
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3.5 text-sm focus:border-[#059669] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-[#172B25]">Nama Usaha / Toko</label>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3.5 text-sm focus:border-[#059669] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-[#172B25]">Kategori Usaha</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3 text-sm focus:border-[#059669] focus:outline-none"
              >
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-[#172B25]">Kecamatan Pangkep</label>
              <select
                value={region}
                onChange={(e) => {
                  setRegion(e.target.value);
                  setVillage("");
                }}
                className="mt-1 h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3 text-sm focus:border-[#059669] focus:outline-none"
              >
                {regionOptions.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-[#172B25]">Desa/Kelurahan</label>
              <select
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                className="mt-1 h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3 text-sm focus:border-[#059669] focus:outline-none"
              >
                <option value="">Pilih Desa/Kelurahan (opsional)</option>
                {village && !villages.some((v) => v.name === village) && (
                  <option value={village}>{village}</option>
                )}
                {villages.map((v) => (
                  <option key={v.code} value={v.name}>
                    {v.type} {v.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-[#172B25]">Nomor WhatsApp Toko</label>
              <input
                type="tel"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                onBlur={() => setWhatsapp(normalizeWa(whatsapp))}
                placeholder="0812xxxxxxx"
                className="mt-1 h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3.5 text-sm focus:border-[#059669] focus:outline-none"
              />
              <p className="mt-1 text-[10px] text-[#64748B]">
                Nomor ini tampil di halaman toko dan dipakai tombol pesan WhatsApp pembeli. Format otomatis {whatsapp ? normalizeWa(whatsapp) : "628..."}.
              </p>
            </div>
            <div className="sm:col-span-2">
              <span className="text-xs font-bold text-[#172B25]">Pembayaran Toko</span>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {[
                  { id: "qris" as const, label: "Punya QRIS", icon: QrCode },
                  { id: "bayar_nanti" as const, label: "Belum Punya QRIS (Bayar Nanti/COD)", icon: DoorClosed },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = paymentMethod === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPaymentMethod(opt.id)}
                      className={`flex min-h-[46px] items-center gap-2 rounded-xl border px-3 text-xs font-bold ${
                        active
                          ? "border-[#059669] bg-[#ECFDF5] text-[#047857]"
                          : "border-[#172B25]/12 bg-white text-[#64748B]"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              {paymentMethod === "qris" && (
                <div className="mt-3">
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-[#059669]/30 bg-[#ECFDF5] px-4 text-xs font-bold text-[#047857]">
                    <ImagePlus className="h-4 w-4" />
                    <span>{qrisImageUrl ? "Ganti Foto QRIS" : "Upload Foto QRIS"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        try {
                          setQrisImageUrl(await compressImageFile(f));
                          onNotify("Foto QRIS terkompresi dan siap.", "success");
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : "Gagal memproses foto QRIS", "error");
                        }
                      }}
                    />
                  </label>
                  {qrisImageUrl && (
                    <img
                      src={qrisImageUrl}
                      alt="QRIS toko"
                      onError={imageFallbackHandler(PRODUCT_FALLBACK)}
                      className="mt-2 h-36 w-36 rounded-xl object-cover"
                    />
                  )}
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#047857] disabled:opacity-60"
              >
                {saving ? "Menyimpan..." : "Simpan Perubahan Toko"}
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="inline-flex min-h-[44px] items-center rounded-full border border-[#172B25]/12 px-5 text-sm font-semibold text-[#64748B]"
              >
                Batal
              </button>
            </div>
          </form>
        )}
      </section>

      {showProducts && store.status === "approved" && (
        <ProductManager store={store} onNotify={onNotify} />
      )}
    </div>
  );
}

function ProductManager({
  store,
  onNotify,
}: {
  store: UmkmProfile;
  onNotify: (msg: string, type?: "success" | "error") => void;
}) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [unit, setUnit] = useState("porsi");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState(IMAGE_PRESETS[0].url);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editPrice, setEditPrice] = useState("");
  const [editAvailable, setEditAvailable] = useState(true);

  useEffect(() => {
    api
      .getMyUmkmStore()
      .then((res) => setProducts(res.products))
      .catch((err) => onNotify(err instanceof Error ? err.message : "Gagal memuat produk", "error"))
      .finally(() => setLoading(false));
  }, [onNotify]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.createProduct({
        name,
        price: Number(price),
        unit,
        description,
        imageUrl,
        isAvailable: true,
      });
      setProducts(res.products);
      setName("");
      setPrice("");
      setDescription("");
      onNotify("Produk baru tersimpan di database Turso.", "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menambah produk", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (product: Product) => {
    setSaving(true);
    try {
      const res = await api.updateProduct(product.id, {
        price: Number(editPrice),
        isAvailable: editAvailable,
      });
      setProducts(res.products);
      setEditingId(null);
      onNotify("Produk diperbarui.", "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal memperbarui produk", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await api.deleteProduct(id);
      setProducts(res.products);
      onNotify("Produk dihapus.", "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menghapus produk", "error");
    }
  };

  return (
    <section className="space-y-5 rounded-3xl border border-[#059669]/20 bg-white p-6">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#172B25]">
          <Package className="h-5 w-5 text-[#047857]" />
          Kelola Produk Toko
        </h2>
        <p className="mt-1 text-xs text-[#64748B]">
          Daftar produk {store.business_name}. Semua perubahan langsung disimpan ke database.
        </p>
      </div>

      <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 rounded-2xl bg-[#FAFAFC] p-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="text-xs font-bold text-[#172B25]">Nama Produk</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Dange Kering Kemasan"
            className="mt-1 h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3.5 text-sm focus:border-[#059669] focus:outline-none"
          />
        </div>
        <div>
          <label className="text-xs font-bold text-[#172B25]">Harga (Rp)</label>
          <input
            type="number"
            min={0}
            required
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="25000"
            className="mt-1 h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3.5 text-sm focus:border-[#059669] focus:outline-none"
          />
        </div>
        <div>
          <label className="text-xs font-bold text-[#172B25]">Satuan</label>
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            className="mt-1 h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3 text-sm focus:border-[#059669] focus:outline-none"
          >
            {["porsi", "bungkus", "kotak", "bijian", "keranjang"].map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="text-xs font-bold text-[#172B25]">Deskripsi Singkat</label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Rasa, isi kemasan, atau catatan produksi"
            className="mt-1 h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3.5 text-sm focus:border-[#059669] focus:outline-none"
          />
        </div>
        <div className="sm:col-span-2">
          <span className="text-xs font-bold text-[#172B25]">Foto Produk</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {IMAGE_PRESETS.map((preset) => (
              <button
                key={preset.url}
                type="button"
                onClick={() => setImageUrl(preset.url)}
                className={`overflow-hidden rounded-xl border-2 transition-colors ${
                  imageUrl === preset.url ? "border-[#059669]" : "border-transparent"
                }`}
              >
                <img
                  src={preset.url}
                  alt={preset.label}
                  onError={imageFallbackHandler(PRODUCT_FALLBACK)}
                  referrerPolicy="no-referrer"
                  className="h-14 w-20 object-cover"
                />
              </button>
            ))}
          </div>
        </div>
        <div className="sm:col-span-2">
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-[#059669]/30 bg-[#ECFDF5] px-4 text-xs font-bold text-[#047857]">
            <ImagePlus className="h-4 w-4" />
            <span>Upload Foto Produk Sendiri</span>
            <input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { setImageUrl(await compressImageFile(f)); onNotify("Foto produk terkompresi (maks 1000px).", "success"); } catch (err) { onNotify(err instanceof Error ? err.message : "Gagal mengompres foto", "error"); } }} />
          </label>
          {imageUrl.startsWith("data:") && <img src={imageUrl} alt="Pratinjau foto produk" onError={imageFallbackHandler(PRODUCT_FALLBACK)} className="mt-2 h-24 w-36 rounded-xl object-cover" />}
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#047857] disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            <span>{saving ? "Menyimpan..." : "Tambah Produk"}</span>
          </button>
        </div>
      </form>

      <div className="space-y-2">
        {loading ? (
          <p className="text-sm text-[#64748B]">Memuat produk...</p>
        ) : products.length === 0 ? (
          <p className="rounded-xl bg-[#FAFAFC] px-4 py-5 text-center text-sm text-[#64748B]">
            Belum ada produk. Tambahkan produk pertama Anda di atas.
          </p>
        ) : (
          products.map((product) => (
            <div
              key={product.id}
              className="flex flex-col gap-3 rounded-2xl border border-[#172B25]/8 p-3 sm:flex-row sm:items-center"
            >
              <img
                src={product.image_url || IMAGE_PRESETS[0].url}
                alt={product.name}
                onError={imageFallbackHandler(PRODUCT_FALLBACK)}
                referrerPolicy="no-referrer"
                className="h-16 w-24 shrink-0 rounded-xl object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#172B25]">{product.name}</p>
                <p className="text-xs text-[#64748B]">
                  {formatRupiah(product.price)} / {product.unit}
                  {product.description ? ` · ${product.description}` : ""}
                </p>
                <span
                  className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    product.is_available ? "bg-[#D1FAE5] text-[#047857]" : "bg-[#FAFAFC] text-[#64748B]"
                  }`}
                >
                  {product.is_available ? "Tersedia" : "Stok habis"}
                </span>
              </div>

              {editingId === product.id ? (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="h-10 w-28 rounded-xl border border-[#172B25]/12 px-3 text-sm focus:border-[#059669] focus:outline-none"
                  />
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#172B25]">
                    <input
                      type="checkbox"
                      checked={editAvailable}
                      onChange={(e) => setEditAvailable(e.target.checked)}
                      className="h-4 w-4 accent-[#059669]"
                    />
                    Tersedia
                  </label>
                  <button
                    type="button"
                    onClick={() => handleUpdate(product)}
                    className="min-h-[36px] rounded-full bg-[#059669] px-3 text-xs font-bold text-white"
                  >
                    Simpan
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="min-h-[36px] rounded-full border border-[#172B25]/12 px-3 text-xs font-semibold text-[#64748B]"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={`Edit ${product.name}`}
                    onClick={() => {
                      setEditingId(product.id);
                      setEditPrice(String(product.price));
                      setEditAvailable(Boolean(product.is_available));
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#172B25]/12 text-[#172B25] hover:bg-[#ECFDF5]"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Hapus ${product.name}`}
                    onClick={() => handleDelete(product.id)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
}

function AdminUmkmPanel({
  places,
  onNotify,
  onRefreshPublicData,
}: {
  places: Place[];
  onNotify: (msg: string, type?: "success" | "error") => void;
  onRefreshPublicData?: () => Promise<void>;
}) {
  const [partners, setPartners] = useState<
    Array<UmkmProfile & { owner_email: string; product_count: number }>
  >([]);
  const [users, setUsers] = useState<
    Array<{
      id: number;
      name: string;
      email: string;
      role: string;
      phone: string | null;
      business_name: string | null;
      umkm_status: string | null;
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<"users" | "partners">("partners");

  const load = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const [partnerRes, userRes] = await Promise.all([
        api.getAdminUmkmPartners(),
        api.getAdminUsers(),
      ]);
      setPartners(partnerRes.partners ?? []);
      setUsers(userRes.users ?? []);
      setLoadError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memuat data admin";
      setLoadError(msg);
      onNotify(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(true);
    // Muat ulang otomatis berkala agar pendaftar baru langsung terlihat.
    const timer = window.setInterval(() => { void load(); }, 20000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateStatus = async (id: number, status: "approved" | "inactive") => {
    try {
      const res = await api.updateUmkmStatus(id, status);
      onNotify(
        status === "approved" ? "Toko diverifikasi dan tampil di katalog publik." : res.message,
        "success"
      );
      await load();
      if (status === "approved") await onRefreshPublicData?.();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal mengubah status toko", "error");
    }
  };

  const wisataCount = places.filter((p) => p.kind === "destination").length;
  const umkmCount = places.filter((p) => p.kind === "umkm").length;
  const pendingCount = partners.filter((p) => p.status === "pending").length;

  return (
    <section className="space-y-5">
      <div className="rounded-3xl bg-[#064E3B] p-6 text-white">
        <p className="flex items-center gap-2 text-xs font-semibold text-[#A7F3D0]">
          <Shield className="h-4 w-4" />
          Dashboard Admin ExplorePangkep
        </p>
        <h2 className="mt-1 text-2xl font-extrabold">Kelola Pengguna & Mitra UMKM</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Destinasi Wisata", value: wisataCount },
            { label: "UMKM di Katalog", value: umkmCount },
            { label: "Mitra Terdaftar", value: partners.length },
            { label: "Menunggu Verifikasi", value: pendingCount },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl bg-white/10 p-3">
              <p className="text-[11px] text-[#D1FAE5]">{stat.label}</p>
              <p className="mt-1 text-xl font-extrabold tabular-nums">{stat.value}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-1 gap-2 rounded-xl bg-white p-1">
          {[
            { id: "partners" as const, label: `Mitra UMKM (${partners.length})` },
            { id: "users" as const, label: `Pengguna (${users.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[40px] flex-1 rounded-lg text-xs font-bold ${
                tab === t.id ? "bg-[#047857] text-white" : "text-[#64748B]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void load(true)}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#172B25]/10 bg-white px-4 text-xs font-bold text-[#172B25] hover:bg-[#FAFAFC]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Muat Ulang
        </button>
      </div>

      {loadError && !loading && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
          <p className="font-bold">Data admin gagal dimuat: {loadError}</p>
          <button
            type="button"
            onClick={() => void load(true)}
            className="mt-2 inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#075B43] px-4 font-bold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Coba Lagi
          </button>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-[#64748B]">Memuat data...</p>
      ) : tab === "partners" ? (
        <div className="space-y-2">
          {partners.length === 0 ? (
            <p className="rounded-2xl bg-white p-6 text-center text-sm text-[#64748B]">
              Belum ada mitra UMKM terdaftar.
            </p>
          ) : (
            partners.map((partner) => {
              const badge = statusBadge(partner.status);
              return (
                <div
                  key={partner.id}
                  className="flex flex-col gap-3 rounded-2xl border border-[#172B25]/8 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-[#172B25]">{partner.business_name}</p>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.className}`}>
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B]">
                      {partner.owner_name} · {partner.category} · Kec. {partner.region} ·{" "}
                      {partner.owner_email}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      WhatsApp {partner.whatsapp} · {partner.product_count} produk
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {partner.status !== "approved" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(partner.id, "approved")}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#059669] px-4 text-xs font-bold text-white hover:bg-[#047857]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Setujui
                      </button>
                    )}
                    {partner.status === "approved" && (
                      <button
                        type="button"
                        onClick={() => updateStatus(partner.id, "inactive")}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-red-200 px-4 text-xs font-bold text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Nonaktifkan
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#172B25]/8 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#172B25]/8 bg-[#FAFAFC] text-xs text-[#64748B]">
              <tr>
                <th className="px-4 py-3 font-semibold">Nama</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold">Peran</th>
                <th className="px-4 py-3 font-semibold">Toko</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#172B25]/6">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3">
                    <span className="font-semibold text-[#172B25]">{u.name}</span>
                    <span className="block text-[11px] text-[#64748B]">
                      {u.phone || "Tanpa WhatsApp"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">{u.email}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#047857]">
                      {u.role === "admin" ? (
                        <Shield className="h-3 w-3" />
                      ) : u.role === "umkm" ? (
                        <Store className="h-3 w-3" />
                      ) : (
                        <Users className="h-3 w-3" />
                      )}
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">
                    {u.business_name || "-"}
                    {u.umkm_status ? ` (${u.umkm_status})` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="flex items-center gap-1.5 text-[11px] text-[#64748B]">
        <Clock className="h-3.5 w-3.5" />
        Setujui toko baru agar produknya tampil di katalog pembeli.
      </p>
    </section>
  );
}
