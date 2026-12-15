import { readFileSync, writeFileSync } from "node:fs";

function patch(path, reps) {
  let s = readFileSync(path, "utf8");
  const nl = s.includes("\r\n") ? "\r\n" : "\n";
  let t = s.replaceAll("\r\n", "\n");
  for (const [o, n] of reps) {
    if (!t.includes(o)) { console.error("NOT FOUND " + path + ": " + o.slice(0, 160)); process.exit(1); }
    t = t.replace(o, n);
  }
  writeFileSync(path, t.replaceAll("\n", nl));
  console.log("patched " + path);
}

// types.ts
patch("src/types.ts", [
  [
    `export interface Story {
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
}`,
    `export interface Story {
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
}

export interface DistrictOverride {
  commodities?: string[];
  summary?: string;
  photo?: string;
  photoAlt?: string;
}

export type DistrictOverrides = Record<string, DistrictOverride>;`,
  ],
  [
    `  event_date: string;
  location: string;`,
    `  event_date: string;
  start_date?: string;
  end_date?: string;
  event_time?: string | null;
  location: string;`,
  ],
]);

// api.ts
patch("src/api.ts", [
  [
    `  Product,
  RegionalEvent,`,
    `  Product,
  RegionalEvent,
  DistrictOverrides,`,
  ],
  [
    `      regions: string[];
      umkmStores?: UmkmProfile[];
    }>("/api/bootstrap"),`,
    `      regions: string[];
      umkmStores?: UmkmProfile[];
      siteSettings?: Record<string, string>;
      districtOverrides?: DistrictOverrides;
    }>("/api/bootstrap"),`,
  ],
  [
    `  adminDeleteShipSchedule: (id: number) =>`,
    `  // Admin CRUD cerita budaya
  getAdminStories: () =>
    apiFetch<{ stories: Story[] }>("/api/admin/stories", { useAdminToken: true }),
  adminCreateStory: (payload: Record<string, unknown>) =>
    apiFetch<{ message: string }>("/api/admin/stories", {
      method: "POST",
      body: JSON.stringify(payload),
      useAdminToken: true,
    }),
  adminUpdateStory: (id: number, payload: Record<string, unknown>) =>
    apiFetch<{ message: string }>(\`/api/admin/stories/\${id}\`, {
      method: "PUT",
      body: JSON.stringify(payload),
      useAdminToken: true,
    }),
  adminDeleteStory: (id: number) =>
    apiFetch<{ message: string }>(\`/api/admin/stories/\${id}\`, {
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
    apiFetch<{ message: string }>(\`/api/admin/umkm/\${id}\`, {
      method: "PUT",
      body: JSON.stringify(payload),
      useAdminToken: true,
    }),
  adminDeleteUmkm: (id: number) =>
    apiFetch<{ message: string }>(\`/api/admin/umkm/\${id}\`, {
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

  adminDeleteShipSchedule: (id: number) =>`,
  ],
]);

console.log("ok");
