import { createClient, type Client } from "@libsql/client";
import crypto from "node:crypto";
import { refreshDestinationData } from "./destinations-refresh.ts";

let client: Client | null = null;

function createDbClient(url: string, authToken?: string): Client {
  return createClient({
    url,
    authToken: authToken || undefined,
  });
}

function resetCachedClient() {
  if (client) {
    try {
      client.close();
    } catch {
      // Ignore close errors when replacing the cached client.
    }
    client = null;
  }
}

export function getTursoConfigStatus(): { configured: boolean; hasToken: boolean } {
  return {
    configured: Boolean(process.env.TURSO_DATABASE_URL?.trim()),
    hasToken: Boolean(process.env.TURSO_AUTH_TOKEN?.trim()),
  };
}

export async function testTursoConnection(url: string, authToken: string): Promise<void> {
  const testClient = createDbClient(url, authToken);
  try {
    await testClient.execute("SELECT 1");
  } finally {
    try {
      testClient.close();
    } catch {
      // Ignore close errors after the connection test.
    }
  }
}

export function applyTursoConfig(url: string, authToken: string): void {
  process.env.TURSO_DATABASE_URL = url;
  process.env.TURSO_AUTH_TOKEN = authToken;
  resetCachedClient();
}

export function clearTursoConfig(): void {
  delete process.env.TURSO_DATABASE_URL;
  delete process.env.TURSO_AUTH_TOKEN;
  resetCachedClient();
}

export function getDb(): Client {
  if (client) return client;

  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (url) {
    client = createDbClient(url, authToken || undefined);
  } else {
    client = createClient({
      url: "file:pangkep-local.db",
    });
  }

  return client;
}

