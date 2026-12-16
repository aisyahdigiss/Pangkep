import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Bell,
  Calendar,
  CheckCircle2,
  Compass,
  Facebook,
  Heart,
  HelpCircle,
  Home,
  Images,
  Info,
  Instagram,
  Map as MapIcon,
  Moon,
  PlusCircle,
  Route,
  Search,
  Shield,
  Sparkles,
  Sun,
  Twitter,
  User,
  WifiOff,
  XCircle,
  Youtube,
} from "lucide-react";
import { api, getAdminAuthToken, getAdminToken, getAuthToken, setAuthToken } from "./api";
import { AboutPangkepView } from "./components/AboutPangkepView";
import { AdminDashboardView } from "./components/AdminDashboardView";
import { AssistantView } from "./components/AssistantView";
import { CommunityContributeView } from "./components/CommunityContributeView";
import { CultureEventsView } from "./components/CultureEventsView";
import { DaengUdaMascot } from "./components/DaengUdaMascot";
import { ExploreMapView } from "./components/ExploreMapView";
import { ExploreView } from "./components/ExploreView";
import { GalleryView } from "./components/GalleryView";
import { HomeView, NAV_LINKS } from "./components/HomeView";
import { ItineraryPlannerView } from "./components/ItineraryPlannerView";
import { MaritimeView } from "./components/MaritimeView";
import { PlaceDetailView } from "./components/PlaceDetailView";
import { ProfileAndAuthView } from "./components/ProfileAndAuthView";
import {
  AboutView,
  FavoritesView,
  HelpCenterView,
} from "./components/StaticInfoViews";
import type {
  AppPage,
  Category,
  ItineraryPreset,
  Place,
  RegionalEvent,
  SavedItinerary,
  Story,
  UmkmProfile,
  UserProfile,
  DistrictOverrides,
  SiteSettings,
} from "./types";
import { parseSiteSettings } from "./lib/siteSettings";
import { fetchAllSessions, subscribeSessions, type ChatSession } from "./lib/liveChat";
import { OFFLINE_BANNER_TEXT } from "./utils/offlineCache";

interface ExploreFilterState {
  kind?: string;
  category?: string;
  region?: string;
  q?: string;
  localGemsOnly?: boolean;
}

interface NavHistoryEntry {
  page: AppPage;
  selectedPlaceId: number | null;
  mapFocusPlaceId: number | null;
  exploreFilter: ExploreFilterState;
}

const VALID_PAGES: AppPage[] = [
  "home",
  "explore",
  "map",
  "itinerary",
  "detail",
  "assistant",
  "culture",
  "gallery",
  "contribute",
  "profile",
  "auth",
  "favorites",
  "about",
  "about-pangkep",
  "maritime",
  "help",
  "admin",
];

