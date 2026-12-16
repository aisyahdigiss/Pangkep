import type {
  Category,
  Contribution,
  GalleryPhoto,
  ItineraryDay,
  Place,
  Product,
  RegionalEvent,
  DistrictOverrides,
  Review,
  SavedItinerary,
  ShipSchedule,
  ShipScheduleInput,
  Story,
  UmkmProfile,
  UmkmStore,
  UserProfile,
} from "./types";
import {
  readCache,
  SHIP_SCHEDULES_CACHE_KEY,
  wilayahVillagesCacheKey,
  WILAYAH_DISTRICTS_CACHE_KEY,
  writeCache,
} from "./utils/offlineCache";

export const PANGKEP_REGION_CODE = "73.10";

export interface WilayahDistrictRaw {
  code: string;
  name: string;
}

export interface WilayahVillageRaw {
  code: string;
  name: string;
}

export interface WilayahListResponse<T> {
  data: T[];
  meta?: {
    updated_at?: string;
    administrative_area_level?: number;
  };
}

const AUTH_TOKEN_KEY = "explorepangkep.auth.token";
let memoryToken: string | null = null;
let memoryAdminToken: string | null = null;

export function setAuthToken(token: string | null) {
  memoryToken = token;
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // localStorage can be blocked; keep the in-memory session only
  }
}

export function getAuthToken(): string | null {
  if (memoryToken) return memoryToken;
  try {
    memoryToken = localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    memoryToken = null;
  }
  return memoryToken;
}

export function setAdminToken(token: string | null) {
  memoryAdminToken = token;
}

export function getAdminToken(): string | null {
  return memoryAdminToken;
}

// Token admin untuk request non-apiFetch (mis. live chat): token passcode
// dashboard, atau token login akun admin bila masuk lewat halaman profil.
export function getAdminAuthToken(): string | null {
  return memoryAdminToken || getAuthToken();
}

