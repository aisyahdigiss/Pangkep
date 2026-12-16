import { useEffect, useState } from "react";
import {
  Calendar,
  Check,
  Clock,
  Edit3,
  Eye,
  LoaderCircle,
  Lock,
  LogOut,
  Plus,
  Ship,
  Shield,
  Star,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { api, getAdminAuthToken, getAdminToken, setAdminToken } from "../api";
import { compressImageFile, imageFallbackHandler } from "../lib/imageCompress";
import type {
  Category,
  Contribution,
  Place,
  RegionalEvent,
  Review,
  ShipSchedule,
  ShipScheduleInput,
  UserProfile,
} from "../types";
import { AdminLiveChatSection } from "./AdminLiveChatSection";
import { fetchAllSessions, subscribeSessions } from "../lib/liveChat";
import {
  AdminBudayaSection,
  AdminDataTools,
  AdminDistrictsSection,
  AdminEventsSection,
  AdminHeroSection,
  AdminUmkmSection,
} from "./AdminCrudSections";

interface AdminDashboardViewProps {
  user?: UserProfile | null;
  categories: Category[];
  places?: Place[];
  onRefreshPublicData: () => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error") => void;
  onLogout?: () => void;
  openLiveChatSignal?: number;
  onChatSeen?: () => void;
}

const SHIP_CATEGORY_LABELS: Record<string, string> = {
  pemkab: "Kapal Transportasi Antar Pulau Pemkab Pangkep",
  wisata: "Perahu Motor Wisata & Warga",
  perintis: "Kapal Perintis / KM Sabuk Nusantara",
};

const SHIP_STATUS_LABELS: Record<string, string> = {
  operasional: "Beroperasi Normal",
  sesuai_jadwal: "Sesuai Jadwal Voyage",
  gangguan: "Terganggu / Ditunda",
  tidak_beroperasi: "Tidak Beroperasi",
  info: "Menunggu Informasi Resmi",
};

export function AdminDashboardView({
  user,
  categories,
  places,
  onRefreshPublicData,
  onNotify,
  onLogout,
  openLiveChatSignal,
  onChatSeen,
}: AdminDashboardViewProps) {
  const [hasToken, setHasToken] = useState<boolean>(
    Boolean(getAdminToken()) || user?.role === "admin"
  );
  const [bootstrap, setBootstrap] = useState<{
    hasPasscodeEnv: boolean;
    isClaimed: boolean;
  } | null>(null);
  const [passcode, setPasscode] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<
    | "overview"
    | "hero"
    | "places"
    | "budaya"
    | "events"
    | "umkm"
    | "schedules"
    | "districts"
    | "contributions"
    | "reviews"
    | "users"
    | "admins"
    | "livechat"
  >("overview");
  const [liveChatPending, setLiveChatPending] = useState(0);

  useEffect(() => {
    if (openLiveChatSignal && openLiveChatSignal > 0) setTab("livechat");
  }, [openLiveChatSignal]);

  // Form tambah akun admin
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminPhone, setAdminPhone] = useState("");
  const [adminSubmitting, setAdminSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const syncChatBadge = () => {
      const token = getAdminAuthToken();
      if (!token) return;
      fetchAllSessions(token)
        .then((rows) => {
          if (!cancelled) setLiveChatPending(rows.filter((s) => s.status === "pending").length);
        })
        .catch(() => {});
    };
    syncChatBadge();
    const stopChat = subscribeSessions(syncChatBadge, true);
    return () => {
      cancelled = true;
      stopChat();
    };
  }, []);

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
  const [formTips, setFormTips] = useState("");
  const [formAccessibility, setFormAccessibility] = useState("");
  const [formMenuText, setFormMenuText] = useState("");
  const [formContact, setFormContact] = useState("");
  const [formPriceRange, setFormPriceRange] = useState("");
  const [formEstimatedCost, setFormEstimatedCost] = useState("");
  const [placeFilter, setPlaceFilter] = useState<"all" | "destination" | "culinary" | "umkm">("all");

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

  // Ship Schedule CRUD State
  const [schedules, setSchedules] = useState<ShipSchedule[]>([]);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<ShipSchedule | null>(null);
  const [creatingSchedule, setCreatingSchedule] = useState(false);
  const [scCategory, setScCategory] = useState("pemkab");
  const [scRouteName, setScRouteName] = useState("");
  const [scVessel, setScVessel] = useState("");
  const [scOrigin, setScOrigin] = useState("");
  const [scDestination, setScDestination] = useState("");
  const [scDeparture, setScDeparture] = useState("");
  const [scReturn, setScReturn] = useState("");
  const [scDuration, setScDuration] = useState("");
  const [scOperatingDays, setScOperatingDays] = useState("");
  const [scStatus, setScStatus] = useState("operasional");
  const [scStatusNote, setScStatusNote] = useState("");
  const [scSortOrder, setScSortOrder] = useState("0");

  useEffect(() => {
    api
      .getAdminBootstrapStatus()
      .then(setBootstrap)
      .catch(() => {});
  }, []);

  // Akun admin yang masuk lewat halaman profil juga boleh membuka dashboard ini.
  useEffect(() => {
    if (user?.role === "admin" || getAdminToken()) setHasToken(true);
  }, [user?.role]);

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

  const loadSchedules = async () => {
    setScheduleLoading(true);
    try {
      const res = await api.getAdminShipSchedules();
      setSchedules(Array.isArray(res.schedules) ? res.schedules : []);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Gagal memuat jadwal kapal.",
        "error"
      );
    } finally {
      setScheduleLoading(false);
    }
  };

  useEffect(() => {
    if (hasToken) {
      loadOverview();
      void loadSchedules();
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
    setFormTips("");
    setFormAccessibility("");
    setFormMenuText("");
    setFormContact("");
    setFormPriceRange("");
    setFormEstimatedCost("");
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
    setFormTips(p.tips ?? "");
    setFormAccessibility(p.accessibility ?? "");
    setFormContact(p.contact_info ?? "");
    setFormPriceRange(p.price_range ?? "");
    setFormEstimatedCost(p.estimated_cost_idr ? String(p.estimated_cost_idr) : "");
    try {
      const menu = JSON.parse(p.menu_or_products_json || "[]") as string[];
      setFormMenuText(Array.isArray(menu) ? menu.join("\n") : "");
    } catch {
      setFormMenuText("");
    }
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
          tips: formTips || undefined,
          accessibility: formAccessibility || undefined,
          contactInfo: formContact || undefined,
          priceRange: formPriceRange || undefined,
          estimatedCostIdr: formEstimatedCost ? Number(formEstimatedCost) : undefined,
          menuOrProducts: formMenuText.split("\n").map((x) => x.trim()).filter(Boolean),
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
          tips: formTips,
          accessibility: formAccessibility,
          contactInfo: formContact,
          priceRange: formPriceRange,
          estimatedCostIdr: formEstimatedCost ? Number(formEstimatedCost) : undefined,
          menuOrProducts: formMenuText.split("\n").map((x) => x.trim()).filter(Boolean),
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

  const openCreateScheduleModal = () => {
    setEditingSchedule(null);
    setCreatingSchedule(true);
    setScCategory("pemkab");
    setScRouteName("");
    setScVessel("");
    setScOrigin("");
    setScDestination("");
    setScDeparture("");
    setScReturn("");
    setScDuration("");
    setScOperatingDays("");
    setScStatus("operasional");
    setScStatusNote("");
    setScSortOrder("0");
  };

  const openEditScheduleModal = (item: ShipSchedule) => {
    setCreatingSchedule(false);
    setEditingSchedule(item);
    setScCategory(item.category);
    setScRouteName(item.route_name);
    setScVessel(item.vessel);
    setScOrigin(item.origin);
    setScDestination(item.destination);
    setScDeparture(item.departure_time);
    setScReturn(item.return_time);
    setScDuration(item.duration);
    setScOperatingDays(item.operating_days);
    setScStatus(item.status);
    setScStatusNote(item.status_note);
    setScSortOrder(String(item.sort_order ?? 0));
  };

  const closeScheduleModal = () => {
    setCreatingSchedule(false);
    setEditingSchedule(null);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: ShipScheduleInput = {
        category: scCategory,
        routeName: scRouteName,
        vessel: scVessel,
        origin: scOrigin,
        destination: scDestination,
        departureTime: scDeparture,
        returnTime: scReturn,
        duration: scDuration,
        operatingDays: scOperatingDays,
        status: scStatus,
        statusNote: scStatusNote,
        sortOrder: Number(scSortOrder) || 0,
      };
      if (creatingSchedule) {
        await api.adminCreateShipSchedule(payload);
        onNotify("Jadwal kapal baru berhasil ditambahkan.", "success");
      } else if (editingSchedule) {
        await api.adminUpdateShipSchedule(editingSchedule.id, payload);
        onNotify("Jadwal kapal berhasil diperbarui.", "success");
      }
      closeScheduleModal();
      await loadSchedules();
      await onRefreshPublicData();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Gagal menyimpan jadwal kapal.",
        "error"
      );
    }
  };

  const handleDeleteSchedule = async (item: ShipSchedule) => {
    if (!window.confirm(`Hapus jadwal kapal "${item.route_name}"? Tindakan ini tidak bisa dibatalkan.`)) return;
    try {
      await api.adminDeleteShipSchedule(item.id);
      onNotify("Jadwal kapal dihapus.", "success");
      await loadSchedules();
      await onRefreshPublicData();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Gagal menghapus jadwal kapal.",
        "error"
      );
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
          <button
            type="button"
            onClick={() => {
              setAdminToken(null);
              setHasToken(false);
              onLogout?.();
            }}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-red-200 bg-white px-4 text-xs font-bold text-red-700 hover:bg-red-50"
          >
            <LogOut className="h-4 w-4" />
            <span>Keluar</span>
          </button>
        </div>
      </div>

      {/* Admin Tabs */}
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto border-b border-[#172B25]/8 px-1 pb-3">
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
          { id: "hero", label: "Hero & Banner Utama" },
          { id: "places", label: "Wisata & Hidden Gems" },
          { id: "budaya", label: "Budaya & Cerita Rakyat" },
          {
            id: "events",
            label: `Events & Agenda (${overview?.stats.eventsCount ?? 0})`,
          },
          { id: "umkm", label: "Direktori UMKM & Produk" },
          { id: "schedules", label: "Jadwal Kapal & Dermaga" },
          { id: "districts", label: "Kecamatan / Hasil Bumi" },
          { id: "users", label: "Pengguna & Kategori" },
          { id: "admins", label: "Kelola Admin" },
          {
            id: "livechat",
            label: `Live Chat & Rekap${liveChatPending > 0 ? ` (${liveChatPending})` : ""}`,
          },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-xl px-4 text-xs font-bold transition-colors ${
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

          {tab === "overview" && (
            <AdminDataTools onRefreshPublicData={onRefreshPublicData} onNotify={onNotify} />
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

          {tab === "hero" && (
            <AdminHeroSection onRefreshPublicData={onRefreshPublicData} onNotify={onNotify} />
          )}

          {tab === "livechat" && (
            <AdminLiveChatSection onNotify={onNotify} onChatSeen={onChatSeen} />
          )}

          {tab === "budaya" && (
            <AdminBudayaSection onRefreshPublicData={onRefreshPublicData} onNotify={onNotify} />
          )}

          {tab === "umkm" && (
            <AdminUmkmSection onRefreshPublicData={onRefreshPublicData} onNotify={onNotify} />
          )}

          {tab === "districts" && (
            <AdminDistrictsSection onRefreshPublicData={onRefreshPublicData} onNotify={onNotify} />
          )}

          {tab === "places" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                  {[
                    { id: "all" as const, label: "Semua" },
                    { id: "destination" as const, label: "Wisata & Hidden Gems" },
                    { id: "culinary" as const, label: "Kuliner" },
                    { id: "umkm" as const, label: "UMKM (Place)" },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPlaceFilter(f.id)}
                      className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-full border px-3.5 text-xs font-bold ${placeFilter === f.id ? "border-[#075B43] bg-[#075B43] text-white" : "border-[#172B25]/10 bg-white text-[#64748B]"}`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#075B43] px-4 text-xs font-bold text-white hover:bg-[#054533]"
                >
                  <Plus className="h-4 w-4" /> Tambah Wisata / Tempat
                </button>
              </div>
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
                  {overview.places.filter((p) => placeFilter === "all" || p.kind === placeFilter).map((p) => (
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
                              if (!window.confirm(`Hapus tempat "${p.name}"? Tindakan ini tidak bisa dibatalkan.`)) return;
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
            </div>
          )}
          {tab === "events" && (
            <AdminEventsSection events={overview.events} onRefreshPublicData={onRefreshPublicData} onNotify={onNotify} />
          )}
          {tab === "schedules" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#172B25]">
                    <Clock className="h-4 w-4 text-[#075B43]" />
                    <span>Kelola Jadwal Kapal Kepulauan</span>
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Perbarui jam keberangkatan, kepulangan, dan status operasional kapal
                    yang tampil di halaman Cuaca &amp; Kapal.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCreateScheduleModal}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#075B43] px-4 text-xs font-bold text-white hover:bg-[#054533]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Tambah Jadwal Kapal</span>
                </button>
              </div>

              {scheduleLoading && schedules.length === 0 ? (
                <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#172B25]/8 bg-white p-8 text-xs font-semibold text-[#64748B]">
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                  Memuat jadwal kapal...
                </div>
              ) : schedules.length === 0 ? (
                <div className="rounded-2xl bg-white p-8 text-center text-sm text-[#64748B]">
                  Belum ada jadwal kapal. Klik &ldquo;Tambah Jadwal Kapal&rdquo; untuk menambahkan.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-[#172B25]/8 bg-white">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#172B25]/8 bg-[#F8FAF9] text-xs text-[#64748B]">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Rute &amp; Kategori</th>
                        <th className="px-4 py-3 font-semibold">Jam Keberangkatan</th>
                        <th className="px-4 py-3 font-semibold">Status Operasional</th>
                        <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#172B25]/6">
                      {schedules.map((item) => (
                        <tr key={item.id} className="hover:bg-[#F8FAF9]/60">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#172B25]">{item.route_name}</p>
                            <p className="mt-0.5 text-xs text-[#64748B]">
                              {(() => {
                                const catLabel =
                                  SHIP_CATEGORY_LABELS[item.category] || item.category;
                                return item.vessel && item.vessel !== catLabel
                                  ? `${catLabel} · ${item.vessel}`
                                  : catLabel;
                              })()}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#64748B]">
                            <p className="flex items-center gap-1 font-semibold text-[#172B25]">
                              <Ship className="h-3.5 w-3.5 text-[#075B43]" />
                              {item.departure_time || "-"}
                            </p>
                            {item.return_time && (
                              <p className="mt-1">Pulang: {item.return_time}</p>
                            )}
                            {item.operating_days && (
                              <p className="mt-1">Operasi: {item.operating_days}</p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span className="inline-flex rounded-full border border-[#172B25]/10 bg-[#F8FAF9] px-2.5 py-1 font-bold text-[#172B25]">
                              {SHIP_STATUS_LABELS[item.status] || item.status}
                            </span>
                            {item.status_note && (
                              <p className="mt-1.5 max-w-xs text-[11px] leading-snug text-[#64748B]">
                                {item.status_note}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                aria-label={`Edit jadwal ${item.route_name}`}
                                onClick={() => openEditScheduleModal(item)}
                                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#172B25]/12 text-[#172B25] hover:bg-[#EAF4EF]"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Hapus jadwal ${item.route_name}`}
                                onClick={() => {
                                  void handleDeleteSchedule(item);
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
            </div>
          )}

          {tab === "admins" && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-[#172B25]/8 bg-white p-5">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#172B25]">
                  <Shield className="h-4 w-4 text-[#047857]" />
                  <span>Daftar Admin ({overview.users.filter((u) => u.role === "admin").length})</span>
                </h2>
                <p className="mt-1 text-xs text-[#64748B]">
                  Akun dengan peran admin dapat membuka Dashboard Admin dan memverifikasi pendaftar UMKM.
                </p>
                <div className="mt-4 divide-y divide-[#172B25]/6 text-sm">
                  {overview.users.filter((u) => u.role === "admin").length === 0 ? (
                    <p className="py-4 text-xs text-[#64748B]">Belum ada akun admin.</p>
                  ) : (
                    overview.users
                      .filter((u) => u.role === "admin")
                      .map((u) => (
                        <div key={u.id} className="flex items-center justify-between gap-3 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#172B25]">
                              {u.name}
                              {user?.id === u.id && (
                                <span className="ml-2 rounded-full bg-[#D1FAE5] px-2 py-0.5 text-[10px] font-bold text-[#047857]">
                                  Anda
                                </span>
                              )}
                            </p>
                            <p className="truncate text-xs text-[#64748B]">{u.email}</p>
                          </div>
                          <span className="shrink-0 text-xs text-[#64748B]">{u.created_at}</span>
                        </div>
                      ))
                  )}
                </div>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (adminSubmitting) return;
                  setAdminSubmitting(true);
                  try {
                    const res = await api.adminCreateAdmin({
                      name: adminName,
                      email: adminEmail,
                      password: adminPassword,
                      phone: adminPhone.trim() || undefined,
                    });
                    setAdminName("");
                    setAdminEmail("");
                    setAdminPassword("");
                    setAdminPhone("");
                    onNotify(res.message, "success");
                    await loadOverview();
                  } catch (err) {
                    onNotify(
                      err instanceof Error ? err.message : "Gagal menambahkan akun admin.",
                      "error"
                    );
                  } finally {
                    setAdminSubmitting(false);
                  }
                }}
                className="space-y-4 rounded-2xl border border-[#172B25]/8 bg-white p-5"
              >
                <h2 className="flex items-center gap-2 text-base font-bold text-[#172B25]">
                  <UserPlus className="h-4 w-4 text-[#047857]" />
                  <span>Tambah Admin Baru</span>
                </h2>
                <p className="text-xs text-[#64748B]">
                  Admin baru bisa langsung masuk lewat halaman Profil memakai email dan kata sandi ini.
                </p>
                <div>
                  <label htmlFor="admin-new-name" className="text-xs font-bold text-[#172B25]">
                    Nama Lengkap
                  </label>
                  <input
                    id="admin-new-name"
                    type="text"
                    required
                    minLength={2}
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="Mis. Admin Dinas Pariwisata"
                    className="mt-1 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="admin-new-email" className="text-xs font-bold text-[#172B25]">
                    Email Admin
                  </label>
                  <input
                    id="admin-new-email"
                    type="email"
                    required
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin2@explorepangkep.id"
                    className="mt-1 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="admin-new-password" className="text-xs font-bold text-[#172B25]">
                    Kata Sandi (minimal 8 karakter)
                  </label>
                  <input
                    id="admin-new-password"
                    type="password"
                    required
                    minLength={8}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Minimal 8 karakter"
                    className="mt-1 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="admin-new-phone" className="text-xs font-bold text-[#172B25]">
                    Nomor WhatsApp (opsional)
                  </label>
                  <input
                    id="admin-new-phone"
                    type="tel"
                    value={adminPhone}
                    onChange={(e) => setAdminPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="mt-1 h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={adminSubmitting}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#064E3B] px-5 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-60"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{adminSubmitting ? "Menyimpan..." : "Simpan Admin Baru"}</span>
                </button>
              </form>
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
                  list="admin-district-options"
                  type="text"
                  required
                  value={formRegion}
                  onChange={(e) => setFormRegion(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <datalist id="admin-district-options">
                {["Liukang Tangaya","Liukang Kalmas","Liukang Tupabbiring","Pangkajene","Balocci","Bungoro","Labakkang","Ma'rang","Segeri","Minasate'ne","Mandalle","Tondong Tallasa","Liukang Tupabbiring Utara"].map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>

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

              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">Tingkat Akses / Aksesibilitas</label>
                <input
                  type="text"
                  value={formAccessibility}
                  onChange={(e) => setFormAccessibility(e.target.value)}
                  placeholder="mis. 20 menit jalan kaki, medan terjal, perlu sandal gunung"
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">Tips Perjalanan / Tips Pengunjung</label>
                <textarea
                  rows={3}
                  value={formTips}
                  onChange={(e) => setFormTips(e.target.value)}
                  placeholder="mis. Bawa sandal gunung anti-selip, uang tunai pecahan kecil, pakaian ganti & dry bag, sunblock, air minum, power bank"
                  className="mt-1 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] p-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">Menu / Produk & Harga (satu per baris, untuk kuliner/UMKM)</label>
                <textarea
                  rows={3}
                  value={formMenuText}
                  onChange={(e) => setFormMenuText(e.target.value)}
                  placeholder={"Sop Saudara \u2014 Rp25.000\nBandeng tanpa duri \u2014 Rp45.000"}
                  className="mt-1 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] p-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Info Kontak / WhatsApp</label>
                <input
                  type="text"
                  value={formContact}
                  onChange={(e) => setFormContact(e.target.value)}
                  placeholder="mis. 0812-xxxx-xxxx"
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Kisaran Harga</label>
                <input
                  type="text"
                  value={formPriceRange}
                  onChange={(e) => setFormPriceRange(e.target.value)}
                  placeholder="mis. Rp10.000 \u2013 Rp50.000"
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Estimasi Biaya Kunjungan (Rp)</label>
                <input
                  type="number"
                  min="0"
                  value={formEstimatedCost}
                  onChange={(e) => setFormEstimatedCost(e.target.value)}
                  placeholder="mis. 50000"
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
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
                  list="admin-district-options"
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

      {/* Create / Edit Ship Schedule Modal */}
      {(creatingSchedule || editingSchedule) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={closeScheduleModal}
        >
          <form
            onSubmit={handleSaveSchedule}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#172B25]">
                {creatingSchedule
                  ? "Tambah Jadwal Kapal"
                  : `Edit Jadwal: ${editingSchedule?.route_name}`}
              </h3>
              <button
                type="button"
                onClick={closeScheduleModal}
                aria-label="Tutup form jadwal kapal"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F8FAF9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold text-[#172B25]">Kategori *</label>
                <select
                  value={scCategory}
                  onChange={(e) => setScCategory(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                >
                  <option value="pemkab">Kategori 1 — Kapal Pemkab Pangkep</option>
                  <option value="wisata">Kategori 2 — Perahu Motor Wisata &amp; Warga</option>
                  <option value="perintis">Kategori 3 — Kapal Perintis / KM Sabuk Nusantara</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">
                  Status Operasional *
                </label>
                <select
                  value={scStatus}
                  onChange={(e) => setScStatus(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                >
                  <option value="operasional">Beroperasi Normal</option>
                  <option value="sesuai_jadwal">Sesuai Jadwal Voyage</option>
                  <option value="gangguan">Terganggu / Ditunda</option>
                  <option value="tidak_beroperasi">Tidak Beroperasi</option>
                  <option value="info">Menunggu Informasi Resmi</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">Nama Rute *</label>
                <input
                  type="text"
                  required
                  value={scRouteName}
                  onChange={(e) => setScRouteName(e.target.value)}
                  placeholder="Contoh: Rute A: Pelabuhan Maccini Baji – Balang Lompo – ..."
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">Kapal / Moda</label>
                <input
                  type="text"
                  value={scVessel}
                  onChange={(e) => setScVessel(e.target.value)}
                  placeholder="Contoh: Kapal Transportasi Antar Pulau Pemkab Pangkep"
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Pelabuhan / Dermaga Asal</label>
                <input
                  type="text"
                  value={scOrigin}
                  onChange={(e) => setScOrigin(e.target.value)}
                  placeholder="Pelabuhan Maccini Baji, Labakkang"
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Tujuan / Pulau yang Dilayani</label>
                <input
                  type="text"
                  value={scDestination}
                  onChange={(e) => setScDestination(e.target.value)}
                  placeholder="Balang Lompo, Sanane, Bonto Sua, ..."
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Jam Keberangkatan *</label>
                <input
                  type="text"
                  required
                  value={scDeparture}
                  onChange={(e) => setScDeparture(e.target.value)}
                  placeholder="Contoh: 08.00 WITA"
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Jam Kepulangan</label>
                <input
                  type="text"
                  value={scReturn}
                  onChange={(e) => setScReturn(e.target.value)}
                  placeholder="Contoh: Siang/sore atau 16.00 WITA"
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Estimasi Tempuh</label>
                <input
                  type="text"
                  value={scDuration}
                  onChange={(e) => setScDuration(e.target.value)}
                  placeholder="Contoh: 15–40 menit"
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Hari Operasi</label>
                <input
                  type="text"
                  value={scOperatingDays}
                  onChange={(e) => setScOperatingDays(e.target.value)}
                  placeholder="Contoh: Harian"
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Urutan Tampil</label>
                <input
                  type="number"
                  value={scSortOrder}
                  onChange={(e) => setScSortOrder(e.target.value)}
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">Catatan Status</label>
                <textarea
                  rows={2}
                  value={scStatusNote}
                  onChange={(e) => setScStatusNote(e.target.value)}
                  placeholder="Contoh: Berangkat pagi pukul 08.00 WITA, kembali siang/sore."
                  className="mt-1 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] p-3 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#172B25]/8 pt-4">
              <button
                type="button"
                onClick={closeScheduleModal}
                className="min-h-[42px] rounded-xl border border-[#172B25]/12 px-4 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="min-h-[42px] rounded-xl bg-[#075B43] px-5 text-xs font-bold text-white"
              >
                Simpan Jadwal
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
