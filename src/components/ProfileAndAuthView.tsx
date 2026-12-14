import { useState } from "react";
import {
  Calendar,
  ChevronRight,
  Heart,
  HelpCircle,
  History,
  Info,
  LogOut,
  MapPin,
  Shield,
  SlidersHorizontal,
  User,
} from "lucide-react";
import { api, setAuthToken } from "../api";
import type { AppPage, Place, SavedItinerary, UserProfile } from "../types";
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
  onNotify,
}: ProfileAndAuthViewProps) {
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [regPrefs, setRegPrefs] = useState<string[]>(["alam", "kuliner"]);
  const [submitting, setSubmitting] = useState(false);
  const [showMatcher, setShowMatcher] = useState(false);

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

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (authMode === "register") {
        const res = await api.register({ name, email, password, preferences: regPrefs });
        setAuthToken(res.token);
        onAuthSuccess(res.user, res.token);
        onNotify(`Selamat datang, ${res.user.name}!`, "success");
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

  if (!user) {
    return (
      <div className="mx-auto grid max-w-4xl grid-cols-1 gap-8 pb-12 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#EAF4EF] text-[#075B43]">
              <User className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-[#172B25]">Halo, Traveler!</h1>
              <p className="text-xs text-[#64748B]">
                Jelajahi lebih banyak keindahan Pangkep bersama kami.
              </p>
            </div>
          </div>

          {/* Highlighted Favorites Card */}
          <button
            type="button"
            onClick={() => onNavigate("favorites")}
            className="flex w-full items-center justify-between gap-4 rounded-2xl bg-[#075B43] p-4 text-left text-white shadow-md hover:bg-[#054533]"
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
                <p className="text-xs text-[#EAF4EF] tabular-nums">
                  {favoriteIds.length} tempat tersimpan
                </p>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-[#EAF4EF]" />
          </button>

          {/* Clean Tap List Menu */}
          <div className="divide-y divide-[#172B25]/8 overflow-hidden rounded-2xl border border-[#172B25]/8 bg-white">
            {[
              {
                label: "Sesuaikan Minat Wisata",
                icon: SlidersHorizontal,
                onClick: () => setShowMatcher(true),
              },
              {
                label: "Budaya, Event & Hidden Gems",
                icon: Calendar,
                onClick: () => onNavigate("culture"),
              },
              {
                label: "Kontribusi UMKM & Wisata",
                icon: MapPin,
                onClick: () => onNavigate("contribute"),
              },
              {
                label: "Tentang Aplikasi",
                icon: Info,
                onClick: () => onNavigate("about"),
              },
              {
                label: "Pusat Bantuan",
                icon: HelpCircle,
                onClick: () => onNavigate("help"),
              },
              {
                label: "Dashboard Admin",
                icon: Shield,
                onClick: () => onNavigate("admin"),
              },
            ].map((row) => {
              const Icon = row.icon;
              return (
                <button
                  key={row.label}
                  type="button"
                  onClick={row.onClick}
                  className="flex min-h-[52px] w-full items-center justify-between px-4 text-sm font-semibold text-[#172B25] hover:bg-[#F5F5F0]"
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 text-[#075B43]" />
                    {row.label}
                  </span>
                  <ChevronRight className="h-4 w-4 text-[#64748B]" />
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-3xl border border-[#172B25]/8 bg-white p-6 shadow-sm md:p-8 lg:col-span-7">
          <h2 className="text-lg font-extrabold text-[#172B25]">
            Masuk atau Buat Akun
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Sinkronkan tempat favorit, riwayat itinerary, dan kontribusi Anda ke database.
          </p>

          <div className="mt-4 flex gap-2 rounded-xl bg-[#F8FAF9] p-1">
            <button
              type="button"
              onClick={() => setAuthMode("login")}
              className={`min-h-[40px] flex-1 rounded-lg text-xs font-bold transition-colors ${
                authMode === "login" ? "bg-[#047857] text-white" : "text-[#64748B]"
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => setAuthMode("register")}
              className={`min-h-[40px] flex-1 rounded-lg text-xs font-bold transition-colors ${
                authMode === "register" ? "bg-[#047857] text-white" : "text-[#64748B]"
              }`}
            >
              Daftar Akun Baru
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
            {authMode === "register" && (
              <div>
                <label className="text-xs font-bold text-[#172B25]">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama Anda"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#047857] focus:bg-white focus:outline-none"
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
                className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#047857] focus:bg-white focus:outline-none"
              />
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
                className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#047857] focus:bg-white focus:outline-none"
              />
            </div>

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
                  ? "Buat Akun ExplorePangkep"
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

  return (
    <div className="space-y-8 pb-12">
      {/* User Header + Prominent Destinasi Favorit Banner */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex flex-col justify-between gap-4 rounded-3xl border border-[#172B25]/8 bg-white p-6 lg:col-span-7">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#EAF4EF] text-[#075B43]">
              <User className="h-7 w-7" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-[#172B25]">Halo, {user.name}!</h1>
              <p className="text-xs text-[#64748B]">{user.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowMatcher(true)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#EAF4EF] px-4 text-xs font-bold text-[#075B43]"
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
              <span>Keluar</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate("favorites")}
          className="flex items-center justify-between gap-4 rounded-3xl bg-[#075B43] p-6 text-left text-white shadow-md hover:bg-[#054533] lg:col-span-5"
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
              <p className="mt-0.5 text-sm text-[#EAF4EF] tabular-nums">
                {favoritePlaces.length} tempat tersimpan
              </p>
            </div>
          </div>
          <ChevronRight className="h-6 w-6 text-[#EAF4EF]" />
        </button>
      </div>

      {/* Category Preferences */}
      <section className="rounded-3xl border border-[#172B25]/8 bg-white p-6">
        <h2 className="text-base font-bold text-[#172B25]">Minat Eksplorasi Anda</h2>
        <p className="mt-1 text-xs text-[#64748B]">
          Menentukan urutan rekomendasi utama di Beranda.
        </p>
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
                    ? "bg-[#075B43] text-white"
                    : "bg-[#F5F5F0] text-[#64748B] hover:text-[#172B25]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Clean Menu Rows */}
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
            label: "Tentang Aplikasi",
            icon: Info,
            onClick: () => onNavigate("about"),
          },
          {
            label: "Pusat Bantuan",
            icon: HelpCircle,
            onClick: () => onNavigate("help"),
          },
          {
            label: "Panel Admin",
            icon: Shield,
            onClick: () => onNavigate("admin"),
          },
        ].map((row) => {
          const Icon = row.icon;
          return (
            <button
              key={row.label}
              type="button"
              onClick={row.onClick}
              className="flex min-h-[56px] w-full items-center justify-between px-6 text-sm font-semibold text-[#172B25] hover:bg-[#F5F5F0]"
            >
              <span className="flex items-center gap-3.5">
                <Icon className="h-4 w-4 text-[#075B43]" />
                {row.label}
              </span>
              <ChevronRight className="h-4 w-4 text-[#64748B]" />
            </button>
          );
        })}
      </section>

      {/* Saved Places Preview */}
      {favoritePlaces.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#172B25]">
              <Heart className="h-5 w-5 text-[#075B43]" />
              <span>Disimpan Terbaru</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("favorites")}
              className="text-xs font-bold text-[#075B43]"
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