async function apiFetch<T>(
  url: string,
  options: RequestInit & { useAdminToken?: boolean } = {}
): Promise<T> {
  const { useAdminToken, ...fetchOpts } = options;
  const headers = new Headers(fetchOpts.headers);
  if (!headers.has("Content-Type") && fetchOpts.body) {
    headers.set("Content-Type", "application/json");
  }
  // Panel admin di halaman profil memakai token login admin biasa, sedangkan
  // dashboard admin memakai token passcode. Pakai salah satu yang tersedia.
  const token = useAdminToken ? memoryAdminToken || getAuthToken() : getAuthToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(url, { ...fetchOpts, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Permintaan gagal (${res.status})`);
  }
  return data as T;
}

export const api = {
  bootstrap: () =>
    apiFetch<{
      dbMode: "turso" | "local";
      categories: Category[];
      places: Place[];
      stories: Story[];
      events: RegionalEvent[];
      regions: string[];
      umkmStores?: UmkmProfile[];
      siteSettings?: Record<string, string>;
      districtOverrides?: DistrictOverrides;
    }>("/api/bootstrap"),

  getPlaces: (params: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== "" && v !== "all") {
        sp.set(k, String(v));
      }
    }
    return apiFetch<{ places: Place[] }>(`/api/places?${sp.toString()}`);
  },

  getPlaceDetail: (id: number) =>
    apiFetch<{ place: Place; reviews: Review[] }>(`/api/places/${id}`),

  submitReview: (
    placeId: number,
    payload: { authorName?: string; rating: number; comment: string; photoUrl?: string }
  ) =>
    apiFetch<{ message: string }>(`/api/places/${placeId}/reviews`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  register: (payload: {
    name: string;
    email: string;
    password: string;
    preferences: string[];
    role?: "pembeli" | "umkm";
    phone?: string;
    ownerName?: string;
    businessName?: string;
    businessCategory?: string;
    region?: string;
    village?: string;
    paymentMethod?: "qris" | "bayar_nanti";
    qrisImageUrl?: string;
    whatsapp?: string;
  }) =>
    apiFetch<{ token: string; user: UserProfile }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiFetch<{ token: string; user: UserProfile }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getUmkmCatalog: () => apiFetch<{ stores: UmkmStore[] }>("/api/umkm"),

  getUmkmByPlace: (placeId: number) =>
    apiFetch<{ store: UmkmStore | null }>(`/api/umkm/place/${placeId}`),

  getMyUmkmStore: () =>
    apiFetch<{ store: UmkmProfile | null; products: Product[] }>("/api/umkm/mine"),

  updateMyUmkmStore: (payload: {
    ownerName?: string;
    businessName?: string;
    category?: string;
    region?: string;
    village?: string | null;
    whatsapp?: string;
    paymentMethod?: "qris" | "bayar_nanti";
    qrisImageUrl?: string | null;
  }) =>
    apiFetch<{ message: string; store: UmkmProfile }>("/api/umkm/mine", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  createProduct: (payload: {
    name: string;
    price: number;
    unit: string;
    description?: string;
    imageUrl?: string;
    isAvailable?: boolean;
  }) =>
    apiFetch<{ message: string; products: Product[] }>("/api/umkm/products", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateProduct: (
    id: number,
    payload: {
      name?: string;
      price?: number;
      unit?: string;
      description?: string;
      imageUrl?: string;
      isAvailable?: boolean;
    }
  ) =>
    apiFetch<{ message: string; products: Product[] }>(`/api/umkm/products/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteProduct: (id: number) =>
    apiFetch<{ message: string; products: Product[] }>(`/api/umkm/products/${id}`, {
      method: "DELETE",
    }),

  getAdminUmkmPartners: () =>
    apiFetch<{
      partners: Array<UmkmProfile & { owner_email: string; product_count: number }>;
    }>("/api/admin/umkm", { useAdminToken: true }),

  getUmkmStore: (id: number) =>
    apiFetch<{ store: UmkmStore | null }>(`/api/umkm/${id}`),

  updateUmkmStatus: (id: number, status: "approved" | "pending" | "inactive") =>
    apiFetch<{ message: string }>(`/api/admin/umkm/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
      useAdminToken: true,
    }),

  getAdminUsers: () =>
    apiFetch<{
      users: Array<{
        id: number;
        name: string;
        email: string;
        role: "pembeli" | "umkm" | "admin";
        phone: string | null;
        business_name: string | null;
        umkm_status: string | null;
        created_at: string;
      }>;
    }>("/api/admin/users", { useAdminToken: true }),

  adminCreateAdmin: (payload: { name: string; email: string; password: string; phone?: string }) =>
    apiFetch<{
      message: string;
      admin: { id: number; name: string; email: string; role: string; phone: string | null };
    }>("/api/admin/admins", {
      method: "POST",
      body: JSON.stringify(payload),
      useAdminToken: true,
    }),

  getMe: () => apiFetch<{ user: UserProfile }>("/api/auth/me"),

  updateProfile: (payload: { name?: string; phone?: string }) =>
    apiFetch<{ message: string; user: UserProfile }>("/api/auth/profile", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  updatePreferences: (preferences: string[]) =>
    apiFetch<{ preferences: string[] }>("/api/auth/preferences", {
      method: "PUT",
      body: JSON.stringify({ preferences }),
    }),

  getFavorites: () => apiFetch<{ favoriteIds: number[] }>("/api/favorites"),

  toggleFavorite: (placeId: number) =>
    apiFetch<{ saved: boolean; favoriteIds: number[]; placeId: number; likeCount: number }>("/api/favorites/toggle", {
      method: "POST",
      body: JSON.stringify({ placeId }),
    }),

  generateItinerary: (payload: {
    durationDays: number;
    interests: string[];
    budgetTier: "hemat" | "menengah" | "fleksibel";
    pace: "santai" | "seimbang" | "eksploratif";
    mustVisitIds: number[];
  }) =>
    apiFetch<{ days: ItineraryDay[]; totalEstimatedCostIdr: number }>(
      "/api/itineraries/generate",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  getMyItineraries: () =>
    apiFetch<{ itineraries: SavedItinerary[] }>("/api/itineraries"),

  getSharedItinerary: (code: string) =>
    apiFetch<{ itinerary: SavedItinerary }>(`/api/itineraries/share/${encodeURIComponent(code)}`),

  saveItinerary: (payload: {
    title: string;
    startDate?: string | null;
    durationDays: number;
    budgetTier: string;
    interests: string[];
    days: ItineraryDay[];
    totalEstimatedCostIdr: number;
  }) =>
    apiFetch<{ id: number; shareCode: string; message: string }>("/api/itineraries", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteItinerary: (id: number) =>
    apiFetch<{ message: string }>(`/api/itineraries/${id}`, {
      method: "DELETE",
    }),

  getGallery: (params: { region?: string; q?: string } = {}) => {
    const sp = new URLSearchParams();
    if (params.region) sp.set("region", params.region);
    if (params.q) sp.set("q", params.q);
    const qs = sp.toString();
    return apiFetch<{ photos: GalleryPhoto[] }>(
      `/api/gallery${qs ? `?${qs}` : ""}`
    );
  },

  uploadGalleryPhoto: (payload: {
    title: string;
    caption?: string;
    region?: string;
    placeId?: number | null;
    imageDataUrl: string;
  }) =>
    apiFetch<{ message: string; photo: GalleryPhoto }>("/api/gallery", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteGalleryPhoto: (id: number) =>
    apiFetch<{ message: string }>(`/api/gallery/${id}`, {
      method: "DELETE",
    }),

  getMyContributions: () =>
    apiFetch<{ contributions: Contribution[] }>("/api/contributions/mine"),

  submitContribution: (payload: {
    submitterName?: string;
    contributionType: "destination" | "umkm" | "photo" | "correction";
    placeId?: number | null;
    title: string;
    categoryLabel: string;
    region: string;
    village?: string;
    paymentMethod?: "qris" | "bayar_nanti";
    qrisImageUrl?: string;
    address?: string;
    description: string;
    photoUrl?: string;
    contactInfo?: string;
  }) =>
    apiFetch<{ message: string }>("/api/contributions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  assistantChat: (payload: {
    message: string;
    history: Array<{ role: "user" | "assistant"; text: string }>;
  }) =>
    apiFetch<{ reply: string; recommendedPlaces: Place[] }>("/api/assistant/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Admin APIs
  getAdminBootstrapStatus: () =>
    apiFetch<{ hasPasscodeEnv: boolean; isClaimed: boolean }>(
      "/api/admin/bootstrap-status"
    ),

  claimAdmin: (passcode: string) =>
    apiFetch<{ token: string; message: string }>("/api/admin/claim", {
      method: "POST",
      body: JSON.stringify({ passcode }),
    }),

  adminLogin: (passcode: string) =>
    apiFetch<{ token: string }>("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({ passcode }),
    }),

  getAdminOverview: () =>
    apiFetch<{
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
    }>("/api/admin/overview", { useAdminToken: true }),

  adminCreatePlace: (payload: Record<string, unknown>) =>
    apiFetch<{ message: string }>("/api/admin/places", {
      method: "POST",
      body: JSON.stringify(payload),
      useAdminToken: true,
    }),

  adminUpdatePlace: (id: number, payload: Record<string, unknown>) =>
    apiFetch<{ message: string }>(`/api/admin/places/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
      useAdminToken: true,
    }),

  adminDeletePlace: (id: number) =>
    apiFetch<{ message: string }>(`/api/admin/places/${id}`, {
      method: "DELETE",
      useAdminToken: true,
    }),

  adminCreateEvent: (payload: {
    title: string;
    category: string;
    eventDate: string;
    location: string;
    region: string;
    description: string;
    imageUrl?: string;
    isDemo?: boolean;
  }) =>
    apiFetch<{ message: string }>("/api/admin/events", {
      method: "POST",
      body: JSON.stringify(payload),
      useAdminToken: true,
    }),

  adminUpdateEvent: (
    id: number,
    payload: {
      title?: string;
      category?: string;
      eventDate?: string;
      location?: string;
      region?: string;
      description?: string;
      imageUrl?: string;
    }
  ) =>
    apiFetch<{ message: string }>(`/api/admin/events/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
      useAdminToken: true,
    }),

  adminDeleteEvent: (id: number) =>
    apiFetch<{ message: string }>(`/api/admin/events/${id}`, {
      method: "DELETE",
      useAdminToken: true,
    }),

  adminModerateContribution: (
    id: number,
    status: "approved" | "rejected",
    adminNote?: string
  ) =>
    apiFetch<{ message: string }>(`/api/admin/contributions/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status, adminNote }),
      useAdminToken: true,
    }),

  adminModerateReview: (id: number, status: "approved" | "rejected") =>
    apiFetch<{ message: string }>(`/api/admin/reviews/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
      useAdminToken: true,
    }),

  adminCreateCategory: (payload: {
    name: string;
    groupType: string;
    description: string;
  }) =>
    apiFetch<{ message: string }>("/api/admin/categories", {
      method: "POST",
      body: JSON.stringify(payload),
      useAdminToken: true,
    }),

  // Jadwal kapal kepulauan (publik)
  getShipSchedules: async () => {
    try {
      const res = await apiFetch<{ schedules: ShipSchedule[] }>("/api/ship-schedules");
      if (Array.isArray(res.schedules)) {
        writeCache(SHIP_SCHEDULES_CACHE_KEY, res.schedules);
      }
      return res;
    } catch (err) {
      const cached = readCache<ShipSchedule[]>(SHIP_SCHEDULES_CACHE_KEY);
      if (cached && Array.isArray(cached.data)) {
        return { schedules: cached.data };
      }
      throw err;
    }
  },

  // Admin CRUD jadwal kapal
  getAdminShipSchedules: () =>
    apiFetch<{ schedules: ShipSchedule[] }>("/api/admin/ship-schedules", {
      useAdminToken: true,
    }),

  adminCreateShipSchedule: (payload: ShipScheduleInput) =>
    apiFetch<{ message: string }>("/api/admin/ship-schedules", {
      method: "POST",
      body: JSON.stringify(payload),
      useAdminToken: true,
    }),

  adminUpdateShipSchedule: (id: number, payload: ShipScheduleInput) =>
    apiFetch<{ message: string }>(`/api/admin/ship-schedules/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
      useAdminToken: true,
    }),

  // Admin CRUD cerita budaya
  getAdminStories: () =>
    apiFetch<{ stories: Story[] }>("/api/admin/stories", { useAdminToken: true }),
  adminCreateStory: (payload: Record<string, unknown>) =>
    apiFetch<{ message: string }>("/api/admin/stories", {
      method: "POST",
      body: JSON.stringify(payload),
      useAdminToken: true,
    }),
  adminUpdateStory: (id: number, payload: Record<string, unknown>) =>
    apiFetch<{ message: string }>(`/api/admin/stories/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
      useAdminToken: true,
    }),
  adminDeleteStory: (id: number) =>
    apiFetch<{ message: string }>(`/api/admin/stories/${id}`, {
      method: "DELETE",
      useAdminToken: true,
    }),

  // Admin hero & banner settings
  getAdminSiteSettings: () =>
    apiFetch<{ settings: Record<string, string> }>("/api/admin/site-settings", { useAdminToken: true }),
  adminSaveSiteSettings: (settings: Record<string, string>) =>
    apiFetch<{ message: string }>("/api/admin/site-settings", {
      method: "PUT",
      body: JSON.stringify({ settings }),
      useAdminToken: true,
    }),

  // Admin kecamatan / hasil bumi
  getAdminDistrictOverrides: () =>
    apiFetch<{ overrides: DistrictOverrides }>("/api/admin/district-overrides", { useAdminToken: true }),
  adminSaveDistrictOverrides: (overrides: DistrictOverrides) =>
    apiFetch<{ message: string }>("/api/admin/district-overrides", {
      method: "PUT",
      body: JSON.stringify({ overrides }),
      useAdminToken: true,
    }),

  // Admin UMKM full CRUD
  adminCreateUmkm: (payload: Record<string, unknown>) =>
    apiFetch<{ message: string }>("/api/admin/umkm", {
      method: "POST",
      body: JSON.stringify(payload),
      useAdminToken: true,
    }),
  adminUpdateUmkm: (id: number, payload: Record<string, unknown>) =>
    apiFetch<{ message: string }>(`/api/admin/umkm/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
      useAdminToken: true,
    }),
  adminDeleteUmkm: (id: number) =>
    apiFetch<{ message: string }>(`/api/admin/umkm/${id}`, {
      method: "DELETE",
      useAdminToken: true,
    }),

  // Admin backup & reset
  getAdminBackup: () =>
    apiFetch<Record<string, unknown>>("/api/admin/backup", { useAdminToken: true }),
  adminResetData: (confirm: string) =>
    apiFetch<{ message: string }>("/api/admin/reset-data", {
      method: "POST",
      body: JSON.stringify({ confirm }),
      useAdminToken: true,
    }),

  adminDeleteShipSchedule: (id: number) =>
    apiFetch<{ message: string }>(`/api/admin/ship-schedules/${id}`, {
      method: "DELETE",
      useAdminToken: true,
    }),

  getWilayahDistricts: async () => {
    try {
      const res = await apiFetch<WilayahListResponse<WilayahDistrictRaw>>(
        `/api/wilayah/districts/${PANGKEP_REGION_CODE}`
      );
      if (Array.isArray(res.data) && res.data.length > 0) {
        writeCache(WILAYAH_DISTRICTS_CACHE_KEY, res);
      }
      return res;
    } catch (err) {
      const cached = readCache<WilayahListResponse<WilayahDistrictRaw>>(
        WILAYAH_DISTRICTS_CACHE_KEY
      );
      if (cached) return cached.data;
      throw err;
    }
  },

  getWilayahVillages: async (districtCode: string) => {
    const key = wilayahVillagesCacheKey(districtCode);
    try {
      const res = await apiFetch<WilayahListResponse<WilayahVillageRaw>>(
        `/api/wilayah/villages/${encodeURIComponent(districtCode)}`
      );
      if (Array.isArray(res.data)) {
        writeCache(key, res);
      }
      return res;
    } catch (err) {
      const cached = readCache<WilayahListResponse<WilayahVillageRaw>>(key);
      if (cached) return cached.data;
      throw err;
    }
  },
};
