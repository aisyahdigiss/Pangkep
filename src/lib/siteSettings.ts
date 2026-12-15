import type { DistrictOverrides, HeroSlide, SiteSettings } from "../types";

export const DEFAULT_HOME_SLIDES: HeroSlide[] = [
  {
    id: "karst",
    image: "/src/assets/images/rammang_rammang_hero_1797221897340.jpg",
    alt: "Menara karst purba dan hamparan hijau Balocci, Pangkep",
    eyebrow: "Balocci & Tondong Tallasa",
    title: "Pegunungan Karst Terbesar Kedua di Dunia",
    description:
      "Menara karst purba yang megah berdiri di atas sawah hijau berkabut — lanskap ikonik Pangkep yang diakui dunia.",
  },
  {
    id: "spermonde",
    image: "/src/assets/images/pangkep_marine_island_1797221897512.jpg",
    alt: "Pantai pasir putih dan laut toska di Kepulauan Spermonde",
    eyebrow: "Pulau Camba-Cambang & Spermonde",
    title: "115 Gugusan Pulau Eksotis",
    description:
      "Pasir putih lembut dan air toska sebening kaca di jantung Kepulauan Spermonde, dekat dari dermaga Maccini Baji.",
  },
  {
    id: "leang-lonrong",
    image: "/src/assets/images/pangkep_leang_lonrong_1797221990001.jpg",
    alt: "Mata air jernih Leang Lonrong yang mengalir dari tebing karst",
    eyebrow: "Leang Lonrong · Minasatene",
    title: "Hidden Gem Wisata Alam Pangkep",
    description:
      "Mata air jernih yang mengalir langsung dari tebing karst prasejarah — sejuk, tenang, dan masih jarang dikunjungi.",
  },
  {
    id: "kapoposang",
    image: "/src/assets/images/pangkep_kapoposang_underwater_1797221990002.jpg",
    alt: "Penyu hijau berenang di atas terumbu karang Pulau Kapoposang",
    eyebrow: "Pulau Kapoposang Marine Park",
    title: "Surga Bawah Laut Pulau Kapoposang",
    description:
      "Terumbu karang warna-warni dan penyu hijau yang berenang bebas di taman wisata perairan kebanggaan Pangkep.",
  },
  {
    id: "senja-tambak",
    image: "/src/assets/images/pangkep_sunset_tambak_1797221990003.jpg",
    alt: "Senja keemasan di atas tambak pesisir Pangkep",
    eyebrow: "Bandeng Tanpa Duri & Sop Saudara",
    title: "Senja Tambak & Kuliner Khas Pangkep",
    description:
      "Langit jingga di atas tambak pesisir, berpadu dengan bandeng tanpa duri dan Sop Saudara yang bikin rindu.",
  },
];

export function parseSiteSettings(raw: Record<string, string> | undefined): SiteSettings {
  const out: SiteSettings = {};
  if (!raw) return out;
  if (raw["site_home_slides"]) {
    try {
      const arr = JSON.parse(raw["site_home_slides"]) as HeroSlide[];
      if (Array.isArray(arr) && arr.length > 0) out.homeSlides = arr;
    } catch {
      // keep default
    }
  }
  if (raw["site_maritime_hero_image"]) out.maritimeHeroImage = raw["site_maritime_hero_image"];
  if (raw["site_about_hero_image"]) out.aboutHeroImage = raw["site_about_hero_image"];
  if (raw["site_home_title"]) out.homeTitle = raw["site_home_title"];
  if (raw["site_home_subtitle"]) out.homeSubtitle = raw["site_home_subtitle"];
  if (raw["site_default_whatsapp"]) out.defaultWhatsapp = raw["site_default_whatsapp"];
  return out;
}

export function getHomeSlides(settings?: SiteSettings | null): HeroSlide[] {
  if (settings?.homeSlides && settings.homeSlides.length > 0) return settings.homeSlides;
  return DEFAULT_HOME_SLIDES;
}

export function getDistrictOverride(
  overrides: DistrictOverrides | undefined | null,
  code: string
) {
  return overrides?.[code];
}
