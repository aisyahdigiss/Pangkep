import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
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
  Menu,
  PlusCircle,
  Route,
  Sparkles,
  Twitter,
  User,
  X,
  XCircle,
  Youtube,
} from "lucide-react";
import { api, getAuthToken, setAuthToken } from "./api";
import { AdminDashboardView } from "./components/AdminDashboardView";
import { AssistantView } from "./components/AssistantView";
import { CommunityContributeView } from "./components/CommunityContributeView";
import { CultureEventsView } from "./components/CultureEventsView";
import { DaengUdaMascot } from "./components/DaengUdaMascot";
import { ExploreMapView } from "./components/ExploreMapView";
import { ExploreView } from "./components/ExploreView";
import { GalleryView } from "./components/GalleryView";
import { HomeView } from "./components/HomeView";
import { ItineraryPlannerView } from "./components/ItineraryPlannerView";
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
  UserProfile,
} from "./types";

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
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

  const notify = useCallback((message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const applyNavEntry = useCallback((entry: NavHistoryEntry) => {
    setPage(entry.page);
    setSelectedPlaceId(entry.selectedPlaceId);
    setMapFocusPlaceId(entry.mapFocusPlaceId);
    setExploreFilter(entry.exploreFilter || {});
    setMobileMenuOpen(false);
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
    return () => window.removeEventListener("popstate", onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyNavEntry]);

  // Close mobile menu on Escape
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileMenuOpen]);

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

  const goBack = useCallback(
    (fallback: AppPage = "home") => {
      setMobileMenuOpen(false);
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

  const mobileExtraLinks: { id: AppPage; label: string; icon: typeof Calendar }[] = [
    { id: "gallery", label: "Galeri Pangkep", icon: Images },
    { id: "culture", label: "Budaya & Event", icon: Calendar },
    { id: "assistant", label: "Smart Travel Assistant", icon: Sparkles },
    { id: "favorites", label: `Favorit (${favoriteIds.length})`, icon: Heart },
    { id: "contribute", label: "Kontribusi Masyarakat", icon: PlusCircle },
    { id: "about", label: "Tentang Aplikasi", icon: Info },
    { id: "help", label: "Pusat Bantuan", icon: HelpCircle },
  ];

  return (
    <div className="min-h-screen bg-[#FAFAFC] pb-24 text-[#172B25] lg:pb-0">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-[#172B25]/8 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:gap-8 lg:px-8">
          {/* Zone 1: Single-line Wordmark */}
          <button
            type="button"
            onClick={() => navigate("home")}
            className="shrink-0 truncate text-left text-[17px] leading-none font-extrabold tracking-tight text-[#047857] sm:text-lg"
          >
            ExplorePangkep
          </button>

          {/* Zone 2: Single-Line Navigation Links */}
          <nav aria-label="Navigasi utama desktop" className="hidden items-center gap-4 text-sm font-semibold text-[#64748B] lg:flex xl:gap-5">
            {[
              { id: "home", label: "Beranda" },
              { id: "explore", label: "Jelajah" },
              { id: "map", label: "Peta" },
              { id: "itinerary", label: "Itinerary" },
              { id: "culture", label: "Budaya" },
              { id: "gallery", label: "Galeri" },
              { id: "assistant", label: "Asisten AI" },
            ].map((item) => {
              const active =
                page === item.id || (item.id === "explore" && page === "detail");
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => navigate(item.id as AppPage)}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
                    active ? "text-[#075B43]" : "hover:text-[#172B25]"
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute right-0 -bottom-0.5 left-0 h-0.5 rounded-full bg-[#075B43]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action + Mobile Drawer Toggle */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigate("profile")}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#047857] px-3 py-2 text-xs font-bold whitespace-nowrap text-white transition-colors hover:bg-[#065F46] sm:gap-2 sm:px-4"
            >
              <User className="h-4 w-4 shrink-0" />
              <span className="max-w-[84px] truncate sm:max-w-[140px]">
                <span className="hidden sm:inline">{user ? user.name : "Masuk / Profil"}</span>
                <span className="sm:hidden">{user ? "Profil" : "Masuk"}</span>
              </span>
            </button>

            <button
              type="button"
              aria-label={mobileMenuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#172B25]/12 bg-white text-[#172B25] transition-colors hover:bg-[#EAF4EF] hover:text-[#075B43] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile/Tablet Quick Menu Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[#172B25]/8 bg-white px-4 py-3 shadow-lg lg:hidden">
            <div className="mx-auto grid max-w-7xl grid-cols-2 gap-2 sm:grid-cols-3">
              {mobileExtraLinks.map((item) => {
                const Icon = item.icon;
                const active = page === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`flex min-h-[42px] items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[#075B43] text-white"
                        : "bg-[#F5F5F0] text-[#172B25] hover:bg-[#EAF4EF] hover:text-[#075B43]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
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
      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        {["culture", "gallery", "favorites", "contribute", "about", "help", "admin"].includes(page) && (
          <div className="mb-4">
            <button
              type="button"
              onClick={() => goBack("home")}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-full border border-[#172B25]/12 bg-white px-4 text-xs font-semibold text-[#172B25] transition-colors hover:bg-[#EAF4EF] hover:text-[#075B43]"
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
                stories={stories}
                events={events}
                regions={regions}
                user={user}
                favoriteIds={favoriteIds}
                likedIds={likedIds}
                dislikedIds={dislikedIds}
                onSetPreferenceFeedback={handleSetPreferenceFeedback}
                onToggleFavorite={handleToggleFavorite}
                onSelectPlace={handleSelectPlace}
                onUseItineraryPreset={handleUseItineraryPreset}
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

            {page === "help" && <HelpCenterView onNavigate={navigate} />}

            {page === "admin" && (
              <AdminDashboardView
                categories={categories}
                onRefreshPublicData={loadPublicData}
                onNotify={notify}
              />
            )}
          </>
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="mt-16 border-t border-[#172B25]/8 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div>
            <p className="text-base font-extrabold text-[#075B43]">
              ExplorePangkep
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              Discover Pangkep, Plan Your Journey · Platform Pariwisata &amp; UMKM Kabupaten Pangkajene dan Kepulauan.
            </p>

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
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[#172B25]/10 text-[#64748B] transition-colors hover:border-[#075B43] hover:bg-[#075B43] hover:text-white"
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </a>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs font-semibold text-[#64748B]">
            <button type="button" onClick={() => navigate("gallery")} className="hover:text-[#075B43]">
              Galeri Pangkep
            </button>
            <button type="button" onClick={() => navigate("culture")} className="hover:text-[#075B43]">
              Budaya &amp; Event
            </button>
            <button type="button" onClick={() => navigate("favorites")} className="hover:text-[#075B43]">
              Favorit
            </button>
            <button type="button" onClick={() => navigate("contribute")} className="hover:text-[#075B43]">
              Kontribusi Masyarakat
            </button>
            <button type="button" onClick={() => navigate("assistant")} className="hover:text-[#075B43]">
              Smart Travel Assistant
            </button>
            <button type="button" onClick={() => navigate("about")} className="hover:text-[#075B43]">
              Tentang Aplikasi
            </button>
            <button type="button" onClick={() => navigate("help")} className="hover:text-[#075B43]">
              Pusat Bantuan
            </button>
            <button type="button" onClick={() => navigate("admin")} className="hover:text-[#075B43]">
              Admin
            </button>
          </div>
        </div>
      </footer>

      {/* Interactive Mascot: Daeng Uda */}
      <DaengUdaMascot onNavigate={navigate} />

      {/* Mobile Bottom Navigation (5 items exact match to prompt) */}
      <nav
        aria-label="Navigasi utama mobile"
        className="fixed right-0 bottom-0 left-0 z-40 grid grid-cols-5 border-t border-[#172B25]/10 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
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
                active ? "text-[#047857]" : "text-[#64748B]"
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
