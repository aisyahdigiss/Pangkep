import type {
  Category,
  Contribution,
  GalleryPhoto,
  ItineraryDay,
  Place,
  Product,
  RegionalEvent,
  Review,
  SavedItinerary,
  Story,
  UmkmProfile,
  UmkmStore,
  UserProfile,
} from "./types";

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

async function apiFetch<T>(
  url: string,
  options: RequestInit & { useAdminToken?: boolean } = {}
): Promise<T> {
  const { useAdminToken, ...fetchOpts } = options;
  const headers = new Headers(fetchOpts.headers);
  if (!headers.has("Content-Type") && fetchOpts.body) {
    headers.set("Content-Type", "application/json");
  }
  const token = useAdminToken ? memoryAdminToken : getAuthToken();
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
    }>("/api/admin/umkm"),

  updateUmkmStatus: (id: number, status: "approved" | "pending" | "inactive") =>
    apiFetch<{ message: string }>(`/api/admin/umkm/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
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
    }>("/api/admin/users"),

  getMe: () => apiFetch<{ user: UserProfile }>("/api/auth/me"),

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
};
