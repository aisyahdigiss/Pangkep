import { useEffect, useState } from "react";
import {
  Calendar,
  Check,
  Edit3,
  Eye,
  Lock,
  Plus,
  Shield,
  Star,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { api, getAdminToken, setAdminToken } from "../api";
import type { Category, Contribution, Place, RegionalEvent, Review } from "../types";
import { compressImageFile, imageFallbackHandler } from "../lib/imageCompress";

interface AdminDashboardViewProps {
  categories: Category[];
  onRefreshPublicData: () => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

export function AdminDashboardView({
  categories,
  onRefreshPublicData,
  onNotify,
}: AdminDashboardViewProps) {
  const [hasToken, setHasToken] = useState<boolean>(Boolean(getAdminToken()));
  const [bootstrap, setBootstrap] = useState<{
    hasPasscodeEnv: boolean;
    isClaimed: boolean;
  } | null>(null);
  const [passcode, setPasscode] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<
    "overview" | "places" | "events" | "contributions" | "reviews" | "users"
  >("overview");

  const [overview, setOverview] = useState<{
    stats: {
      destinations: number;
      culinary: number;
      umkm: number;
      eventsCount: number;
      users: number;
      pendingContributions: number;
      pendingReviews: number;
      itinerariesSaved: number;
      totalViews: number;
    };
    places: Place[];
    events: RegionalEvent[];
    users: Array<{ id: number; name: string; email: string; role: string; created_at: string }>;
    contributions: Contribution[];
    reviews: Review[];
  } | null>(null);

  // Place Modal State
  const [editingPlace, setEditingPlace] = useState<Place | null>(null);
  const [creatingPlace, setCreatingPlace] = useState<boolean>(false);
  const [formName, setFormName] = useState("");
  const [formKind, setFormKind] = useState<"destination" | "culinary" | "umkm">("destination");
  const [formCatSlug, setFormCatSlug] = useState("wisata-alam");
  const [formRegion, setFormRegion] = useState("Balocci");
  const [formAddress, setFormAddress] = useState("");
  const [formSummary, setFormSummary] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formHours, setFormHours] = useState("");
  const [formHoursVerified, setFormHoursVerified] = useState(false);
  const [formTicket, setFormTicket] = useState("");
  const [formTicketVerified, setFormTicketVerified] = useState(false);
  const [formImageUrl, setFormImageUrl] = useState("");
  const [formPopular, setFormPopular] = useState(false);
  const [formLocalGem, setFormLocalGem] = useState(false);

  // Event Modal State
  const [editingEvent, setEditingEvent] = useState<RegionalEvent | null>(null);
  const [creatingEvent, setCreatingEvent] = useState(false);
  const [evTitle, setEvTitle] = useState("");
  const [evCategory, setEvCategory] = useState("Budaya & Tradisi");
  const [evDate, setEvDate] = useState("");
  const [evLocation, setEvLocation] = useState("");
  const [evRegion, setEvRegion] = useState("Pangkajene");
  const [evDescription, setEvDescription] = useState("");
  const [evImageUrl, setEvImageUrl] = useState("");
  const [evIsDemo, setEvIsDemo] = useState(false);

  // Category creation
  const [catName, setCatName] = useState("");
  const [catGroup, setCatGroup] = useState<"wisata" | "kuliner" | "umkm">("wisata");
  const [catDesc, setCatDesc] = useState("");

  useEffect(() => {
    api
      .getAdminBootstrapStatus()
      .then(setBootstrap)
      .catch(() => {});
  }, []);

  const loadOverview = async () => {
    try {
      const data = await api.getAdminOverview();
      setOverview(data);
    } catch (err) {
      setAdminToken(null);
      setHasToken(false);
      onNotify(
        err instanceof Error ? err.message : "Sesi admin berakhir, silakan masuk kembali.",
        "error"
      );
    }
  };

  useEffect(() => {
    if (hasToken) {
      loadOverview();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasToken]);

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    try {
      if (bootstrap && !bootstrap.hasPasscodeEnv && !bootstrap.isClaimed) {
        const res = await api.claimAdmin(passcode);
        setAdminToken(res.token);
        setHasToken(true);
        onNotify(res.message, "success");
      } else {
        const res = await api.adminLogin(passcode);
        setAdminToken(res.token);
        setHasToken(true);
        onNotify("Berhasil masuk ke Panel Admin.", "success");
      }
      setPasscode("");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Autentikasi admin gagal", "error");
    } finally {
      setAuthLoading(false);
    }
  };

  const openCreateModal = () => {
    setEditingPlace(null);
    setCreatingPlace(true);
    setFormName("");
    setFormKind("destination");
    setFormCatSlug("wisata-alam");
    setFormRegion("Balocci");
    setFormAddress("");
    setFormSummary("");
    setFormDescription("");
    setFormHours("");
    setFormHoursVerified(false);
    setFormTicket("");
    setFormTicketVerified(false);
    setFormImageUrl("");
    setFormPopular(false);
    setFormLocalGem(false);
  };

  const openEditModal = (p: Place) => {
    setCreatingPlace(false);
    setEditingPlace(p);
    setFormName(p.name);
    setFormKind(p.kind);
    setFormCatSlug(p.category_slug);
    setFormRegion(p.region);
    setFormAddress(p.address);
    setFormSummary(p.summary);
    setFormDescription(p.description);
    setFormHours(p.opening_hours || "");
    setFormHoursVerified(Boolean(p.hours_verified));
    setFormTicket(p.ticket_info || "");
    setFormTicketVerified(Boolean(p.ticket_verified));
    setFormImageUrl(p.image_url);
    setFormPopular(Boolean(p.is_popular));
    setFormLocalGem(Boolean(p.is_local_gem));
  };

  const handleSavePlace = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const catLabel =
        categories.find((c) => c.slug === formCatSlug)?.name || formCatSlug;
      if (creatingPlace) {
        await api.adminCreatePlace({
          name: formName,
          kind: formKind,
          categorySlug: formCatSlug,
          categoryLabel: catLabel,
          region: formRegion,
          address: formAddress,
          summary: formSummary,
          description: formDescription,
          openingHours: formHours || null,
          hoursVerified: formHoursVerified,
          ticketInfo: formTicket || null,
          ticketVerified: formTicketVerified,
          imageUrl: formImageUrl || undefined,
          isPopular: formPopular,
          isLocalGem: formLocalGem,
          isDemo: false,
        });
        onNotify("Tempat baru berhasil ditambahkan.", "success");
      } else if (editingPlace) {
        await api.adminUpdatePlace(editingPlace.id, {
          name: formName,
          region: formRegion,
          address: formAddress,
          summary: formSummary,
          description: formDescription,
          openingHours: formHours || null,
          hoursVerified: formHoursVerified,
          ticketInfo: formTicket || null,
          ticketVerified: formTicketVerified,
          imageUrl: formImageUrl || undefined,
          isPopular: formPopular,
          isLocalGem: formLocalGem,
        });
        onNotify("Data tempat berhasil diperbarui.", "success");
      }
      setCreatingPlace(false);
      setEditingPlace(null);
      await Promise.all([loadOverview(), onRefreshPublicData()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menyimpan tempat", "error");
    }
  };

  const handleImageFile = async (file: File | undefined, target: "place" | "event") => {
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      if (target === "place") setFormImageUrl(dataUrl); else setEvImageUrl(dataUrl);
      onNotify("Foto terkompresi (maks 1000px, kualitas 0.8).", "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal mengompres foto", "error");
    }
  };

  const openCreateEventModal = () => {
    setEditingEvent(null);
    setCreatingEvent(true);
    setEvTitle("");
    setEvCategory("Budaya & Tradisi");
    setEvDate("");
    setEvLocation("");
    setEvRegion("Pangkajene");
    setEvDescription("");
    setEvImageUrl("");
    setEvIsDemo(false);
  };

  const openEditEventModal = (ev: RegionalEvent) => {
    setCreatingEvent(false);
    setEditingEvent(ev);
    setEvTitle(ev.title);
    setEvCategory(ev.category);
    setEvDate(ev.event_date);
    setEvLocation(ev.location);
    setEvRegion(ev.region);
    setEvDescription(ev.description);
    setEvImageUrl(ev.image_url);
    setEvIsDemo(ev.is_demo === 1);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (creatingEvent) {
        await api.adminCreateEvent({
          title: evTitle,
          category: evCategory,
          eventDate: evDate,
          location: evLocation,
          region: evRegion,
          description: evDescription,
          imageUrl: evImageUrl || undefined,
          isDemo: evIsDemo,
        });
        onNotify("Event baru berhasil ditambahkan.", "success");
      } else if (editingEvent) {
        await api.adminUpdateEvent(editingEvent.id, {
          title: evTitle,
          category: evCategory,
          eventDate: evDate,
          location: evLocation,
          region: evRegion,
          description: evDescription,
          imageUrl: evImageUrl || undefined,
        });
        onNotify("Data event berhasil diperbarui.", "success");
      }
      setCreatingEvent(false);
      setEditingEvent(null);
      await Promise.all([loadOverview(), onRefreshPublicData()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menyimpan event", "error");
    }
  };

  if (!hasToken) {
    const isFirstRunSetup =
      bootstrap && !bootstrap.hasPasscodeEnv && !bootstrap.isClaimed;

    return (
      <div className="mx-auto max-w-md py-10">
        <div className="rounded-3xl border border-[#172B25]/8 bg-white p-8 shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#064E3B] text-white">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-[#172B25]">
            {isFirstRunSetup ? "Aktivasi Passcode Admin" : "Masuk Dashboard Admin"}
          </h1>
          <p className="mt-2 text-sm text-[#64748B]">
            {isFirstRunSetup
              ? "Buat passcode admin pertama untuk mengelola destinasi, kuliner, UMKM, verifikasi kontribusi, dan moderasi ulasan."
              : "Masukkan passcode admin untuk mengakses pengelolaan data ExplorePangkep."}
          </p>

          <form onSubmit={handleAdminAuth} className="mt-6 space-y-4">
            <div>
              <label className="text-xs font-bold text-[#172B25]">Passcode Admin</label>
              <input
                type="password"
                required
                minLength={6}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm focus:border-[#047857] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={authLoading}
              className="min-h-[46px] w-full rounded-xl bg-[#064E3B] text-sm font-bold text-white hover:bg-[#047857] disabled:opacity-60"
            >
              {authLoading
                ? "Memverifikasi..."
                : isFirstRunSetup
                  ? "Aktifkan & Masuk Admin"
                  : "Masuk Panel Admin"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12">
      {/* Admin Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="flex items-center gap-1.5 text-xs font-semibold text-[#047857]">
            <Shield className="h-4 w-4" />
            Dashboard Pengelola ExplorePangkep
          </span>
          <h1 className="mt-1 text-2xl font-extrabold text-[#172B25] md:text-3xl">
            Manajemen Pariwisata & Ekonomi Lokal
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#064E3B] px-4 text-xs font-bold text-white hover:bg-[#047857]"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Data Baru</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAdminToken(null);
              setHasToken(false);
            }}
            className="min-h-[42px] rounded-xl border border-[#172B25]/12 bg-white px-4 text-xs font-semibold text-[#64748B] hover:text-[#172B25]"
          >
            Kunci Panel
          </button>
        </div>
      </div>

      {/* Admin Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#172B25]/8 pb-3">
        {[
          { id: "overview", label: "Ringkasan & Statistik" },
          {
            id: "contributions",
            label: `Verifikasi Kontribusi (${overview?.stats.pendingContributions ?? 0})`,
          },
          {
            id: "reviews",
            label: `Moderasi Ulasan (${overview?.stats.pendingReviews ?? 0})`,
          },
          { id: "places", label: "Kelola Destinasi, Kuliner & UMKM" },
          {
            id: "events",
            label: `Kelola Event & Festival (${overview?.stats.eventsCount ?? 0})`,
          },
          { id: "users", label: "Pengguna & Kategori" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`min-h-[40px] rounded-xl px-4 text-xs font-bold transition-colors ${
              tab === t.id
                ? "bg-[#075B43] text-white"
                : "bg-white text-[#64748B] hover:text-[#172B25]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {!overview ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      ) : (
        <>
          {tab === "overview" && (
            <div className="space-y-8">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
                {[
                  { label: "Destinasi Wisata", val: overview.stats.destinations },
                  { label: "Kuliner Khas", val: overview.stats.culinary },
                  { label: "UMKM Terdaftar", val: overview.stats.umkm },
                  { label: "Event & Festival", val: overview.stats.eventsCount },
                  { label: "Pengguna Terdaftar", val: overview.stats.users },
                  { label: "Kontribusi Menunggu", val: overview.stats.pendingContributions },
                  { label: "Ulasan Menunggu", val: overview.stats.pendingReviews },
                  { label: "Itinerary Tersimpan", val: overview.stats.itinerariesSaved },
                  { label: "Total Kunjungan Detail", val: overview.stats.totalViews },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl border border-[#172B25]/8 bg-white p-5"
                  >
                    <p className="text-xs text-[#64748B]">{stat.label}</p>
                    <p className="font-mono-num mt-2 text-2xl font-extrabold text-[#075B43] tabular-nums">
                      {stat.val}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-2xl border border-[#172B25]/8 bg-white p-6">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#172B25]">
                  <Eye className="h-4 w-4 text-[#047857]" />
                  <span>Top Tempat Paling Banyak Dikunjungi</span>
                </h2>
                <div className="mt-4 divide-y divide-[#172B25]/6">
                  {[...overview.places]
                    .sort((a, b) => b.view_count - a.view_count)
                    .slice(0, 6)
                    .map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between py-3 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-[#172B25]">{p.name}</p>
                          <p className="text-xs text-[#64748B]">
                            {p.category_label} · Kec. {p.region}
                          </p>
                        </div>
                        <span className="font-mono-num text-xs font-bold text-[#047857] tabular-nums">
                          {p.view_count} kunjungan
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {tab === "contributions" && (
            <div className="space-y-3">
              {overview.contributions.length === 0 ? (
                <div className="rounded-2xl bg-white p-8 text-center text-sm text-[#64748B]">
                  Belum ada kontribusi masyarakat yang masuk.
                </div>
              ) : (
                overview.contributions.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-[#172B25]/8 bg-white p-5 md:flex-row md:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                        <span className="font-bold text-[#047857]">
                          {c.contribution_type.toUpperCase()}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{c.category_label}</span>
                        <span aria-hidden="true">·</span>
                        <span>Kec. {c.region}</span>
                        <span aria-hidden="true">·</span>
                        <span>Oleh {c.submitter_name}</span>
                      </div>
                      <h3 className="text-base font-bold text-[#172B25]">{c.title}</h3>
                      <p className="text-sm text-[#64748B]">{c.description}</p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {c.status === "pending" ? (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.adminModerateContribution(c.id, "approved");
                              onNotify("Kontribusi disetujui dan dipublikasikan.", "success");
                              await Promise.all([loadOverview(), onRefreshPublicData()]);
                            }}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#064E3B] px-4 text-xs font-bold text-white hover:bg-[#047857]"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Setujui</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.adminModerateContribution(c.id, "rejected");
                              onNotify("Kontribusi ditolak.", "success");
                              await loadOverview();
                            }}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 px-4 text-xs font-bold text-red-700 hover:bg-red-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Tolak</span>
                          </button>
                        </>
                      ) : (
                        <span
                          className={`text-xs font-bold ${
                            c.status === "approved" ? "text-[#047857]" : "text-red-600"
                          }`}
                        >
                          {c.status === "approved" ? "Disetujui" : "Ditolak"}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "reviews" && (
            <div className="space-y-3">
              {overview.reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-[#172B25]/8 bg-white p-5 md:flex-row md:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[#64748B]">
                      <span className="font-bold text-[#172B25]">{rev.place_name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="flex items-center gap-0.5 font-bold text-[#047857]">
                        <Star className="h-3 w-3 fill-[#047857]" />
                        {rev.rating}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{rev.author_name}</span>
                    </div>
                    <p className="text-sm text-[#172B25]">{rev.comment}</p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {rev.status === "pending" ? (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.adminModerateReview(rev.id, "approved");
                            onNotify("Ulasan disetujui.", "success");
                            await Promise.all([loadOverview(), onRefreshPublicData()]);
                          }}
                          className="min-h-[38px] rounded-xl bg-[#064E3B] px-3.5 text-xs font-bold text-white"
                        >
                          Setujui
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.adminModerateReview(rev.id, "rejected");
                            onNotify("Ulasan ditolak.", "success");
                            await loadOverview();
                          }}
                          className="min-h-[38px] rounded-xl border border-red-200 px-3.5 text-xs font-bold text-red-700"
                        >
                          Tolak
                        </button>
                      </>
                    ) : (
                      <span
                        className={`text-xs font-bold ${
                          rev.status === "approved" ? "text-[#047857]" : "text-red-600"
                        }`}
                      >
                        {rev.status === "approved" ? "Tampil Publik" : "Ditolak"}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === "places" && (
            <div className="overflow-x-auto rounded-2xl border border-[#172B25]/8 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#172B25]/8 bg-[#F8FAF9] text-xs text-[#64748B]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Nama Tempat</th>
                    <th className="px-4 py-3 font-semibold">Jenis & Kategori</th>
                    <th className="px-4 py-3 font-semibold">Kecamatan</th>
                    <th className="px-4 py-3 font-semibold">Status Info</th>
                    <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#172B25]/6">
                  {overview.places.map((p) => (
                    <tr key={p.id} className="hover:bg-[#F8FAF9]/60">
                      <td className="px-4 py-3 font-semibold text-[#172B25]">
                        <div className="flex items-center gap-3">
                          <img
                            src={p.image_url}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            className="h-10 w-14 rounded-lg object-cover"
                          />
                          <span>{p.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#64748B]">
                        {p.kind} · {p.category_label}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#64748B]">{p.region}</td>
                      <td className="px-4 py-3 text-xs">
                        {p.is_demo === 1 ? "Estimasi" : "Terverifikasi"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Edit ${p.name}`}
                            onClick={() => openEditModal(p)}
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#172B25]/12 text-[#172B25] hover:bg-[#D1FAE5]/40"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Hapus ${p.name}`}
                            onClick={async () => {
                              await api.adminDeletePlace(p.id);
                              onNotify(`${p.name} dihapus.`, "success");
                              await Promise.all([loadOverview(), onRefreshPublicData()]);
                            }}
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {tab === "events" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#172B25]">
                    <Calendar className="h-4 w-4 text-[#075B43]" />
                    <span>Agenda Event &amp; Festival Pangkep</span>
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Kelola jadwal budaya, festival bahari, dan bazar UMKM yang tampil di halaman Budaya &amp; Event.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCreateEventModal}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#075B43] px-4 text-xs font-bold text-white hover:bg-[#054533]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Tambah Event Baru</span>
                </button>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#172B25]/8 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#172B25]/8 bg-[#F5F5F0] text-xs text-[#64748B]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Nama Event</th>
                      <th className="px-4 py-3 font-semibold">Kategori &amp; Jadwal</th>
                      <th className="px-4 py-3 font-semibold">Lokasi</th>
                      <th className="px-4 py-3 font-semibold">Status Info</th>
                      <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#172B25]/6">
                    {overview.events.map((ev) => (
                      <tr key={ev.id} className="hover:bg-[#F5F5F0]/60">
                        <td className="px-4 py-3 font-semibold text-[#172B25]">
                          <div className="flex items-center gap-3">
                            <img
                              src={ev.image_url}
                              alt={ev.title}
                              referrerPolicy="no-referrer"
                              className="h-10 w-14 rounded-lg object-cover"
                            />
                            <span>{ev.title}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#64748B]">
                          {ev.category} · {ev.event_date}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#64748B]">
                          {ev.location} (Kec. {ev.region})
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">
                          {ev.is_demo === 1 ? (
                            <span className="text-amber-800">Jadwal Estimasi</span>
                          ) : (
                            <span className="text-[#075B43]">Terverifikasi</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={`Edit ${ev.title}`}
                              onClick={() => openEditEventModal(ev)}
                              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#172B25]/12 text-[#172B25] hover:bg-[#EAF4EF]"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Hapus ${ev.title}`}
                              onClick={async () => {
                                await api.adminDeleteEvent(ev.id);
                                onNotify(`${ev.title} dihapus.`, "success");
                                await Promise.all([loadOverview(), onRefreshPublicData()]);
                              }}
                              className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {tab === "users" && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#172B25]/8 bg-white p-5">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#172B25]">
                  <Users className="h-4 w-4 text-[#047857]" />
                  <span>Daftar Pengguna ({overview.users.length})</span>
                </h2>
                <div className="mt-4 divide-y divide-[#172B25]/6 text-sm">
                  {overview.users.length === 0 ? (
                    <p className="py-4 text-xs text-[#64748B]">Belum ada pengguna terdaftar.</p>
                  ) : (
                    overview.users.map((u) => (
                      <div key={u.id} className="flex items-center justify-between py-2.5">
                        <div>
                          <p className="font-semibold text-[#172B25]">{u.name}</p>
                          <p className="text-xs text-[#64748B]">{u.email}</p>
                        </div>
                        <span className="text-xs text-[#64748B]">{u.created_at}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await api.adminCreateCategory({
                    name: catName,
                    groupType: catGroup,
                    description: catDesc,
                  });
                  setCatName("");
                  setCatDesc("");
                  onNotify("Kategori baru ditambahkan.", "success");
                  await onRefreshPublicData();
                }}
                className="space-y-4 rounded-2xl border border-[#172B25]/8 bg-white p-5"
              >
                <h2 className="text-base font-bold text-[#172B25]">Tambah Kategori Baru</h2>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Nama kategori (mis. Wisata Edukasi)"
                  className="h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm"
                />
                <select
                  value={catGroup}
                  onChange={(e) =>
                    setCatGroup(e.target.value as "wisata" | "kuliner" | "umkm")
                  }
                  className="h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                >
                  <option value="wisata">Wisata</option>
                  <option value="kuliner">Kuliner</option>
                  <option value="umkm">UMKM</option>
                </select>
                <input
                  type="text"
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Deskripsi singkat kategori"
                  className="h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm"
                />
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-[#064E3B] px-5 text-xs font-bold text-white"
                >
                  Simpan Kategori
                </button>
              </form>
            </div>
          )}
        </>
      )}

      {/* Create / Edit Place Modal */}
      {(creatingPlace || editingPlace) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => {
            setCreatingPlace(false);
            setEditingPlace(null);
          }}
        >
          <form
            onSubmit={handleSavePlace}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#172B25]">
                {creatingPlace ? "Tambah Tempat Baru" : `Edit: ${editingPlace?.name}`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCreatingPlace(false);
                  setEditingPlace(null);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F8FAF9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold text-[#172B25]">Nama Tempat *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              {creatingPlace && (
                <div>
                  <label className="text-xs font-bold text-[#172B25]">Jenis</label>
                  <select
                    value={formKind}
                    onChange={(e) =>
                      setFormKind(e.target.value as "destination" | "culinary" | "umkm")
                    }
                    className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                  >
                    <option value="destination">Destinasi Wisata</option>
                    <option value="culinary">Kuliner</option>
                    <option value="umkm">UMKM</option>
                  </select>
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-[#172B25]">Kategori</label>
                <select
                  value={formCatSlug}
                  onChange={(e) => setFormCatSlug(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Kecamatan *</label>
                <input
                  type="text"
                  required
                  value={formRegion}
                  onChange={(e) => setFormRegion(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">Alamat</label>
                <input
                  type="text"
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">Ringkasan</label>
                <input
                  type="text"
                  required
                  value={formSummary}
                  onChange={(e) => setFormSummary(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">Deskripsi Lengkap</label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] p-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Jam Operasional</label>
                <input
                  type="text"
                  value={formHours}
                  onChange={(e) => setFormHours(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
                <label className="mt-1.5 flex items-center gap-2 text-xs text-[#64748B]">
                  <input
                    type="checkbox"
                    checked={formHoursVerified}
                    onChange={(e) => setFormHoursVerified(e.target.checked)}
                  />
                  Jam buka terverifikasi resmi
                </label>
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Tiket / Tarif</label>
                <input
                  type="text"
                  value={formTicket}
                  onChange={(e) => setFormTicket(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
                <label className="mt-1.5 flex items-center gap-2 text-xs text-[#64748B]">
                  <input
                    type="checkbox"
                    checked={formTicketVerified}
                    onChange={(e) => setFormTicketVerified(e.target.checked)}
                  />
                  Harga terverifikasi resmi
                </label>
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">URL Foto Utama</label>
                <input
                  type="text"
                  value={formImageUrl}
                  onChange={(e) => setFormImageUrl(e.target.value)}
                  placeholder="/src/assets/images/... atau https://..."
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
                <label className="mt-2 inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-[#047857]/30 bg-[#ECFDF5] px-4 text-xs font-bold text-[#047857]">
                  <span>Upload Foto (terkompresi otomatis)</span>
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => void handleImageFile(e.target.files?.[0], "place")} />
                </label>
                {formImageUrl && <img src={formImageUrl} alt="Pratinjau foto tempat" onError={imageFallbackHandler("/src/assets/images/rammang_rammang_hero_1797221897340.jpg")} className="mt-2 h-28 w-44 rounded-xl object-cover" />}
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-[#172B25]">
                <input
                  type="checkbox"
                  checked={formPopular}
                  onChange={(e) => setFormPopular(e.target.checked)}
                />
                Tandai sebagai Destinasi Populer
              </label>

              <label className="flex items-center gap-2 text-xs font-semibold text-[#172B25]">
                <input
                  type="checkbox"
                  checked={formLocalGem}
                  onChange={(e) => setFormLocalGem(e.target.checked)}
                />
                Tandai sebagai Local Gem
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#172B25]/8 pt-4">
              <button
                type="button"
                onClick={() => {
                  setCreatingPlace(false);
                  setEditingPlace(null);
                }}
                className="min-h-[42px] rounded-xl border border-[#172B25]/12 px-4 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="min-h-[42px] rounded-xl bg-[#075B43] px-5 text-xs font-bold text-white"
              >
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create / Edit Event Modal */}
      {(creatingEvent || editingEvent) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => {
            setCreatingEvent(false);
            setEditingEvent(null);
          }}
        >
          <form
            onSubmit={handleSaveEvent}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#172B25]">
                {creatingEvent ? "Tambah Event / Festival" : `Edit Event: ${editingEvent?.title}`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCreatingEvent(false);
                  setEditingEvent(null);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F5F5F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">Nama Event *</label>
                <input
                  type="text"
                  required
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="Contoh: Festival Bahari Pangkep"
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F5F5F0] px-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Kategori</label>
                <select
                  value={evCategory}
                  onChange={(e) => setEvCategory(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F5F5F0] px-3 text-sm"
                >
                  <option value="Budaya & Tradisi">Budaya &amp; Tradisi</option>
                  <option value="Festival Bahari">Festival Bahari</option>
                  <option value="Bazar UMKM & Kuliner">Bazar UMKM &amp; Kuliner</option>
                  <option value="Geopark & Edukasi">Geopark &amp; Edukasi</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Tanggal / Periode *</label>
                <input
                  type="text"
                  required
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  placeholder="Contoh: 18–20 Oktober"
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F5F5F0] px-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Lokasi Acara *</label>
                <input
                  type="text"
                  required
                  value={evLocation}
                  onChange={(e) => setEvLocation(e.target.value)}
                  placeholder="Contoh: Alun-Alun Citra Mas"
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F5F5F0] px-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Kecamatan *</label>
                <input
                  type="text"
                  required
                  value={evRegion}
                  onChange={(e) => setEvRegion(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F5F5F0] px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">Deskripsi Singkat *</label>
                <textarea
                  rows={3}
                  required
                  value={evDescription}
                  onChange={(e) => setEvDescription(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#172B25]/12 bg-[#F5F5F0] p-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">URL Foto Event (Opsional)</label>
                <input
                  type="text"
                  value={evImageUrl}
                  onChange={(e) => setEvImageUrl(e.target.value)}
                  placeholder="/src/assets/images/... atau https://..."
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F5F5F0] px-3 text-sm"
                />
                <label className="mt-2 inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-[#047857]/30 bg-[#ECFDF5] px-4 text-xs font-bold text-[#047857]">
                  <span>Upload Foto Event (terkompresi)</span>
                  <input type="file" accept="image/*" className="sr-only" onChange={(e) => void handleImageFile(e.target.files?.[0], "event")} />
                </label>
                {evImageUrl && <img src={evImageUrl} alt="Pratinjau foto event" onError={imageFallbackHandler("/src/assets/images/pangkep_geopark_heritage_1797221896664.jpg")} className="mt-2 h-28 w-44 rounded-xl object-cover" />}
              </div>

              {creatingEvent && (
                <label className="flex items-center gap-2 text-xs font-semibold text-[#172B25] sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={evIsDemo}
                    onChange={(e) => setEvIsDemo(e.target.checked)}
                  />
                  Tandai sebagai jadwal estimasi (belum terverifikasi resmi)
                </label>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-[#172B25]/8 pt-4">
              <button
                type="button"
                onClick={() => {
                  setCreatingEvent(false);
                  setEditingEvent(null);
                }}
                className="min-h-[42px] rounded-xl border border-[#172B25]/12 px-4 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="min-h-[42px] rounded-xl bg-[#075B43] px-5 text-xs font-bold text-white"
              >
                Simpan Event
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
