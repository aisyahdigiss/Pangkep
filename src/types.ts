export type PlaceKind = "destination" | "culinary" | "umkm";

export type AppPage =
  | "home"
  | "explore"
  | "map"
  | "itinerary"
  | "culture"
  | "gallery"
  | "profile"
  | "detail"
  | "favorites"
  | "contribute"
  | "assistant"
  | "about"
  | "about-pangkep"
  | "maritime"
  | "help"
  | "admin"
  | "auth";

export interface Category {
  id: number;
  slug: string;
  name: string;
  group_type: "wisata" | "kuliner" | "umkm";
  description: string;
}

export interface Place {
  id: number;
  slug: string;
  kind: PlaceKind;
  category_slug: string;
  category_label: string;
  name: string;
  region: string;
  address: string;
  lat: number;
  lng: number;
  image_url: string;
  gallery_json: string;
  summary: string;
  description: string;
  opening_hours: string | null;
  hours_verified: number;
  ticket_info: string | null;
  ticket_verified: number;
  price_range: string | null;
  estimated_cost_idr: number;
  visit_duration_min: number;
  facilities_json: string;
  accessibility: string | null;
  tips: string | null;
  menu_or_products_json: string;
  contact_info: string | null;
  interests_json: string;
  is_popular: number;
  is_local_gem: number;
  is_demo: number;
  status: string;
  view_count: number;
  like_count: number;
  avg_rating: number;
  review_count: number;
}

export interface Review {
  id: number;
  place_id: number;
  place_name?: string;
  user_id: number | null;
  author_name: string;
  rating: number;
  comment: string;
  photo_url: string | null;
  rating_source: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
}

export interface Story {
  id: number;
  slug: string;
  title: string;
  category: string;
  read_time: string;
  image_url: string;
  excerpt: string;
  content: string;
  author: string;
  published_at: string;
  region?: string | null;
  meaning?: string | null;
}

export interface HeroSlide {
  id: string;
  image: string;
  alt: string;
  eyebrow: string;
  title: string;
  description: string;
}

export interface SiteSettings {
  homeSlides?: HeroSlide[];
  maritimeHeroImage?: string;
  aboutHeroImage?: string;
  homeTitle?: string;
  homeSubtitle?: string;
  defaultWhatsapp?: string;
}

export interface DistrictOverride {
  commodities?: string[];
  summary?: string;
  photo?: string;
  photoAlt?: string;
}

export type DistrictOverrides = Record<string, DistrictOverride>;

export interface RegionalEvent {
  id: number;
  slug: string;
  title: string;
  category: string;
  event_date: string;
  start_date?: string;
  end_date?: string;
  event_time?: string | null;
  location: string;
  region: string;
  image_url: string;
  description: string;
  is_demo: number;
  created_at: string;
}

export interface ItineraryStop {
  stopId: string;
  placeId: number;
  name: string;
  kind: PlaceKind;
  categoryLabel: string;
  region: string;
  imageUrl: string;
  lat: number;
  lng: number;
  startTime: string;
  endTime: string;
  durationMin: number;
  distanceFromPrevKm: number;
  travelTimeFromPrevMin: number;
  estimatedCostIdr: number;
  costVerified: boolean;
  note: string;
}

export interface ItineraryDay {
  day: number;
  theme: string;
  stops: ItineraryStop[];
  totalDistanceKm: number;
  totalEstimatedCostIdr: number;
}

export interface SavedItinerary {
  id: number;
  title: string;
  start_date?: string | null;
  duration_days: number;
  budget_tier: string;
  interests: string[];
  days: ItineraryDay[];
  total_estimated_cost_idr: number;
  share_code: string;
  created_at: string;
}

export interface ItineraryPreset {
  id: string;
  title: string;
  subtitle: string;
  durationDays: 1 | 2 | 3;
  interests: string[];
  pace: "santai" | "seimbang" | "eksploratif";
  budgetTier: "hemat" | "menengah" | "fleksibel";
  placeIds: number[];
}

export type AccountRole = "pembeli" | "umkm" | "admin";

export interface UmkmProfile {
  id: number;
  user_id: number;
  owner_name: string;
  business_name: string;
  category: string;
  region: string;
  village?: string | null;
  whatsapp: string;
  payment_method?: string;
  qris_image_url?: string | null;
  place_id: number | null;
  status: "pending" | "approved" | "inactive";
  created_at: string;
}

export interface Product {
  id: number;
  umkm_id: number;
  name: string;
  price: number;
  unit: string;
  description: string;
  image_url: string;
  is_available: number;
  created_at: string;
}

export interface UmkmStore extends UmkmProfile {
  products: Product[];
}

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  role: AccountRole | "user";
  phone?: string | null;
  preferences: string[];
  umkm?: UmkmProfile | null;
  created_at?: string;
}

export interface GalleryPhoto {
  id: number;
  user_id: number | null;
  uploader_name: string;
  title: string;
  caption: string;
  region: string;
  place_id: number | null;
  place_name?: string | null;
  image_url: string;
  status: string;
  created_at: string;
}

export type ShipScheduleCategory = "pemkab" | "wisata" | "perintis";

export type ShipScheduleStatus =
  | "operasional"
  | "sesuai_jadwal"
  | "gangguan"
  | "tidak_beroperasi"
  | "info";

export interface ShipSchedule {
  id: number;
  slug: string;
  category: ShipScheduleCategory | string;
  route_name: string;
  vessel: string;
  origin: string;
  destination: string;
  departure_time: string;
  return_time: string;
  duration: string;
  operating_days: string;
  status: ShipScheduleStatus | string;
  status_note: string;
  sort_order: number;
  updated_at: string;
}

export interface ShipScheduleInput {
  category?: ShipScheduleCategory | string;
  routeName?: string;
  vessel?: string;
  origin?: string;
  destination?: string;
  departureTime?: string;
  returnTime?: string;
  duration?: string;
  operatingDays?: string;
  status?: ShipScheduleStatus | string;
  statusNote?: string;
  sortOrder?: number;
}

export interface Contribution {
  id: number;
  submitter_name: string;
  contribution_type: "destination" | "umkm" | "photo" | "correction";
  place_id: number | null;
  title: string;
  category_label: string;
  region: string;
  village?: string | null;
  payment_method?: string | null;
  qris_image_url?: string | null;
  address: string | null;
  description: string;
  photo_url: string | null;
  contact_info: string | null;
  status: "pending" | "approved" | "rejected";
  admin_note: string | null;
  created_at: string;
}