function parseHashRoute(): NavHistoryEntry {
  const raw = window.location.hash.replace(/^#\/?/, "").trim();
  if (!raw) {
    return {
      page: "home",
      selectedPlaceId: null,
      mapFocusPlaceId: null,
      exploreFilter: {},
    };
  }
  const [segment, param] = raw.split("/");
  if (segment === "detail" && param) {
    const id = Number(param);
    if (Number.isInteger(id) && id > 0) {
      return {
        page: "detail",
        selectedPlaceId: id,
        mapFocusPlaceId: null,
        exploreFilter: {},
      };
    }
  }
  if (VALID_PAGES.includes(segment as AppPage) && segment !== "detail") {
    return {
      page: segment as AppPage,
      selectedPlaceId: null,
      mapFocusPlaceId: null,
      exploreFilter: {},
    };
  }
  return {
    page: "home",
    selectedPlaceId: null,
    mapFocusPlaceId: null,
    exploreFilter: {},
  };
}

function buildHashForEntry(entry: NavHistoryEntry): string {
  if (entry.page === "detail" && entry.selectedPlaceId) {
    return `#detail/${entry.selectedPlaceId}`;
  }
  if (entry.page === "home") return "#home";
  return `#${entry.page}`;
}

export default function App() {
  const initialEntry = parseHashRoute();

  const [page, setPage] = useState<AppPage>(initialEntry.page);
  const [selectedPlaceId, setSelectedPlaceId] = useState<number | null>(
    initialEntry.selectedPlaceId
  );
  const [mapFocusPlaceId, setMapFocusPlaceId] = useState<number | null>(
    initialEntry.mapFocusPlaceId
  );
  const [exploreFilter, setExploreFilter] = useState<ExploreFilterState>(
    initialEntry.exploreFilter
  );

  const historyDepthRef = useRef<number>(1);
  const [canGoBackInApp, setCanGoBackInApp] = useState<boolean>(false);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    try {
      const saved = localStorage.getItem("pangkephub.theme");
      if (saved === "light" || saved === "dark") return saved;
    } catch {
      // ignore blocked storage
    }
    return "dark";
  });
  const [headerSearch, setHeaderSearch] = useState<string>("");
  const isHome = page === "home";

  const [categories, setCategories] = useState<Category[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [umkmStores, setUmkmStores] = useState<UmkmProfile[]>([]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>({});
  const [districtOverrides, setDistrictOverrides] = useState<DistrictOverrides>({});
  const [stories, setStories] = useState<Story[]>([]);
  const [events, setEvents] = useState<RegionalEvent[]>([]);
  const [regions, setRegions] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<number[]>([]);
  const [likedIds, setLikedIds] = useState<number[]>([]);
  const [dislikedIds, setDislikedIds] = useState<number[]>([]);
  const [savedItineraries, setSavedItineraries] = useState<SavedItinerary[]>([]);

  const handleSetPreferenceFeedback = useCallback(
    (placeId: number, status: "like" | "dislike" | "none") => {
      setLikedIds((prev) => {
        const clean = prev.filter((id) => id !== placeId);
        return status === "like" ? [...clean, placeId] : clean;
      });
      setDislikedIds((prev) => {
        const clean = prev.filter((id) => id !== placeId);
        return status === "dislike" ? [...clean, placeId] : clean;
      });
    },
    []
  );

  const [pendingItineraryPlace, setPendingItineraryPlace] = useState<Place | null>(null);
  const [pendingItineraryPreset, setPendingItineraryPreset] = useState<ItineraryPreset | null>(null);

  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  const [adminChatUnread, setAdminChatUnread] = useState(0);
  const [adminLiveChatSignal, setAdminLiveChatSignal] = useState(0);
  const adminSeenMsgIdsRef = useRef<Set<string> | null>(null);

  // Status koneksi nyata: cek /api/health (tidak di-cache Service Worker) agar
  // banner Mode Offline akurat, bukan hanya bergantung pada navigator.onLine.
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === "undefined" ? true : navigator.onLine
  );

  useEffect(() => {
    let cancelled = false;
    const checkConnectivity = async () => {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        if (!cancelled) setIsOnline(res.ok);
      } catch {
        if (!cancelled) setIsOnline(false);
      }
    };
    const handleOnline = () => {
      void checkConnectivity();
    };
    const handleOffline = () => setIsOnline(false);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void checkConnectivity();
    };
    void checkConnectivity();
    const timer = window.setInterval(() => {
      void checkConnectivity();
    }, 30000);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  const notify = useCallback((message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const markAdminChatSeen = useCallback(() => {
    try {
      localStorage.setItem("explorepangkep_admin_chat_last_seen_at", new Date().toISOString());
    } catch {
      // Abaikan jika storage diblokir.
    }
    setAdminChatUnread(0);
  }, []);

  // Notifikasi admin: polling sesi live chat saat akun admin aktif.
  useEffect(() => {
    const isAdminUser = user?.role === "admin" || Boolean(getAdminToken());
    if (!isAdminUser) {
      adminSeenMsgIdsRef.current = null;
      setAdminChatUnread(0);
      return;
    }
    let cancelled = false;
    const lastSeenKey = "explorepangkep_admin_chat_last_seen_at";
    const getLastSeen = (): string => {
      try {
        let v = localStorage.getItem(lastSeenKey);
        if (!v) {
          v = new Date().toISOString();
          localStorage.setItem(lastSeenKey, v);
        }
        return v;
      } catch {
        return new Date().toISOString();
      }
    };
    const sync = () => {
      const token = getAdminAuthToken();
      if (!token) return;
      fetchAllSessions(token)
        .then((rows: ChatSession[]) => {
          if (cancelled) return;
          const lastSeen = getLastSeen();
          const currentIds = new Set<string>();
          const newMessages: Array<{ session: ChatSession; text: string; at: string }> = [];
          let unread = 0;
          for (const s of rows) {
            for (const m of s.messages) {
              if (m.role !== "visitor") continue;
              currentIds.add(m.id);
              if (m.at > lastSeen) unread += 1;
              if (adminSeenMsgIdsRef.current && !adminSeenMsgIdsRef.current.has(m.id)) {
                newMessages.push({ session: s, text: m.text, at: m.at });
              }
            }
          }
          if (adminSeenMsgIdsRef.current === null) {
            adminSeenMsgIdsRef.current = currentIds;
          } else {
            adminSeenMsgIdsRef.current = currentIds;
            if (newMessages.length > 0) {
              newMessages.sort((a, b) => a.at.localeCompare(b.at));
              const latest = newMessages[newMessages.length - 1];
              const preview = latest.text.replace(/\s+/g, " ").trim().slice(0, 90);
              const label =
                newMessages.length > 1
                  ? `${newMessages.length} pesan baru, terbaru dari ${latest.session.visitorName}: ${preview}`
                  : `Pesan baru dari ${latest.session.visitorName}: ${preview}`;
              notify(label, "success");
              if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
                try {
                  const n = new Notification("Pesan baru Live Chat ExplorePangkep", {
                    body: `${latest.session.visitorName}: ${preview}`,
                    tag: "explorepangkep-admin-chat",
                  });
                  n.onclick = () => {
                    window.focus();
                    navigate("admin");
                    setAdminLiveChatSignal((v) => v + 1);
                    markAdminChatSeen();
                  };
                } catch {
                  // Browser menolak notifikasi.
                }
              }
            }
          }
          setAdminChatUnread(unread);
        })
        .catch(() => {
          // Polling berikutnya mencoba lagi.
        });
    };
    sync();
    const stop = subscribeSessions(sync, true);
    return () => {
      cancelled = true;
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role, notify, markAdminChatSeen]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try {
      localStorage.setItem("pangkephub.theme", theme);
    } catch {
      // ignore blocked storage
    }
  }, [theme]);

  const applyNavEntry = useCallback((entry: NavHistoryEntry) => {
    setPage(entry.page);
    setSelectedPlaceId(entry.selectedPlaceId);
    setMapFocusPlaceId(entry.mapFocusPlaceId);
    setExploreFilter(entry.exploreFilter || {});
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  // Initialize browser history state & popstate synchronization
  useEffect(() => {
    const startEntry: NavHistoryEntry = {
      page: initialEntry.page,
      selectedPlaceId: initialEntry.selectedPlaceId,
      mapFocusPlaceId: initialEntry.mapFocusPlaceId,
      exploreFilter: initialEntry.exploreFilter,
    };
    try {
      window.history.replaceState(startEntry, "", buildHashForEntry(startEntry));
    } catch {
      // ignore if restricted
    }

    const onPopState = (ev: PopStateEvent) => {
      // Panel entries (DistrictPanel/MarineInfoPanel) manage themselves;
      // the page underneath stays put.
      if ((ev.state as { pkPanel?: string } | null)?.pkPanel) return;
      const state = ev.state as NavHistoryEntry | null;
      if (state && VALID_PAGES.includes(state.page)) {
        historyDepthRef.current = Math.max(1, historyDepthRef.current - 1);
        setCanGoBackInApp(historyDepthRef.current > 1);
        applyNavEntry(state);
      } else {
        const parsed = parseHashRoute();
        applyNavEntry(parsed);
      }
    };

    window.addEventListener("popstate", onPopState);
    const onHashChange = () => applyNavEntry(parseHashRoute());
    window.addEventListener("hashchange", onHashChange);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("hashchange", onHashChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyNavEntry]);

  const pushNavEntry = useCallback(
    (entry: NavHistoryEntry) => {
      applyNavEntry(entry);
      historyDepthRef.current += 1;
      setCanGoBackInApp(true);
      try {
        window.history.pushState(entry, "", buildHashForEntry(entry));
      } catch {
        // ignore if restricted
      }
    },
    [applyNavEntry]
  );

  const loadPublicData = useCallback(async () => {
    try {
      setLoadError(null);
      const data = await api.bootstrap();
      setCategories(data.categories);
      setPlaces(data.places);
      setStories(data.stories);
      setEvents(data.events || []);
      setRegions(data.regions);
      setUmkmStores(data.umkmStores || []);
      setSiteSettings(parseSiteSettings(data.siteSettings));
      setDistrictOverrides(data.districtOverrides || {});
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Gagal memuat data Pangkep.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  const loadUserExtras = useCallback(async () => {
    try {
      const [favRes, itinRes] = await Promise.all([
        api.getFavorites(),
        api.getMyItineraries(),
      ]);
      setFavoriteIds(favRes.favoriteIds);
      setSavedItineraries(itinRes.itineraries);
    } catch {
      // ignore
    }
  }, []);

  const navigate = useCallback(
    (nextPage: AppPage, opts?: ExploreFilterState) => {
      const nextFilter = nextPage === "explore" ? (opts ?? {}) : {};
      const nextEntry: NavHistoryEntry = {
        page: nextPage,
        selectedPlaceId: nextPage === "detail" ? selectedPlaceId : null,
        mapFocusPlaceId: null,
        exploreFilter: nextFilter,
      };
      pushNavEntry(nextEntry);
    },
    [pushNavEntry, selectedPlaceId]
  );

  const handleHeaderSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = headerSearch.trim();
    navigate("explore", q ? { q } : {});
  };

  const goBack = useCallback(
    (fallback: AppPage = "home") => {
      if (canGoBackInApp && historyDepthRef.current > 1) {
        window.history.back();
        return;
      }
      pushNavEntry({
        page: fallback,
        selectedPlaceId: null,
        mapFocusPlaceId: null,
        exploreFilter: {},
      });
    },
    [canGoBackInApp, pushNavEntry]
  );

  const handleSelectPlace = useCallback(
    (place: Place) => {
      pushNavEntry({
        page: "detail",
        selectedPlaceId: place.id,
        mapFocusPlaceId: null,
        exploreFilter,
      });
    },
    [exploreFilter, pushNavEntry]
  );

  const handleToggleFavorite = async (placeId: number) => {
    const wasFavorite = favoriteIds.includes(placeId);
    setPlaces((prev) =>
      prev.map((p) =>
        p.id === placeId
          ? { ...p, like_count: Math.max((p.like_count ?? 0) + (wasFavorite ? -1 : 1), 0) }
          : p
      )
    );
    if (!user) {
      setFavoriteIds((prev) => {
        const exists = prev.includes(placeId);
        const next = exists ? prev.filter((id) => id !== placeId) : [...prev, placeId];
        notify(
          exists
            ? "Dihapus dari daftar favorit sesi ini."
            : "Disimpan sementara! Masuk ke Profil untuk menyimpan permanen ke database.",
          "success"
        );
        return next;
      });
      return;
    }

    try {
      const res = await api.toggleFavorite(placeId);
      setFavoriteIds(res.favoriteIds);
      setPlaces((prev) =>
        prev.map((p) => (p.id === placeId ? { ...p, like_count: res.likeCount } : p))
      );
      notify(
        res.saved ? "Tempat disimpan ke favorit Anda." : "Tempat dihapus dari favorit.",
        "success"
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Gagal memperbarui favorit",
        "error"
      );
    }
  };

  const handleOpenOnMap = useCallback(
    (place: Place) => {
      pushNavEntry({
        page: "map",
        selectedPlaceId: null,
        mapFocusPlaceId: place.id,
        exploreFilter,
      });
    },
    [exploreFilter, pushNavEntry]
  );

  const handleAddToItinerary = useCallback(
    (place: Place) => {
      setPendingItineraryPlace(place);
      navigate("itinerary");
    },
    [navigate]
  );

  const handleUseItineraryPreset = useCallback(
    (preset: ItineraryPreset) => {
      setPendingItineraryPreset(preset);
      navigate("itinerary");
    },
    [navigate]
  );

  const handleAuthSuccess = (profile: UserProfile, token: string) => {
    setAuthToken(token);
    setUser(profile);
    loadUserExtras();
  };

  // Restore the saved session from localStorage on refresh
  useEffect(() => {
    if (!getAuthToken()) return;
    api
      .getMe()
      .then((res) => {
        setUser(res.user);
        loadUserExtras();
      })
      .catch(() => {
        setAuthToken(null);
      });
  }, [loadUserExtras]);

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setFavoriteIds([]);
    setSavedItineraries([]);
    notify("Anda telah keluar dari akun.", "success");
    navigate("home");
  };

  return (
    <div className="pk-app relative min-h-screen overflow-x-clip pb-24 lg:pb-0">
      {/* ExplorePangkep Top Navigation Bar */}
      <header className="pk-header sticky top-0 z-40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center gap-3 md:gap-4 lg:gap-6">
            {/* Brand */}
            <button
              type="button"
              onClick={() => navigate("home")}
              className="flex shrink-0 items-center gap-2.5 text-left focus:outline-none"
              aria-label="ExplorePangkep"
            >
              <span className="pk-logo-mark relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl">
                <img
                  src="/logo.png"
                  alt=""
                  width={44}
                  height={44}
                  className="h-full w-full object-contain"
                  aria-hidden="true"
                />
              </span>
              <span className="pk-heading text-[19px] leading-none font-extrabold tracking-tight sm:text-xl">
                Explore<span className="pk-brand-accent">Pangkep</span>
              </span>
            </button>

            {/* Centered quick search (desktop) */}
            <form onSubmit={handleHeaderSearch} role="search" className="mx-auto hidden min-w-0 max-w-xl flex-1 md:block">
              <div className="relative">
                <Search className="pk-muted pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2" />
                <input
                  type="search"
                  value={headerSearch}
                  onChange={(e) => setHeaderSearch(e.target.value)}
                  placeholder="Cari hidden gem, pulau, atau bolu pangkep..."
                  aria-label="Cari hidden gem, pulau, atau bolu pangkep"
                  className="pk-search-input h-11 w-full rounded-full pr-4 pl-11 text-[13px]"
                />
              </div>
            </form>

            {/* Theme toggle + user profile avatar */}
            <div className="ml-auto flex shrink-0 items-center gap-2 md:ml-0">
              {(user?.role === "admin" || getAdminToken()) && (
                <button
                  type="button"
                  onClick={() => {
                    markAdminChatSeen();
                    setAdminLiveChatSignal((v) => v + 1);
                    navigate("admin");
                  }}
                  title={
                    adminChatUnread > 0
                      ? `${adminChatUnread} pesan live chat baru`
                      : "Notifikasi pesan masuk admin"
                  }
                  aria-label={
                    adminChatUnread > 0
                      ? `Buka notifikasi admin, ${adminChatUnread} pesan baru`
                      : "Buka notifikasi pesan masuk admin"
                  }
                  className="pk-icon-btn relative flex h-10 w-10 items-center justify-center rounded-full"
                >
                  <Bell className="h-[18px] w-[18px]" />
                  {adminChatUnread > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white ring-2 ring-[var(--pk-bg)]">
                      {adminChatUnread > 9 ? "9+" : adminChatUnread}
                    </span>
                  )}
                </button>
              )}
              {user?.role === "admin" && (
                <button
                  type="button"
                  onClick={() => navigate("admin")}
                  title="Buka Dashboard Admin"
                  aria-label="Buka Dashboard Admin"
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#047857] px-3 text-xs font-extrabold text-white hover:bg-[#064E3B]"
                >
                  <Shield className="h-4 w-4" />
                  <span>Admin</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
                aria-label={theme === "dark" ? "Ganti ke tema terang" : "Ganti ke tema gelap"}
                title={theme === "dark" ? "Tema terang" : "Tema gelap"}
                className="pk-icon-btn relative flex h-10 w-10 items-center justify-center rounded-full"
              >
                <Sun className={`h-[18px] w-[18px] transition-all duration-300 ${theme === "dark" ? "scale-100 rotate-0 opacity-100" : "scale-0 -rotate-90 opacity-0"}`} />
                <Moon className={`absolute h-[18px] w-[18px] transition-all duration-300 ${theme === "dark" ? "scale-0 rotate-90 opacity-0" : "scale-100 rotate-0 opacity-100"}`} />
              </button>

              <button
                type="button"
                onClick={() => navigate("profile")}
                title={user ? `Profil ${user.name}` : "Masuk / Profil"}
                aria-label={user ? `Profil ${user.name}` : "Masuk atau buka profil"}
                className="pk-avatar relative flex h-10 w-10 items-center justify-center rounded-full text-sm font-extrabold"
              >
                {user ? (
                  <span>{user.name.trim().charAt(0).toUpperCase() || "P"}</span>
                ) : (
                  <User className="h-[18px] w-[18px]" />
                )}
                <span className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-[var(--pk-bg)] bg-[#34D399]" />
              </button>
            </div>
          </div>

          {/* Centered quick search (mobile) */}
          <form onSubmit={handleHeaderSearch} role="search" className="pb-3 md:hidden">
            <div className="relative">
              <Search className="pk-muted pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2" />
              <input
                type="search"
                value={headerSearch}
                onChange={(e) => setHeaderSearch(e.target.value)}
                placeholder="Cari hidden gem, pulau, atau bolu pangkep..."
                aria-label="Cari hidden gem, pulau, atau bolu pangkep"
                className="pk-search-input h-11 w-full rounded-full pr-4 pl-10 text-[13px]"
              />
            </div>
          </form>

          {/* Desktop section navigation */}
          <nav aria-label="Navigasi utama desktop" className="hidden h-9 items-center justify-center gap-1 lg:flex">
            {NAV_LINKS.map((item) => {
              const active = page === item.id || (item.id === "explore" && page === "detail");
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => navigate(item.id)}
                  className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? "bg-[rgba(13,148,136,0.16)] text-[var(--pk-teal-ink)]"
                      : "pk-muted hover:bg-[var(--pk-chip-bg)] hover:text-[var(--pk-heading)]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className={`fixed top-20 right-4 z-50 flex max-w-sm items-center gap-2.5 rounded-2xl px-4 py-3 text-xs font-semibold shadow-xl ${
            toast.type === "error"
              ? "bg-red-700 text-white"
              : "bg-[#075B43] text-white"
          }`}
        >
          {toast.type === "error" ? (
            <XCircle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#EAF4EF]" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Main Content Container */}
      <main className="relative mx-auto max-w-7xl px-4 pt-5 sm:px-6 lg:px-8 lg:pt-6">
        {!isOnline && (
          <div
            role="status"
            className="mb-4 flex items-center justify-center gap-2 rounded-2xl border border-amber-500/25 bg-amber-50 px-4 py-2.5 text-center text-[11px] font-bold text-amber-900 sm:text-xs"
          >
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>{OFFLINE_BANNER_TEXT}</span>
          </div>
        )}
        <div className={isHome ? "" : "pk-paper rounded-[28px] p-4 sm:p-6 lg:p-8"}>
        {["culture", "gallery", "favorites", "contribute", "about", "about-pangkep", "maritime", "help", "admin"].includes(page) && (
          <div className="mb-4">
            <button
              type="button"
              onClick={() => goBack("home")}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-[#172B25]/12 bg-white px-4 text-xs font-semibold text-[#172B25] transition-colors hover:bg-[#EAF4EF] hover:text-[var(--pk-teal-ink)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Kembali</span>
            </button>
          </div>
        )}
        {loadError && places.length === 0 ? (
          <div className="rounded-3xl border border-red-200 bg-white p-10 text-center">
            <p className="text-base font-bold text-[#172B25]">{loadError}</p>
            <button
              type="button"
              onClick={loadPublicData}
              className="mt-4 min-h-[44px] rounded-xl bg-[#064E3B] px-5 text-sm font-semibold text-white"
            >
              Coba Muat Ulang
            </button>
          </div>
        ) : (
          <>
            {page === "home" && (
              <HomeView
                places={places}
                umkmStores={umkmStores}
                siteSettings={siteSettings}
                onSelectPlace={handleSelectPlace}
                onNavigate={navigate}
              />
            )}

            {page === "explore" && (
              <ExploreView
                places={places}
                categories={categories}
                regions={regions}
                favoriteIds={favoriteIds}
                initialFilter={exploreFilter}
                loading={loading}
                user={user}
                onNotify={notify}
                onRequireAuth={() => navigate("auth")}
                defaultWhatsapp={siteSettings.defaultWhatsapp}
                onToggleFavorite={handleToggleFavorite}
                onSelectPlace={handleSelectPlace}
              />
            )}

            {page === "map" && (
              <ExploreMapView
                places={places}
                focusedPlaceId={mapFocusPlaceId}
                onClearFocus={() => setMapFocusPlaceId(null)}
                favoriteIds={favoriteIds}
                onToggleFavorite={handleToggleFavorite}
                onSelectPlace={handleSelectPlace}
                onAddToItinerary={handleAddToItinerary}
              />
            )}

            {page === "itinerary" && (
              <ItineraryPlannerView
                places={places}
                user={user}
                pendingPlaceToAdd={pendingItineraryPlace}
                pendingPreset={pendingItineraryPreset}
                onClearPendingPlace={() => setPendingItineraryPlace(null)}
                onClearPendingPreset={() => setPendingItineraryPreset(null)}
                onSelectPlace={handleSelectPlace}
                onNotify={notify}
              />
            )}

            {page === "detail" && selectedPlaceId && (
              <PlaceDetailView
                placeId={selectedPlaceId}
                user={user}
                isFavorite={favoriteIds.includes(selectedPlaceId)}
                onToggleFavorite={handleToggleFavorite}
                onBack={() => goBack("explore")}
                onOpenOnMap={handleOpenOnMap}
                onAddToItinerary={handleAddToItinerary}
                onRequireAuth={() => navigate("auth")}
                onNotify={notify}
                defaultWhatsapp={siteSettings.defaultWhatsapp}
              />
            )}

            {page === "assistant" && (
              <AssistantView onSelectPlace={handleSelectPlace} />
            )}

            {page === "gallery" && (
              <GalleryView
                places={places}
                regions={regions}
                user={user}
                onRequireAuth={() => navigate("auth")}
                onNotify={notify}
              />
            )}

            {page === "culture" && (
              <CultureEventsView
                events={events}
                stories={stories}
                places={places}
                favoriteIds={favoriteIds}
                onToggleFavorite={handleToggleFavorite}
                onSelectPlace={handleSelectPlace}
                onNavigate={navigate}
              />
            )}

            {page === "contribute" && (
              <CommunityContributeView
                places={places}
                regions={regions}
                user={user}
                onNotify={notify}
              />
            )}

            {(page === "profile" || page === "auth") && (
              <ProfileAndAuthView
                user={user}
                places={places}
                favoriteIds={favoriteIds}
                likedIds={likedIds}
                dislikedIds={dislikedIds}
                onSetPreferenceFeedback={handleSetPreferenceFeedback}
                savedItineraries={savedItineraries}
                onAuthSuccess={handleAuthSuccess}
                onLogout={handleLogout}
                onToggleFavorite={handleToggleFavorite}
                onSelectPlace={handleSelectPlace}
                onNavigate={navigate}
                onPreferencesUpdated={(prefs) =>
                  setUser((prev) => (prev ? { ...prev, preferences: prefs } : prev))
                }
                onUserUpdated={(updated) => setUser(updated)}
                onRefreshPublicData={loadPublicData}
                onNotify={notify}
              />
            )}

            {page === "favorites" && (
              <FavoritesView
                places={places}
                favoriteIds={favoriteIds}
                savedItineraries={savedItineraries}
                onToggleFavorite={handleToggleFavorite}
                onSelectPlace={handleSelectPlace}
                onNavigate={navigate}
              />
            )}

            {page === "about" && <AboutView onNavigate={navigate} />}

            {page === "about-pangkep" && <AboutPangkepView onNavigate={navigate} places={places} umkmStores={umkmStores} onSelectPlace={handleSelectPlace} aboutHeroImage={siteSettings.aboutHeroImage} homeTitle={siteSettings.homeTitle} homeSubtitle={siteSettings.homeSubtitle} districtOverrides={districtOverrides} defaultWhatsapp={siteSettings.defaultWhatsapp} />} 

            {page === "maritime" && <MaritimeView heroImage={siteSettings.maritimeHeroImage} />}

            {page === "help" && <HelpCenterView onNavigate={navigate} />}

            {page === "admin" &&
              (user?.role === "admin" || getAdminToken() ? (
                <AdminDashboardView
                  user={user}
                  categories={categories}
                  places={places}
                  onRefreshPublicData={loadPublicData}
                  onNotify={notify}
                  onLogout={handleLogout}
                  openLiveChatSignal={adminLiveChatSignal}
                  onChatSeen={markAdminChatSeen}
                />
              ) : (
                <section className="mx-auto max-w-lg rounded-3xl border border-[#172B25]/8 bg-white p-8 text-center shadow-sm">
                  <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#064E3B] text-white">
                    <Shield className="h-7 w-7" />
                  </span>
                  <h1 className="mt-4 text-2xl font-extrabold text-[#172B25]">Akses Khusus Admin</h1>
                  <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                    Halaman ini hanya bisa dibuka oleh akun admin ExplorePangkep. Silakan masuk dengan akun admin terlebih dahulu.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate("profile")}
                    className="mt-5 inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[#047857] px-6 text-sm font-bold text-white hover:bg-[#064E3B]"
                  >
                    Masuk sebagai Admin
                  </button>
                </section>
              ))}
          </>
        )}
        </div>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="pk-footer relative mt-16">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div>
            <div className="flex items-center gap-3">
              <span className="pk-logo-mark flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl">
                <img
                  src="/logo.png"
                  alt="Logo ExplorePangkep"
                  width={56}
                  height={56}
                  loading="lazy"
                  className="h-full w-full object-contain"
                />
              </span>
              <div>
                <p className="pk-heading text-base font-extrabold tracking-tight">
                  Explore<span className="pk-brand-accent">Pangkep</span>
                </p>
                <p className="pk-muted mt-1 max-w-md text-xs leading-relaxed">
                  Discover Pangkep, Plan Your Journey · Platform Pariwisata &amp; UMKM Kabupaten Pangkajene dan Kepulauan.
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2">
              {[
                { label: "Instagram", href: "https://instagram.com/explorepangkep", icon: Instagram },
                { label: "Facebook", href: "https://facebook.com/explorepangkep", icon: Facebook },
                { label: "YouTube", href: "https://youtube.com/@explorepangkep", icon: Youtube },
                { label: "X", href: "https://x.com/explorepangkep", icon: Twitter },
              ].map((social) => {
                const Icon = social.icon;
                return (
                  <a
                    key={social.label}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={social.label}
                    title={social.label}
                    className="pk-muted flex h-9 w-9 items-center justify-center rounded-full border border-[var(--pk-border)] transition-colors hover:border-[#0D9488] hover:bg-[#0D9488] hover:text-white"
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </a>
                );
              })}
            </div>
          </div>

          <div className="pk-muted flex flex-wrap gap-x-6 gap-y-2 text-xs font-semibold">
            <button type="button" onClick={() => navigate("gallery")} className="hover:text-[var(--pk-teal-ink)]">
              Galeri Pangkep
            </button>
            <button type="button" onClick={() => navigate("culture")} className="hover:text-[var(--pk-teal-ink)]">
              Budaya &amp; Event
            </button>
            <button type="button" onClick={() => navigate("favorites")} className="hover:text-[var(--pk-teal-ink)]">
              Favorit
            </button>
            <button type="button" onClick={() => navigate("contribute")} className="hover:text-[var(--pk-teal-ink)]">
              Kontribusi Masyarakat
            </button>
            <button type="button" onClick={() => navigate("assistant")} className="hover:text-[var(--pk-teal-ink)]">
              Smart Travel Assistant
            </button>
            <button type="button" onClick={() => navigate("about-pangkep")} className="hover:text-[var(--pk-teal-ink)]">
              About Pangkep
            </button>
            <button type="button" onClick={() => navigate("maritime")} className="hover:text-[var(--pk-teal-ink)]">
              Cuaca Laut &amp; Jadwal Kapal
            </button>
            <button type="button" onClick={() => navigate("about")} className="hover:text-[var(--pk-teal-ink)]">
              Tentang Aplikasi
            </button>
            <button type="button" onClick={() => navigate("help")} className="hover:text-[var(--pk-teal-ink)]">
              Pusat Bantuan
            </button>
            {user?.role === "admin" && (
              <button type="button" onClick={() => navigate("admin")} className="hover:text-[var(--pk-teal-ink)]">
                Admin
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Interactive Mascot: Daeng Uda */}
      <DaengUdaMascot onNavigate={navigate} />

      {/* Mobile Bottom Navigation (5 items exact match to prompt) */}
      <nav
        aria-label="Navigasi utama mobile"
        className="pk-bottomnav fixed right-0 bottom-0 left-0 z-40 grid grid-cols-5 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {[
          { id: "home", label: "Beranda", icon: Home },
          { id: "explore", label: "Jelajah", icon: Compass },
          { id: "map", label: "Peta", icon: MapIcon },
          { id: "itinerary", label: "Itinerary", icon: Route },
          { id: "profile", label: "Profil", icon: User },
        ].map((tab) => {
          const Icon = tab.icon;
          const active =
            page === tab.id ||
            (tab.id === "explore" && page === "detail") ||
            (tab.id === "profile" && (page === "auth" || page === "favorites"));
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => navigate(tab.id as AppPage)}
              className={`flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] font-semibold transition-colors sm:text-[11px] ${
                active ? "text-[var(--pk-teal-ink)]" : "pk-muted"
              }`}
            >
              <Icon className={`h-5 w-5 shrink-0 ${active ? "stroke-[2.4]" : "stroke-[1.8]"}`} />
              <span className="leading-none">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