export function isUsingRemoteTurso(): boolean {
  return Boolean(process.env.TURSO_DATABASE_URL?.trim());
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, "hex");
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    preferences_json TEXT NOT NULL DEFAULT '["alam","kuliner"]',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    group_type TEXT NOT NULL,
    description TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS places (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL,
    category_slug TEXT NOT NULL,
    category_label TEXT NOT NULL,
    name TEXT NOT NULL,
    region TEXT NOT NULL,
    address TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    image_url TEXT NOT NULL,
    gallery_json TEXT NOT NULL DEFAULT '[]',
    summary TEXT NOT NULL,
    description TEXT NOT NULL,
    opening_hours TEXT,
    hours_verified INTEGER NOT NULL DEFAULT 0,
    ticket_info TEXT,
    ticket_verified INTEGER NOT NULL DEFAULT 0,
    price_range TEXT,
    estimated_cost_idr INTEGER NOT NULL DEFAULT 0,
    visit_duration_min INTEGER NOT NULL DEFAULT 90,
    facilities_json TEXT NOT NULL DEFAULT '[]',
    accessibility TEXT,
    tips TEXT,
    menu_or_products_json TEXT NOT NULL DEFAULT '[]',
    contact_info TEXT,
    interests_json TEXT NOT NULL DEFAULT '[]',
    is_popular INTEGER NOT NULL DEFAULT 0,
    is_local_gem INTEGER NOT NULL DEFAULT 0,
    is_demo INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'approved',
    view_count INTEGER NOT NULL DEFAULT 0,
    like_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    place_id INTEGER NOT NULL,
    user_id INTEGER,
    author_name TEXT NOT NULL,
    rating INTEGER NOT NULL,
    comment TEXT NOT NULL,
    photo_url TEXT,
    rating_source TEXT NOT NULL DEFAULT 'Pengguna Aplikasi',
    status TEXT NOT NULL DEFAULT 'approved',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS favorites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    place_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, place_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (place_id) REFERENCES places(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS itineraries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    title TEXT NOT NULL,
    duration_days INTEGER NOT NULL,
    budget_tier TEXT NOT NULL,
    interests_json TEXT NOT NULL,
    days_json TEXT NOT NULL,
    total_estimated_cost_idr INTEGER NOT NULL DEFAULT 0,
    share_code TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    submitter_name TEXT NOT NULL,
    contribution_type TEXT NOT NULL,
    place_id INTEGER,
    title TEXT NOT NULL,
    category_label TEXT NOT NULL,
    region TEXT NOT NULL,
    village TEXT,
    address TEXT,
    description TEXT NOT NULL,
    photo_url TEXT,
    payment_method TEXT,
    qris_image_url TEXT,
    contact_info TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    admin_note TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS stories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    read_time TEXT NOT NULL,
    image_url TEXT NOT NULL,
    excerpt TEXT NOT NULL,
    content TEXT NOT NULL,
    author TEXT NOT NULL,
    published_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    event_date TEXT NOT NULL,
    location TEXT NOT NULL,
    region TEXT NOT NULL,
    image_url TEXT NOT NULL,
    description TEXT NOT NULL,
    is_demo INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS umkm_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE,
    owner_name TEXT NOT NULL,
    business_name TEXT NOT NULL,
    category TEXT NOT NULL,
    region TEXT NOT NULL,
    village TEXT,
    whatsapp TEXT NOT NULL,
    payment_method TEXT NOT NULL DEFAULT 'bayar_nanti',
    qris_image_url TEXT,
    place_id INTEGER,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    umkm_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    price INTEGER NOT NULL DEFAULT 0,
    unit TEXT NOT NULL DEFAULT 'porsi',
    description TEXT,
    image_url TEXT,
    is_available INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (umkm_id) REFERENCES umkm_profiles(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS gallery_photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    uploader_name TEXT NOT NULL,
    title TEXT NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    region TEXT NOT NULL DEFAULT 'Pangkep',
    place_id INTEGER,
    image_url TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'approved',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  )`,
  `CREATE TABLE IF NOT EXISTS ship_schedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL DEFAULT 'pemkab',
    route_name TEXT NOT NULL,
    vessel TEXT NOT NULL DEFAULT '',
    origin TEXT NOT NULL DEFAULT '',
    destination TEXT NOT NULL DEFAULT '',
    departure_time TEXT NOT NULL DEFAULT '',
    return_time TEXT NOT NULL DEFAULT '',
    duration TEXT NOT NULL DEFAULT '',
    operating_days TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'operasional',
    status_note TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS chat_sessions (
    id TEXT PRIMARY KEY,
    visitor_name TEXT NOT NULL,
    visitor_token TEXT NOT NULL,
    topic TEXT NOT NULL DEFAULT 'Umum',
    status TEXT NOT NULL DEFAULT 'pending',
    visitor_seen_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
  )`
];

const IMG_KARST = "/src/assets/images/rammang_rammang_hero_1797221897340.jpg";
const IMG_MARINE = "/src/assets/images/pangkep_marine_island_1797221897512.jpg";
const IMG_GEOPARK = "/src/assets/images/pangkep_geopark_heritage_1797221896664.jpg";
const IMG_CULINARY = "/src/assets/images/pangkep_kuliner_sop_saudara_1797221897812.jpg";
const IMG_UMKM = "/src/assets/images/pangkep_umkm_dange_craft_1797221896093.jpg";

export async function initializeDatabase(): Promise<void> {
  const db = getDb();

  for (const stmt of SCHEMA_STATEMENTS) {
    await db.execute(stmt);
  }

  try {
    await db.execute("ALTER TABLE itineraries ADD COLUMN start_date TEXT");
  } catch {
    // Column already exists
  }

  try {
    await db.execute("ALTER TABLE users ADD COLUMN phone TEXT");
  } catch {
    // Column already exists
  }

  try {
    await db.execute("ALTER TABLE places ADD COLUMN like_count INTEGER NOT NULL DEFAULT 0");
  } catch {
    // Column already exists
  }

  // Event date range + time + story region (admin CRUD, idempotent)
  for (const [table, col, def] of [
    ["events", "start_date", "TEXT"],
    ["events", "end_date", "TEXT"],
    ["events", "event_time", "TEXT"],
    ["stories", "region", "TEXT"],
    ["stories", "meaning", "TEXT"],
  ] as const) {
    try {
      await db.execute(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    } catch {
      // Column already exists
    }
  }

  // UMKM village / payment columns (idempotent migrations)
  for (const [table, col, def] of [
    ["umkm_profiles", "village", "TEXT"],
    ["umkm_profiles", "payment_method", "TEXT NOT NULL DEFAULT 'bayar_nanti'"],
    ["umkm_profiles", "qris_image_url", "TEXT"],
    ["contributions", "village", "TEXT"],
    ["contributions", "payment_method", "TEXT"],
    ["contributions", "qris_image_url", "TEXT"],
  ] as const) {
    try {
      await db.execute(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    } catch {
      // Column already exists
    }
  }

  const catCount = await db.execute("SELECT COUNT(*) as cnt FROM categories");
  if (Number(catCount.rows[0]?.cnt ?? 0) === 0) {
    const categories = [
      ["wisata-alam", "Wisata Alam", "wisata", "Pegunungan karst, air terjun, dan ekowisata mangrove Pangkep."],
      ["wisata-bahari", "Wisata Bahari", "wisata", "Gugusan pulau eksotis dan terumbu karang Kepulauan Spermonde."],
      ["wisata-budaya", "Budaya & Sejarah", "wisata", "Situs sejarah, peninggalan adat, dan wisata religi lokal."],
      ["geosite-geopark", "Geosite & Geopark", "wisata", "Kawasan geopark karst Maros-Pangkep dan gua prasejarah."],
      ["makanan-khas", "Makanan Khas", "kuliner", "Hidangan autentik Pangkep seperti Sop Saudara dan olahan bandeng."],
      ["rumah-makan", "Restoran & Rumah Makan", "kuliner", "Rumah makan keluarga dan sajian bahari pesisir."],
      ["jajanan-lokal", "Jajanan Lokal", "kuliner", "Kue tradisional dan jajanan pasar khas Sulawesi Selatan."],
      ["oleh-oleh", "Oleh-Oleh", "umkm", "Buah tangan kuliner kemasan khas Kabupaten Pangkep."],
      ["produk-umkm", "Produk UMKM", "umkm", "Olahan hasil bumi, kopi pegunungan, dan perikanan lokal."],
      ["kerajinan-lokal", "Kerajinan Lokal", "umkm", "Kriya anyaman bambu, rotan, dan tenun tradisional Pangkep."]
    ];
    for (const [slug, name, group_type, description] of categories) {
      await db.execute({
        sql: "INSERT INTO categories (slug, name, group_type, description) VALUES (?, ?, ?, ?)",
        args: [slug, name, group_type, description]
      });
    }
  }

  const placeCount = await db.execute("SELECT COUNT(*) as cnt FROM places");
  if (Number(placeCount.rows[0]?.cnt ?? 0) === 0) {
    const places = [
      {
        slug: "taman-prasejarah-sumpang-bita",
        kind: "destination",
        category_slug: "geosite-geopark",
        category_label: "Geosite & Geopark",
        name: "Taman Purbakala Sumpang Bita",
        region: "Balocci",
        address: "Kelurahan Balocci Baru, Kecamatan Balocci, Kabupaten Pangkep",
        lat: -4.8428,
        lng: 119.6584,
        image_url: IMG_GEOPARK,
        gallery_json: JSON.stringify([IMG_GEOPARK, IMG_KARST]),
        summary: "Situs gua karst prasejarah dengan ratusan anak tangga batu dan pemandangan lembah hijau Pangkep.",
        description: "Taman Purbakala Sumpang Bita merupakan bagian dari kawasan UNESCO Global Geopark Maros-Pangkep. Pengunjung dapat mendaki tangga batu yang teduh di bawah kanopi hutan menuju mulut gua tempat ditemukannya lukisan dinding prasejarah dan panorama gugusan menara karst.",
        opening_hours: "08.00 – 17.00 WITA (Perkiraan jam buka)",
        hours_verified: 0,
        ticket_info: "Belum terverifikasi resmi (siapkan dana masuk kawasan wisata lokal)",
        ticket_verified: 0,
        price_range: "Terjangkau",
        estimated_cost_idr: 25000,
        visit_duration_min: 120,
        facilities_json: JSON.stringify(["Area Parkir", "Gazebo Istirahat", "Jalur Tangga Batu", "Papan Informasi"]),
        accessibility: "Memerlukan kondisi fisik cukup baik karena terdapat ratusan anak tangga menanjak menuju gua.",
        tips: "Datang pada pagi hari pukul 08.00–10.00 WITA untuk udara sejuk dan pencahayaan terbaik di antara tebing karst. Gunakan alas kaki anti-slip.",
        menu_or_products_json: JSON.stringify(["Pemandu Lokal Geopark", "Spot Foto Lembah Karst"]),
        contact_info: "Pokdarwis Balocci (Kontak belum terverifikasi)",
        interests_json: JSON.stringify(["budaya", "alam", "geopark"]),
        is_popular: 1,
        is_local_gem: 0,
        view_count: 412
      },
      {
        slug: "pulau-camba-cambang",
        kind: "destination",
        category_slug: "wisata-bahari",
        category_label: "Wisata Bahari",
        name: "Pulau Camba-Cambang",
        region: "Liukang Tupabbiring",
        address: "Kepulauan Spermonde, akses via Dermaga Maccini Baji, Pangkep",
        lat: -4.8576,
        lng: 119.4525,
        image_url: IMG_MARINE,
        gallery_json: JSON.stringify([IMG_MARINE, IMG_KARST]),
        summary: "Pulau pasir putih terdekat dari daratan Pangkep dengan air laut jernih dan dermaga kayu fotogenik.",
        description: "Pulau Camba-Cambang menjadi gerbang wisata bahari paling ramah diakses di Kabupaten Pangkep. Dikelilingi air laut berwarna toska yang tenang, pulau ini cocok untuk berenang santai, bermain kayak, maupun menikmati senja di Kepulauan Spermonde.",
        opening_hours: "Akses penyeberangan 07.30 – 16.30 WITA (Bergantung cuaca & jadwal perahu)",
        hours_verified: 0,
        ticket_info: "Belum terverifikasi resmi (biaya perahu penyeberangan bervariasi sesuai kapasitas)",
        ticket_verified: 0,
        price_range: "Menengah",
        estimated_cost_idr: 150000,
        visit_duration_min: 180,
        facilities_json: JSON.stringify(["Dermaga Kayu", "Gazebo Pantai", "Mushola", "Penyewaan Alat Snorkeling"]),
        accessibility: "Dapat diakses menggunakan perahu nelayan atau speedboat dari Dermaga Maccini Baji maupun Pelabuhan Pangkajene.",
        tips: "Bawa pelindung matahari, uang tunai secukupnya, dan periksa prakiraan tinggi gelombang sebelum menyeberang.",
        menu_or_products_json: JSON.stringify(["Snorkeling Perairan Dangkal", "Keliling Pulau", "Olahan Ikan Nelayan"]),
        contact_info: "Dermaga Wisata Maccini Baji",
        interests_json: JSON.stringify(["bahari", "alam"]),
        is_popular: 1,
        is_local_gem: 0,
        view_count: 528
      },
      {
        slug: "kawasan-karst-leang-lonrong",
        kind: "destination",
        category_slug: "wisata-alam",
        category_label: "Wisata Alam",
        name: "Mata Air & Gua Karst Leang Lonrong",
        region: "Minasatene",
        address: "Desa Panaikang, Kecamatan Minasatene, Kabupaten Pangkep",
        lat: -4.839,
        lng: 119.612,
        image_url: IMG_KARST,
        gallery_json: JSON.stringify([IMG_KARST, IMG_GEOPARK]),
        summary: "Perpaduan aliran sungai jernih dari perut bukit karst, rindangnya pepohonan, dan suasana desa yang tenang.",
        description: "Leang Lonrong menawarkan kesegaran mata air alami yang keluar langsung dari celah batu gamping raksasa. Kawasan ini menjadi tempat favorit keluarga dan wisatawan minat khusus untuk menyusuri gua dangkal dan bersantai di tepian air yang sejuk.",
        opening_hours: "08.00 – 17.00 WITA (Perkiraan jam buka)",
        hours_verified: 0,
        ticket_info: "Belum terverifikasi resmi",
        ticket_verified: 0,
        price_range: "Hemat",
        estimated_cost_idr: 20000,
        visit_duration_min: 120,
        facilities_json: JSON.stringify(["Kolam Alami", "Area Parkir", "Toilet", "Warung Warga"]),
        accessibility: "Akses jalan darat beraspal dari pusat Kota Pangkajene sekitar 15–20 menit.",
        tips: "Bawa pakaian ganti jika ingin berendam di mata air jernih dan jaga kebersihan area karst.",
        menu_or_products_json: JSON.stringify(["Berenang di Mata Air", "Jelajah Mulut Gua", "Kuliner Desa"]),
        contact_info: "Pengelola Desa Wisata Panaikang",
        interests_json: JSON.stringify(["alam", "geopark"]),
        is_popular: 1,
        is_local_gem: 1,
        view_count: 344
      },
      {
        slug: "pulau-kapoposang",
        kind: "destination",
        category_slug: "wisata-bahari",
        category_label: "Wisata Bahari",
        name: "Taman Wisata Perairan Pulau Kapoposang",
        region: "Liukang Tupabbiring",
        address: "Kecamatan Liukang Tupabbiring, Kabupaten Pangkep",
        lat: -4.6989,
        lng: 118.9606,
        image_url: IMG_MARINE,
        gallery_json: JSON.stringify([IMG_MARINE]),
        summary: "Surga menyelam di ujung barat Kepulauan Spermonde dengan terumbu karang sehat dan habitat penyu.",
        description: "Pulau Kapoposang adalah destinasi bahari unggulan Pangkep yang dikenal hingga level nasional sebagai kawasan konservasi terumbu karang. Visibilitas airnya yang tinggi menjadikan lokasi ini ideal bagi penyelam, snorkeler, dan pelestari ekosistem laut.",
        opening_hours: "Kunjungan disarankan pagi hari atau menginap di homestay warga",
        hours_verified: 0,
        ticket_info: "Belum terverifikasi resmi (tergantung sewa kapal wisata & izin konservasi)",
        ticket_verified: 0,
        price_range: "Fleksibel",
        estimated_cost_idr: 450000,
        visit_duration_min: 300,
        facilities_json: JSON.stringify(["Homestay Warga", "Pos Konservasi", "Spot Diving", "Dermaga"]),
        accessibility: "Memerlukan penyeberangan laut sekitar 2–3 jam dengan perahu bermotor dari Pangkep atau Makassar.",
        tips: "Musim terbaik berkunjung adalah April–Oktober saat gelombang laut relatif tenang. Jangan menyentuh terumbu karang.",
        menu_or_products_json: JSON.stringify(["Diving & Snorkeling", "Pengamatan Penyu", "Menginap di Homestay"]),
        contact_info: "Kelompok Wisata Bahari Kapoposang",
        interests_json: JSON.stringify(["bahari", "alam"]),
        is_popular: 1,
        is_local_gem: 0,
        view_count: 390
      },
      {
        slug: "gunung-bulusaraung",
        kind: "destination",
        category_slug: "wisata-alam",
        category_label: "Wisata Alam",
        name: "Puncak Karst Gunung Bulusaraung",
        region: "Balocci",
        address: "Desa Tompo Bulu, Kecamatan Balocci, Kabupaten Pangkep",
        lat: -4.9181,
        lng: 119.7569,
        image_url: IMG_KARST,
        gallery_json: JSON.stringify([IMG_KARST, IMG_GEOPARK]),
        summary: "Jalur pendakian karst ikonik dengan hamparan awan pagi dan pemandangan perbukitan Taman Nasional.",
        description: "Berada dalam bentang alam Taman Nasional Bantimurung-Bulusaraung, Gunung Bulusaraung terkenal dengan puncak batu karstnya yang dramatis. Pendakian dari pos Tompo Bulu dapat ditempuh dalam beberapa jam menuju panorama 360 derajat Kabupaten Pangkep.",
        opening_hours: "Registrasi pendakian mengikuti aturan pos Taman Nasional (Belum terverifikasi)",
        hours_verified: 0,
        ticket_info: "Belum terverifikasi resmi",
        ticket_verified: 0,
        price_range: "Hemat",
        estimated_cost_idr: 35000,
        visit_duration_min: 240,
        facilities_json: JSON.stringify(["Pos Registrasi", "Area Berkemah", "Warung Basecamp", "Pemandu Lokal"]),
        accessibility: "Cocok untuk pendaki pemula hingga menengah dengan jalur berbatu dan tangga karst.",
        tips: "Bawa jaket hangat, senter kepala jika mendaki dini hari untuk melihat matahari terbit, serta bawa kembali seluruh sampah.",
        menu_or_products_json: JSON.stringify(["Pendakian Sunrise", "Fotografi Lanskap Karst"]),
        contact_info: "Pos Pendakian Tompo Bulu",
        interests_json: JSON.stringify(["alam", "geopark"]),
        is_popular: 1,
        is_local_gem: 0,
        view_count: 475
      },
      {
        slug: "danau-hijau-balocci",
        kind: "destination",
        category_slug: "geosite-geopark",
        category_label: "Geosite & Geopark",
        name: "Lembah & Danau Hijau Balocci",
        region: "Balocci",
        address: "Kecamatan Balocci, Kabupaten Pangkep",
        lat: -4.892,
        lng: 119.665,
        image_url: IMG_GEOPARK,
        gallery_json: JSON.stringify([IMG_GEOPARK, IMG_KARST]),
        summary: "Cekungan air berwarna hijau zamrud yang dikelilingi dinding tebing karst menjulang.",
        description: "Tersembunyi di antara lanskap batu kapur Balocci, Danau Hijau menghadirkan kontras warna air zamrud dan tebing alami. Tempat ini ramai dikunjungi penikmat fotografi alam serta pelancong yang melintasi jalur wisata Balocci.",
        opening_hours: "Waktu terbaik kunjungan 07.00 – 16.30 WITA",
        hours_verified: 0,
        ticket_info: "Belum terverifikasi resmi",
        ticket_verified: 0,
        price_range: "Hemat",
        estimated_cost_idr: 15000,
        visit_duration_min: 75,
        facilities_json: JSON.stringify(["Spot Pandang", "Area Parkir Warga"]),
        accessibility: "Akses jalan desa memerlukan kendaraan yang prima; berhati-hati di tepi tebing.",
        tips: "Utamakan keselamatan saat mengambil foto di tepian tebing batu dan hindari berenang tanpa pengawasan.",
        menu_or_products_json: JSON.stringify(["Panorama Tebing Karst", "Wisata Fotografi"]),
        contact_info: "Belum tersedia kontak pengelola terverifikasi",
        interests_json: JSON.stringify(["alam", "geopark"]),
        is_popular: 0,
        is_local_gem: 1,
        view_count: 265
      },
      {
        slug: "mangrove-dewi-biringkassi",
        kind: "destination",
        category_slug: "wisata-alam",
        category_label: "Wisata Alam",
        name: "Ekowisata Mangrove Dewi Biringkassi",
        region: "Bungoro",
        address: "Desa Bulu Cindea, Kecamatan Bungoro, Kabupaten Pangkep",
        lat: -4.8115,
        lng: 119.513,
        image_url: IMG_MARINE,
        gallery_json: JSON.stringify([IMG_MARINE]),
        summary: "Jalur tracking kayu di tengah hutan bakau pesisir dengan pemandangan tambak dan matahari terbenam.",
        description: "Ekowisata Mangrove Biringkassi mengajak wisatawan menyusuri lorong rimbun pohon bakau sambil mengenal peran penting ekosistem pesisir bagi nelayan dan petambak bandeng Pangkep.",
        opening_hours: "08.00 – 18.00 WITA (Perkiraan jam buka)",
        hours_verified: 0,
        ticket_info: "Belum terverifikasi resmi",
        ticket_verified: 0,
        price_range: "Hemat",
        estimated_cost_idr: 15000,
        visit_duration_min: 90,
        facilities_json: JSON.stringify(["Jembatan Kayu", "Menara Pandang", "Gazebo", "Area Parkir"]),
        accessibility: "Ramah keluarga dan mudah diakses dari jalan poros Trans-Sulawesi di Bungoro.",
        tips: "Waktu paling syahdu berkunjung adalah pukul 16.30 WITA menjelang senja.",
        menu_or_products_json: JSON.stringify(["Tracking Mangrove", "Edukasi Ekosistem Pesisir"]),
        contact_info: "Pokdarwis Biringkassi",
        interests_json: JSON.stringify(["alam", "bahari", "budaya"]),
        is_popular: 0,
        is_local_gem: 1,
        view_count: 210
      },
      {
        slug: "air-terjun-baruttung",
        kind: "destination",
        category_slug: "wisata-alam",
        category_label: "Wisata Alam",
        name: "Air Terjun Baruttung Tondong Tallasa",
        region: "Tondong Tallasa",
        address: "Kecamatan Tondong Tallasa, Kabupaten Pangkep",
        lat: -4.881,
        lng: 119.698,
        image_url: IMG_GEOPARK,
        gallery_json: JSON.stringify([IMG_GEOPARK]),
        summary: "Air terjun bertingkat di pedalaman perbukitan Tondong Tallasa yang masih asri dan alami.",
        description: "Terletak di wilayah dataran tinggi Pangkep, Air Terjun Baruttung menawarkan udara pegunungan yang segar, aliran air jernih berbatu, dan suasana pedesaan penghasil kopi serta gula aren.",
        opening_hours: "08.00 – 16.00 WITA",
        hours_verified: 0,
        ticket_info: "Belum terverifikasi resmi",
        ticket_verified: 0,
        price_range: "Hemat",
        estimated_cost_idr: 15000,
        visit_duration_min: 120,
        facilities_json: JSON.stringify(["Jalur Trekking Alami", "Area Istirahat Sederhana"]),
        accessibility: "Memerlukan jalan kaki sekitar 20–30 menit dari titik parkir dusun.",
        tips: "Hindari berkunjung saat hujan deras dan gunakan sandal gunung yang kuat.",
        menu_or_products_json: JSON.stringify(["Trekking Hutan Pegunungan", "Wisata Air Segar"]),
        contact_info: "Warga Desa Tondong Tallasa",
        interests_json: JSON.stringify(["alam"]),
        is_popular: 0,
        is_local_gem: 1,
        view_count: 185
      },
      {
        slug: "warung-sop-saudara-pangkajene",
        kind: "culinary",
        category_slug: "makanan-khas",
        category_label: "Makanan Khas",
        name: "Warung Sop Saudara Citra Pangkep",
        region: "Pangkajene",
        address: "Jl. Sultan Hasanuddin, Kecamatan Pangkajene, Kabupaten Pangkep",
        lat: -4.8372,
        lng: 119.5528,
        image_url: IMG_CULINARY,
        gallery_json: JSON.stringify([IMG_CULINARY]),
        summary: "Sajian ikonik Sop Saudara asli Pangkep dengan kuah rempah gurih, daging sapi empuk, bihun, dan perkedel.",
        description: "Pangkep adalah tanah kelahiran kuliner legendaris Sop Saudara. Warung ini menyajikan racikan kuah kaldu berempah hangat bersama irisan daging sapi, paru goreng renyah, bihun, perkedel kentang, serta pendamping ikan bolu (bandeng) bakar khas daerah.",
        opening_hours: "08.00 – 21.00 WITA (Perkiraan jam buka)",
        hours_verified: 0,
        ticket_info: null,
        ticket_verified: 0,
        price_range: "Rp25.000 – Rp45.000 / porsi (Estimasi)",
        estimated_cost_idr: 40000,
        visit_duration_min: 60,
        facilities_json: JSON.stringify(["Area Makan Keluarga", "Parkir Motor & Mobil", "Bawa Pulang"]),
        accessibility: "Berada tepat di jalur utama Kota Pangkajene, mudah dijangkau semua kendaraan.",
        tips: "Pesan seporsi Sop Saudara lengkap bersama ikan bandeng bakar dan sambal kecap jeruk nipis.",
        menu_or_products_json: JSON.stringify(["Sop Saudara Daging Spesial", "Ikan Bandeng Bakar", "Perkedel Kentang", "Es Teh Jeruk"]),
        contact_info: "Informasi kontak tersedia di lokasi",
        interests_json: JSON.stringify(["kuliner", "budaya"]),
        is_popular: 1,
        is_local_gem: 0,
        view_count: 488
      },
      {
        slug: "pondok-bandeng-bakar-labakkang",
        kind: "culinary",
        category_slug: "rumah-makan",
        category_label: "Restoran & Rumah Makan",
        name: "Pondok Bandeng Tambak Labakkang",
        region: "Labakkang",
        address: "Kawasan Jalan Poros Labakkang, Kabupaten Pangkep",
        lat: -4.7652,
        lng: 119.5665,
        image_url: IMG_CULINARY,
        gallery_json: JSON.stringify([IMG_CULINARY]),
        summary: "Rumah makan tepi tambak yang mengolah ikan bandeng segar hasil budidaya masyarakat Pangkep.",
        description: "Kabupaten Pangkep dikenal sebagai salah satu sentra ikan bandeng terbaik di Sulawesi Selatan. Pondok ini menyajikan bandeng bakar rica, pallumara bandeng kuah kuning, dan olahan udang tambak dengan suasana saung terbuka yang sejuk.",
        opening_hours: "10.00 – 21.00 WITA",
        hours_verified: 0,
        ticket_info: null,
        ticket_verified: 0,
        price_range: "Rp35.000 – Rp75.000 / porsi (Estimasi)",
        estimated_cost_idr: 55000,
        visit_duration_min: 75,
        facilities_json: JSON.stringify(["Saung Tepi Tambak", "Mushola", "Parkir Luas", "Toilet"]),
        accessibility: "Akses mudah dari jalan raya Trans-Sulawesi arah utara Pangkep.",
        tips: "Cocok untuk makan siang rombongan setelah atau sebelum menyeberang ke kepulauan.",
        menu_or_products_json: JSON.stringify(["Bandeng Bakar Tanpa Duri", "Pallumara Kepala Bandeng", "Udang Goreng Mentega", "Sambal Mangga"]),
        contact_info: "Informasi kontak tersedia di lokasi",
        interests_json: JSON.stringify(["kuliner", "bahari"]),
        is_popular: 1,
        is_local_gem: 1,
        view_count: 312
      },
      {
        slug: "kedai-dange-minasatene",
        kind: "culinary",
        category_slug: "jajanan-lokal",
        category_label: "Jajanan Lokal",
        name: "Dapur Dange Tradisional Minasatene",
        region: "Minasatene",
        address: "Poros Minasatene–Balocci, Kecamatan Minasatene, Pangkep",
        lat: -4.848,
        lng: 119.589,
        image_url: IMG_UMKM,
        gallery_json: JSON.stringify([IMG_UMKM]),
        summary: "Kue dange hangat berbahan sagu, kelapa parut, dan gula aren yang dipanggang di tungku tanah liat.",
        description: "Dange merupakan jajanan khas masyarakat Pangkep yang dibuat dengan cara dipanggang menggunakan cetakan tembikar di atas bara api. Aroma kelapa sangrai dan manisnya gula aren sangat pas dinikmati hangat bersama kopi lokal.",
        opening_hours: "07.00 – 17.00 WITA",
        hours_verified: 0,
        ticket_info: null,
        ticket_verified: 0,
        price_range: "Rp10.000 – Rp25.000 / paket (Estimasi)",
        estimated_cost_idr: 20000,
        visit_duration_min: 40,
        facilities_json: JSON.stringify(["Dapur Terbuka Tradisional", "Tempat Duduk Singkat", "Kemasan Oleh-Oleh"]),
        accessibility: "Berada di jalur strategis menuju kawasan wisata Balocci dan Sumpang Bita.",
        tips: "Pesan selagi masih baru diangkat dari cetakan tanah liat agar teksturnya renyah di luar dan lembut di dalam.",
        menu_or_products_json: JSON.stringify(["Dange Gula Merah", "Dange Original Kelapa", "Kopi Tubruk Pangkep"]),
        contact_info: "Informasi kontak tersedia di lokasi",
        interests_json: JSON.stringify(["kuliner", "budaya"]),
        is_popular: 0,
        is_local_gem: 1,
        view_count: 279
      },
      {
        slug: "seafood-dermaga-maccini-baji",
        kind: "culinary",
        category_slug: "rumah-makan",
        category_label: "Restoran & Rumah Makan",
        name: "Kuliner Pesisir Dermaga Maccini Baji",
        region: "Labakkang",
        address: "Area Dermaga Maccini Baji, Pangkep",
        lat: -4.826,
        lng: 119.498,
        image_url: IMG_CULINARY,
        gallery_json: JSON.stringify([IMG_CULINARY, IMG_MARINE]),
        summary: "Hidangan laut segar hasil tangkapan nelayan kepulauan Spermonde tepat di tepi dermaga.",
        description: "Menawarkan sajian ikan kakap merah, cumi bakar, dan kepiting bakau yang dimasak langsung sesuai pesanan. Lokasi ini menjadi titik singgah favorit wisatawan sebelum atau sesudah menjelajahi Pulau Camba-Cambang.",
        opening_hours: "10.00 – 21.00 WITA",
        hours_verified: 0,
        ticket_info: null,
        ticket_verified: 0,
        price_range: "Rp40.000 – Rp90.000 / porsi (Estimasi)",
        estimated_cost_idr: 65000,
        visit_duration_min: 75,
        facilities_json: JSON.stringify(["Teras Menghadap Laut", "Area Parkir Dermaga", "Mushola"]),
        accessibility: "Dekat dengan titik keberangkatan perahu wisata bahari.",
        tips: "Nikmati makan sore sambil melihat perahu nelayan kembali bersandar.",
        menu_or_products_json: JSON.stringify(["Ikan Kakap Bakar Parape", "Cumi Tumis Hitam", "Sambal Terasi Limau"]),
        contact_info: "Informasi kontak tersedia di lokasi",
        interests_json: JSON.stringify(["kuliner", "bahari"]),
        is_popular: 0,
        is_local_gem: 1,
        view_count: 240
      },
      {
        slug: "sentra-oleh-oleh-mandalle",
        kind: "umkm",
        category_slug: "oleh-oleh",
        category_label: "Oleh-Oleh",
        name: "Sentra Oleh-Oleh Bandeng & Dange Mandalle",
        region: "Mandalle",
        address: "Jl. Poros Makassar–Parepare, Kecamatan Mandalle, Pangkep",
        lat: -4.6995,
        lng: 119.583,
        image_url: IMG_UMKM,
        gallery_json: JSON.stringify([IMG_UMKM]),
        summary: "UMKM pengolah bandeng presto duri lunak, abon ikan, dan kue dange kemasan tahan perjalanan.",
        description: "Dikembangkan oleh kelompok UMKM keluarga di Mandalle, sentra ini membantu wisatawan membawa pulang cita rasa pesisir Pangkep dalam kemasan higienis dan praktis.",
        opening_hours: "08.00 – 20.00 WITA",
        hours_verified: 0,
        ticket_info: null,
        ticket_verified: 0,
        price_range: "Rp20.000 – Rp85.000 (Estimasi)",
        estimated_cost_idr: 50000,
        visit_duration_min: 45,
        facilities_json: JSON.stringify(["Etalase Produk UMKM", "Kemasan Kardus Oleh-Oleh", "Parkir Tepian Jalan"]),
        accessibility: "Mudah diakses di jalur lintas kabupaten.",
        tips: "Tanyakan ketahanan suhu ruang untuk produk bandeng presto sebelum perjalanan jauh.",
        menu_or_products_json: JSON.stringify(["Bandeng Presto Vakum", "Abon Ikan Bandeng", "Dange Kering Kemasan", "Kerupuk Rumput Laut"]),
        contact_info: "UMKM Binaan Lokal",
        interests_json: JSON.stringify(["kuliner", "umkm"]),
        is_popular: 1,
        is_local_gem: 1,
        view_count: 305
      },
      {
        slug: "galeri-anyaman-bambu-balocci",
        kind: "umkm",
        category_slug: "kerajinan-lokal",
        category_label: "Kerajinan Lokal",
        name: "Sanggar Anyaman Bambu Karst Balocci",
        region: "Balocci",
        address: "Kelurahan Balleangin, Kecamatan Balocci, Pangkep",
        lat: -4.8965,
        lng: 119.654,
        image_url: IMG_UMKM,
        gallery_json: JSON.stringify([IMG_UMKM]),
        summary: "Kerajinan tangan anyaman bambu, bakul tradisional, dan dekorasi rumah karya perajin perempuan Balocci.",
        description: "Sanggar ini melestarikan teknik menganyam bambu pegunungan karst menjadi produk fungsional bernilai estetika modern seperti kotak hantaran, tudung saji etnik, dan keranjang piknik.",
        opening_hours: "09.00 – 17.00 WITA",
        hours_verified: 0,
        ticket_info: null,
        ticket_verified: 0,
        price_range: "Rp25.000 – Rp180.000 (Estimasi)",
        estimated_cost_idr: 75000,
        visit_duration_min: 60,
        facilities_json: JSON.stringify(["Galeri Display", "Demo Menganyam", "Pesanan Custom"]),
        accessibility: "Terhubung dengan rute kunjungan ke Taman Purbakala Sumpang Bita.",
        tips: "Pengunjung dapat melihat proses perautan dan penganyaman bambu secara langsung bersama perajin.",
        menu_or_products_json: JSON.stringify(["Bakul Anyaman Halus", "Keranjang Piknik Bambu", "Kap Lampu Etnik", "Topi Anyam"]),
        contact_info: "Kelompok Perajin Balocci",
        interests_json: JSON.stringify(["budaya", "umkm"]),
        is_popular: 0,
        is_local_gem: 1,
        view_count: 198
      },
      {
        slug: "kopi-gula-aren-tondong-tallasa",
        kind: "umkm",
        category_slug: "produk-umkm",
        category_label: "Produk UMKM",
        name: "Roastery Kopi & Gula Aren Tondong Tallasa",
        region: "Tondong Tallasa",
        address: "Desa Bantimurung, Kecamatan Tondong Tallasa, Pangkep",
        lat: -4.8725,
        lng: 119.714,
        image_url: IMG_UMKM,
        gallery_json: JSON.stringify([IMG_UMKM]),
        summary: "Kopi robusta pegunungan karst dan gula aren murni olahan petani lokal Tondong Tallasa.",
        description: "Petani di lereng dataran tinggi Tondong Tallasa mengolah biji kopi petik merah dan nira aren menjadi produk unggulan daerah yang harum dan ramah lingkungan.",
        opening_hours: "08.30 – 17.00 WITA",
        hours_verified: 0,
        ticket_info: null,
        ticket_verified: 0,
        price_range: "Rp25.000 – Rp65.000 (Estimasi)",
        estimated_cost_idr: 45000,
        visit_duration_min: 50,
        facilities_json: JSON.stringify(["Ruang Seduh Sederhana", "Penjualan Biji & Bubuk Kopi"]),
        accessibility: "Berada di rute wisata perbukitan Tondong Tallasa.",
        tips: "Cicipi seduhan kopi hitam dengan pemanis gula aren semut khas Tondong Tallasa.",
        menu_or_products_json: JSON.stringify(["Kopi Robusta Karst 250g", "Gula Aren Semut", "Madu Hutan Lokal"]),
        contact_info: "Koperasi Tani Tondong Tallasa",
        interests_json: JSON.stringify(["alam", "kuliner", "umkm"]),
        is_popular: 0,
        is_local_gem: 1,
        view_count: 230
      },
      {
        slug: "tenun-pesisir-liukang",
        kind: "umkm",
        category_slug: "kerajinan-lokal",
        category_label: "Kerajinan Lokal",
        name: "Galeri Kain & Kriya Pesisir Pangkajene",
        region: "Pangkajene",
        address: "Kawasan Pusat Kota Pangkajene, Kabupaten Pangkep",
        lat: -4.833,
        lng: 119.5465,
        image_url: IMG_UMKM,
        gallery_json: JSON.stringify([IMG_UMKM]),
        summary: "Koleksi kain tenun sarung Bugis-Makassar, syal motif pesisir, dan kerajinan kerang ramah lingkungan.",
        description: "Menghadirkan karya penenun dan perajin pesisir Pangkep dengan motif yang terinspirasi dari riak gelombang Spermonde serta siluet menara karst.",
        opening_hours: "09.00 – 18.00 WITA",
        hours_verified: 0,
        ticket_info: null,
        ticket_verified: 0,
        price_range: "Rp50.000 – Rp350.000 (Estimasi)",
        estimated_cost_idr: 100000,
        visit_duration_min: 45,
        facilities_json: JSON.stringify(["Galeri Ber-AC", "Kemasan Hadiah", "Parkir Kota"]),
        accessibility: "Mudah dijangkau di pusat kota Pangkajene.",
        tips: "Pilihan tepat untuk mencari cenderamata kain khas Sulawesi Selatan sebelum kembali ke Makassar.",
        menu_or_products_json: JSON.stringify(["Syal Motif Karst", "Sarung Tenun Lokal", "Tas Anyaman Lontar"]),
        contact_info: "Asosiasi UMKM Pangkajene",
        interests_json: JSON.stringify(["budaya", "umkm"]),
        is_popular: 1,
        is_local_gem: 1,
        view_count: 274
      }
    ];

    for (const p of places) {
      await db.execute({
        sql: `INSERT INTO places (
          slug, kind, category_slug, category_label, name, region, address,
          lat, lng, image_url, gallery_json, summary, description,
          opening_hours, hours_verified, ticket_info, ticket_verified,
          price_range, estimated_cost_idr, visit_duration_min,
          facilities_json, accessibility, tips, menu_or_products_json,
          contact_info, interests_json, is_popular, is_local_gem, is_demo, status, view_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'approved', ?)`,
        args: [
          p.slug, p.kind, p.category_slug, p.category_label, p.name, p.region, p.address,
          p.lat, p.lng, p.image_url, p.gallery_json, p.summary, p.description,
          p.opening_hours, p.hours_verified, p.ticket_info, p.ticket_verified,
          p.price_range, p.estimated_cost_idr, p.visit_duration_min,
          p.facilities_json, p.accessibility, p.tips, p.menu_or_products_json,
          p.contact_info, p.interests_json, p.is_popular, p.is_local_gem, p.view_count
        ]
      });
    }
  }

  const reviewCount = await db.execute("SELECT COUNT(*) as cnt FROM reviews");
  if (Number(reviewCount.rows[0]?.cnt ?? 0) === 0) {
    const samplePlaces = await db.execute("SELECT id, slug FROM places");
    const slugMap = new Map<string, number>();
    for (const r of samplePlaces.rows) {
      slugMap.set(String(r.slug), Number(r.id));
    }

    const reviews = [
      {
        slug: "taman-prasejarah-sumpang-bita",
        author_name: "Rahmawati S. (Contoh Ulasan)",
        rating: 5,
        comment: "Pemandangan dari atas tangga batu karst sangat memukau, terutama saat kabut pagi belum sepenuhnya turun.",
        created_at: "2026-11-18"
      },
      {
        slug: "pulau-camba-cambang",
        author_name: "Fajar Pratama (Contoh Ulasan)",
        rating: 5,
        comment: "Airnya jernih sekali dan jaraknya dekat dari daratan Pangkep. Sangat cocok untuk liburan keluarga akhir pekan.",
        created_at: "2026-11-24"
      },
      {
        slug: "warung-sop-saudara-pangkajene",
        author_name: "Andi Mappiare (Contoh Ulasan)",
        rating: 5,
        comment: "Kuah rempah Sop Saudara di sini hangat dan pas dipadukan dengan ikan bandeng bakar serta perkedel.",
        created_at: "2026-12-01"
      },
      {
        slug: "kedai-dange-minasatene",
        author_name: "Nurul Hidayah (Contoh Ulasan)",
        rating: 4,
        comment: "Dange panggang hangat dengan gula aren asli Pangkep, aroma bakaran tembikarnya bikin nagih.",
        created_at: "2026-12-03"
      },
      {
        slug: "galeri-anyaman-bambu-balocci",
        author_name: "Siti Aminah (Contoh Ulasan)",
        rating: 5,
        comment: "Anyamannya rapi dan kuat. Senang bisa mendukung langsung ibu-ibu perajin di Balocci.",
        created_at: "2026-12-06"
      }
    ];

    for (const rev of reviews) {
      const pid = slugMap.get(rev.slug);
      if (pid) {
        await db.execute({
          sql: "INSERT INTO reviews (place_id, author_name, rating, comment, rating_source, status, created_at) VALUES (?, ?, ?, ?, 'Pengguna Aplikasi (Demo)', 'approved', ?)",
          args: [pid, rev.author_name, rev.rating, rev.comment, rev.created_at]
        });
      }
    }
  }

  const storyCount = await db.execute("SELECT COUNT(*) as cnt FROM stories");
  if (Number(storyCount.rows[0]?.cnt ?? 0) === 0) {
    const stories = [
      {
        slug: "menelusuri-karst-dan-jejak-prasejarah-balocci",
        title: "Menelusuri Menara Karst & Jejak Prasejarah di Balocci",
        category: "Geopark & Sejarah",
        read_time: "4 menit baca",
        image_url: IMG_GEOPARK,
        excerpt: "Bagaimana gugusan batu gamping Pangkep menyimpan warisan peradaban purba sekaligus menjadi rumah bagi ekowisata warga.",
        content: "Kawasan karst Maros-Pangkep merupakan salah satu bentang alam menara kapur terbesar dan terindah di dunia. Di wilayah Balocci dan Minasatene, tebing-tebing batu menjulang menjaga mata air jernih dan gua prasejarah seperti Sumpang Bita. Kini, masyarakat lokal turut berperan aktif sebagai pemandu geopark dan pengrajin anyaman bambu untuk menghadirkan pengalaman wisata yang berkelanjutan.",
        author: "Tim Editorial ExplorePangkep",
        published_at: "2026-12-05"
      },
      {
        slug: "harmoni-rasa-pesisir-sop-saudara-dan-bandeng-pangkep",
        title: "Harmoni Rasa Pesisir: Dari Sop Saudara hingga Bandeng Tambak",
        category: "Cerita Kuliner",
        read_time: "3 menit baca",
        image_url: IMG_CULINARY,
        excerpt: "Mengenal sejarah singkat Sop Saudara yang lahir dari warga Pangkep dan tradisi olahan ikan bandeng pesisir.",
        content: "Kuliner Pangkep memadukan kekayaan rempah daratan dengan kesegaran hasil laut serta tambak pesisir. Sepiring nasi hangat bersama semangkuk Sop Saudara dan ikan bandeng bakar tanpa duri adalah ritual wajib bagi pelancong yang melintasi jalur Trans-Sulawesi di Pangkajene dan Labakkang.",
        author: "Tim Editorial ExplorePangkep",
        published_at: "2026-12-08"
      },
      {
        slug: "geliat-umkm-kepulauan-dan-desa-wisata-pangkep",
        title: "Mengenal Local Gems: Dange, Kopi Karst, dan Anyaman Bambu",
        category: "Ekonomi Lokal",
        read_time: "5 menit baca",
        image_url: IMG_UMKM,
        excerpt: "Di balik destinasi populernya, pelaku UMKM Pangkep menjaga cita rasa dange tradisional dan kriya ramah lingkungan.",
        content: "Setiap perjalanan ke Pangkep akan terasa lebih bermakna saat wisatawan mampir ke dapur kue dange tradisional di Minasatene, menyeduh kopi pegunungan Tondong Tallasa, atau membeli keranjang anyaman tangan di Balocci. Belanja langsung dari pelaku UMKM membantu menggerakkan ekonomi desa secara nyata.",
        author: "Tim Editorial ExplorePangkep",
        published_at: "2026-12-10"
      }
    ];

    for (const s of stories) {
      await db.execute({
        sql: "INSERT INTO stories (slug, title, category, read_time, image_url, excerpt, content, author, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        args: [s.slug, s.title, s.category, s.read_time, s.image_url, s.excerpt, s.content, s.author, s.published_at]
      });
    }
  }

  const eventCount = await db.execute("SELECT COUNT(*) as cnt FROM events");
  if (Number(eventCount.rows[0]?.cnt ?? 0) === 0) {
    const events = [
      {
        slug: "festival-geopark-karst-pangkep",
        title: "Festival Karst & Geopark Maros-Pangkep",
        category: "Festival Budaya & Alam",
        event_date: "18–20 Desember 2026",
        location: "Kawasan Taman Purbakala Sumpang Bita",
        region: "Balocci",
        image_url: IMG_GEOPARK,
        description:
          "Agenda contoh perayaan warisan geopark karst yang menampilkan jelajah situs purbakala, pameran kriya anyaman bambu Balocci, serta bincang konservasi alam bersama komunitas lokal.",
      },
      {
        slug: "pesta-laut-mappanretasi-spermonde",
        title: "Tradisi Mappanretasi & Jelajah Bahari Pangkep",
        category: "Tradisi & Bahari",
        event_date: "10–12 Januari 2027",
        location: "Dermaga Maccini Baji & Pulau Camba-Cambang",
        region: "Liukang Tupabbiring",
        image_url: IMG_MARINE,
        description:
          "Acara budaya bahari masyarakat pesisir Pangkep yang memadukan doa syukur nelayan, parade perahu hias, dan bazar hasil tangkapan laut segar.",
      },
      {
        slug: "pekan-kuliner-sop-saudara-umkm",
        title: "Pekan Kuliner Sop Saudara & UMKM Pangkep",
        category: "Kuliner & UMKM",
        event_date: "24–26 Januari 2027",
        location: "Alun-Alun Taman Musafir Pangkajene",
        region: "Pangkajene",
        image_url: IMG_CULINARY,
        description:
          "Festival kuliner dan ekonomi kreatif daerah yang mempertemukan peracik Sop Saudara, pembuat kue Dange, serta perajin tenun dan olahan bandeng Pangkep.",
      },
      {
        slug: "pendakian-bersama-sunrise-bulusaraung",
        title: "Jelajah Alam & Kopi Karst Tondong Tallasa",
        category: "Ekowisata",
        event_date: "7–8 Februari 2027",
        location: "Basecamp Tompo Bulu & Tondong Tallasa",
        region: "Balocci",
        image_url: IMG_KARST,
        description:
          "Kegiatan wisata minat khusus menyusuri jalur taman nasional, edukasi lingkungan bebas sampah, dan sesi seduh kopi robusta pegunungan bersama petani lokal.",
      },
    ];

    for (const ev of events) {
      await db.execute({
        sql: "INSERT INTO events (slug, title, category, event_date, location, region, image_url, description, is_demo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)",
        args: [ev.slug, ev.title, ev.category, ev.event_date, ev.location, ev.region, ev.image_url, ev.description],
      });
    }
  }

  // Ensure family-friendly destinations include 'keluarga' interest tag
  const familySlugs = [
    "pulau-camba-cambang",
    "kawasan-karst-leang-lonrong",
    "mangrove-dewi-biringkassi",
    "warung-sop-saudara-pangkajene",
    "pondok-bandeng-bakar-labakkang",
    "sentra-oleh-oleh-mandalle",
  ];
  for (const slug of familySlugs) {
    const rowRes = await db.execute({
      sql: "SELECT id, interests_json FROM places WHERE slug = ?",
      args: [slug],
    });
    const row = rowRes.rows[0];
    if (row) {
      try {
        const arr = JSON.parse(String(row.interests_json || "[]"));
        if (Array.isArray(arr) && !arr.includes("keluarga")) {
          arr.push("keluarga");
          await db.execute({
            sql: "UPDATE places SET interests_json = ? WHERE id = ?",
            args: [JSON.stringify(arr), Number(row.id)],
          });
        }
      } catch {
        // ignore
      }
    }
  }

  // Demo gallery photos so the gallery is not empty on first run
  const galleryCount = await db.execute("SELECT COUNT(*) as cnt FROM gallery_photos");
  if (Number(galleryCount.rows[0]?.cnt ?? 0) === 0) {
    const demoPhotos = [
      {
        title: "Kabut Pagi di Rammang-Rammang",
        caption: "Menara karst Rammang-Rammang saat pagi hari, salah satu lanskap ikonik Kabupaten Pangkep.",
        region: "Balocci",
        image_url: IMG_KARST,
      },
      {
        title: "Pulau Camba-Cambang dari Dekat",
        caption: "Air laut jernih dan pasir putih gugusan Kepulauan Spermonde yang bisa dicapai dari Dermaga Maccini Baji.",
        region: "Liukang Tupabbiring",
        image_url: IMG_MARINE,
      },
      {
        title: "Warisan Karst Geopark Maros-Pangkep",
        caption: "Dinding karst prasejarah dan gua yang menjadi bagian Geopark Maros-Pangkep.",
        region: "Balocci",
        image_url: IMG_GEOPARK,
      },
      {
        title: "Sop Saudara Khas Pangkep",
        caption: "Semangkuk Sop Saudara hangat yang menjadi kuliner legendaris di Pangkajene.",
        region: "Pangkajene",
        image_url: IMG_CULINARY,
      },
      {
        title: "Kriya Dange UMKM Mandalle",
        caption: "Proses pembuatan kue dange, camilan khas Pangkep dari tepung sagu.",
        region: "Mandalle",
        image_url: IMG_UMKM,
      },
    ];
    for (const photo of demoPhotos) {
      await db.execute({
        sql: "INSERT INTO gallery_photos (user_id, uploader_name, title, caption, region, place_id, image_url, status) VALUES (NULL, ?, ?, ?, ?, NULL, ?, 'approved')",
        args: [
          "Tim ExplorePangkep",
          photo.title,
          photo.caption,
          photo.region,
          photo.image_url,
        ],
      });
    }
  }

  // Demo role-based accounts (ready to test)
  const demoAccounts = [
    { name: "Admin ExplorePangkep", email: "admin@explorepangkep.id", password: "admin123", role: "admin", phone: "6281100000001" },
    { name: "Mitra UMKM Demo", email: "umkm@explorepangkep.id", password: "umkm123", role: "umkm", phone: "6281100000002" },
    { name: "Pembeli Demo", email: "pembeli@explorepangkep.id", password: "pembeli123", role: "pembeli", phone: "6281100000003" },
  ];
  for (const acc of demoAccounts) {
    const found = await db.execute({
      sql: "SELECT id FROM users WHERE email = ?",
      args: [acc.email],
    });
    if (found.rows.length === 0) {
      await db.execute({
        sql: "INSERT INTO users (name, email, password_hash, role, phone, preferences_json) VALUES (?, ?, ?, ?, ?, ?)",
        args: [
          acc.name,
          acc.email,
          hashPassword(acc.password),
          acc.role,
          acc.phone,
          JSON.stringify(["alam", "kuliner"]),
        ],
      });
    }
  }

  // Demo UMKM store (approved) linked to a Pangkep UMKM place
  const umkmUserRes = await db.execute({
    sql: "SELECT id FROM users WHERE email = 'umkm@explorepangkep.id'",
    args: [],
  });
  const umkmUserId = Number(umkmUserRes.rows[0]?.id ?? 0);
  if (umkmUserId > 0) {
    const profileRes = await db.execute({
      sql: "SELECT id FROM umkm_profiles WHERE user_id = ?",
      args: [umkmUserId],
    });

    let umkmId = Number(profileRes.rows[0]?.id ?? 0);
    if (umkmId === 0) {
      const placeRes = await db.execute({
        sql: "SELECT id FROM places WHERE slug = 'sentra-oleh-oleh-mandalle'",
        args: [],
      });
      let placeId = Number(placeRes.rows[0]?.id ?? 0);
      if (!placeId) {
        const fallback = await db.execute({
          sql: "SELECT id FROM places WHERE kind = 'umkm' ORDER BY id ASC LIMIT 1",
          args: [],
        });
        placeId = Number(fallback.rows[0]?.id ?? 0);
      }

      const inserted = await db.execute({
        sql: "INSERT INTO umkm_profiles (user_id, owner_name, business_name, category, region, whatsapp, place_id, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'approved')",
        args: [
          umkmUserId,
          "Hj. Nurhayati",
          "Sentra Oleh-Oleh Bandeng & Dange Mandalle",
          "Oleh-oleh",
          "Mandalle",
          "6281198765432",
          placeId || null,
        ],
      });
      umkmId = Number(inserted.lastInsertRowid);
    }

    const productCount = await db.execute({
      sql: "SELECT COUNT(*) as cnt FROM products WHERE umkm_id = ?",
      args: [umkmId],
    });
    if (Number(productCount.rows[0]?.cnt ?? 0) === 0) {
      const demoProducts = [
        { name: "Bandeng Presto Vakum", price: 45000, unit: "bungkus", description: "Bandeng presto tanpa duri, dikemas vakum siap bawa pulang." },
        { name: "Dange Kering Kemasan", price: 25000, unit: "kotak", description: "Kue dange khas Pangkep dari tepung sagu, renyah dan tahan lama." },
        { name: "Abon Ikan Bandeng", price: 35000, unit: "bungkus", description: "Abon bandeng berbumbu, cocok untuk lauk praktis keluarga." },
      ];
      for (const p of demoProducts) {
        await db.execute({
          sql: "INSERT INTO products (umkm_id, name, price, unit, description, image_url, is_available) VALUES (?, ?, ?, ?, ?, ?, 1)",
          args: [umkmId, p.name, p.price, p.unit, p.description, IMG_UMKM],
        });
      }
    }
  }

  // Clean up legacy DEMO / Data Contoh labels on existing rows
  await db.execute("UPDATE events SET title = REPLACE(title, ' (DEMO)', '') WHERE title LIKE '%(DEMO)%'");
  await db.execute("UPDATE places SET address = REPLACE(address, ' (Data Contoh)', '') WHERE address LIKE '%(Data Contoh)%'");
  await db.execute("UPDATE places SET opening_hours = REPLACE(REPLACE(REPLACE(opening_hours, ' (Estimasi demonstrasi, belum terverifikasi pengelola)', ' (Perkiraan jam buka)'), ' (Estimasi demonstrasi, belum terverifikasi)', ' (Perkiraan jam buka)'), ' (Estimasi demonstrasi)', '') WHERE opening_hours LIKE '%Estimasi demonstrasi%'");
  await db.execute("UPDATE places SET contact_info = REPLACE(REPLACE(contact_info, ' (Data Demonstrasi)', ''), 'Data kontak demonstrasi', 'Informasi kontak tersedia di lokasi') WHERE contact_info LIKE '%demonstrasi%' OR contact_info LIKE '%Demonstrasi%'");

  await refreshDestinationData(db);

  // Seed jadwal resmi pelabuhan & penyeberangan Kepulauan Pangkep (sekali saja).
  const shipSeeded = await db.execute({
    sql: "SELECT value FROM app_settings WHERE key = 'ship_schedules_seeded'",
    args: [],
  });
  if (shipSeeded.rows.length === 0) {
    const schedules = [
      {
        slug: "kapal-pemkab-rute-a",
        category: "pemkab",
        route_name: "Rute A: Pelabuhan Maccini Baji – Balang Lompo – Sanane – Bonto Sua – Sarappo Lompo – Maccini Baji",
        vessel: "Kapal Transportasi Antar Pulau Pemkab Pangkep",
        origin: "Pelabuhan Maccini Baji, Labakkang",
        destination: "Balang Lompo, Sanane, Bonto Sua, Sarappo Lompo",
        departure_time: "08.00 WITA",
        return_time: "Siang/sore",
        duration: "",
        operating_days: "Sesuai jadwal operasional",
        status: "operasional",
        status_note: "Berangkat pagi pukul 08.00 WITA, kembali siang/sore.",
        sort_order: 1,
      },
      {
        slug: "kapal-pemkab-rute-b",
        category: "pemkab",
        route_name: "Rute B: Pelabuhan Maccini Baji – Kulambing – Samatellu Lompo – Maccini Baji",
        vessel: "Kapal Transportasi Antar Pulau Pemkab Pangkep",
        origin: "Pelabuhan Maccini Baji, Labakkang",
        destination: "Kulambing, Samatellu Lompo",
        departure_time: "08.00 WITA",
        return_time: "",
        duration: "",
        operating_days: "Sesuai jadwal operasional",
        status: "operasional",
        status_note: "Berangkat pagi pukul 08.00 WITA.",
        sort_order: 2,
      },
      {
        slug: "perahu-wisata-cambang-saugi-salemo",
        category: "wisata",
        route_name: "Pulau Cambang-Cambang, Saugi & Salemo",
        vessel: "Perahu Motor Wisata & Warga",
        origin: "Dermaga Sungai Pangkajene & Maccini Baji",
        destination: "Pulau Cambang-Cambang, Saugi & Salemo",
        departure_time: "07.00 – 16.00 WITA",
        return_time: "",
        duration: "15–40 menit",
        operating_days: "Harian",
        status: "operasional",
        status_note: "Beroperasi harian pukul 07.00 – 16.00 WITA.",
        sort_order: 1,
      },
      {
        slug: "perahu-wisata-panambungan",
        category: "wisata",
        route_name: "Pulau Panambungan",
        vessel: "Perahu Motor Wisata & Warga",
        origin: "Dermaga Sungai Pangkajene & Maccini Baji",
        destination: "Pulau Panambungan",
        departure_time: "07.00 – 10.00 WITA",
        return_time: "Maksimal 16.00 WITA",
        duration: "",
        operating_days: "Harian",
        status: "operasional",
        status_note: "Keberangkatan pagi pukul 07.00 – 10.00 WITA, kepulangan maksimal pukul 16.00 WITA.",
        sort_order: 2,
      },
      {
        slug: "kapal-perintis-km-sabuk-nusantara",
        category: "perintis",
        route_name: "KM Sabuk Nusantara — UPP Maccini Baji → Kec. Liukang Tangaya & Kalmas",
        vessel: "KM Sabuk Nusantara",
        origin: "Pelabuhan UPP Maccini Baji",
        destination: "Pulau Sabalana, Sapuka, Doang-Doangang Caddi, Kalukalukuang, Kapoposang Bali",
        departure_time: "Sesuai jadwal voyage resmi",
        return_time: "",
        duration: "",
        operating_days: "Sesuai jadwal voyage",
        status: "sesuai_jadwal",
        status_note: "Melayani Pulau Sabalana, Sapuka, Doang-Doangang Caddi, Kalukalukuang, dan Kapoposang Bali. Jadwal voyage dapat berubah — periksa halaman resmi UPP Maccini Baji.",
        sort_order: 1,
      },
    ];
    for (const s of schedules) {
      await db.execute({
        sql: `INSERT OR IGNORE INTO ship_schedules
          (slug, category, route_name, vessel, origin, destination, departure_time, return_time, duration, operating_days, status, status_note, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          s.slug,
          s.category,
          s.route_name,
          s.vessel,
          s.origin,
          s.destination,
          s.departure_time,
          s.return_time,
          s.duration,
          s.operating_days,
          s.status,
          s.status_note,
          s.sort_order,
        ],
      });
    }
    await db.execute({
      sql: "INSERT OR REPLACE INTO app_settings (key, value) VALUES ('ship_schedules_seeded', '1')",
      args: [],
    });
  }
}
