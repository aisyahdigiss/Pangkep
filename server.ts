import dotenv from "dotenv";
import express, { type NextFunction, type Request, type Response } from "express";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import {
  applyTursoConfig,
  getDb,
  getTursoConfigStatus,
  hashPassword,
  initializeDatabase,
  isUsingRemoteTurso,
  testTursoConnection,
  verifyPassword,
} from "./server/db.ts";
import { buildSmartItinerary, type PlaceRow } from "./server/itinerary.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Muat .env lalu .env.local (kunci dari Secrets proyek). Variabel environment
// yang sudah ada tidak ditimpa.
dotenv.config({ path: path.resolve(__dirname, ".env") });
dotenv.config({ path: path.resolve(__dirname, ".env.local") });

const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString("hex");

type AccountRole = "pembeli" | "umkm" | "admin";

/** Server logging: silent in production so the deployed console stays clean. */
function logServerError(...args: unknown[]): void {
  if (process.env.NODE_ENV !== "production") {
    console.warn(...args);
  }
}

interface TokenPayload {
  userId: number;
  email: string;
  name: string;
  role: AccountRole;
  exp: number;
}

function normalizeRole(value: unknown): AccountRole {
  const v = String(value || "").toLowerCase();
  if (v === "admin" || v === "umkm") return v;
  return "pembeli";
}

interface UmkmProfileRow {
  id: number;
  user_id: number;
  owner_name: string;
  business_name: string;
  category: string;
  region: string;
  village: string | null;
  whatsapp: string;
  payment_method: string;
  qris_image_url: string | null;
  place_id: number | null;
  status: string;
  created_at: string;
}

function mapUmkmProfile(row: Record<string, unknown> | undefined): UmkmProfileRow | null {
  if (!row) return null;
  return {
    id: Number(row.id),
    user_id: Number(row.user_id),
    owner_name: String(row.owner_name ?? ""),
    business_name: String(row.business_name ?? ""),
    category: String(row.category ?? ""),
    region: String(row.region ?? ""),
    village: row.village == null ? null : String(row.village),
    whatsapp: String(row.whatsapp ?? ""),
    payment_method: String(row.payment_method ?? "bayar_nanti"),
    qris_image_url: row.qris_image_url == null ? null : String(row.qris_image_url),
    place_id: row.place_id == null ? null : Number(row.place_id),
    status: String(row.status ?? "pending"),
    created_at: String(row.created_at ?? ""),
  };
}

function mapProduct(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    umkm_id: Number(row.umkm_id),
    name: String(row.name ?? ""),
    price: Number(row.price ?? 0),
    unit: String(row.unit ?? "porsi"),
    description: String(row.description ?? ""),
    image_url: row.image_url == null ? "" : String(row.image_url),
    is_available: Number(row.is_available ?? 1),
    created_at: String(row.created_at ?? ""),
  };
}

async function getUmkmProfileForUser(
  userId: number
): Promise<UmkmProfileRow | null> {
  if (!userId) return null;
  const db = getDb();
  const found = await db.execute({
    sql: "SELECT * FROM umkm_profiles WHERE user_id = ?",
    args: [userId],
  });
  return mapUmkmProfile(found.rows[0] as Record<string, unknown> | undefined);
}

async function getProductsForStore(umkmId: number) {
  const db = getDb();
  const res = await db.execute({
    sql: "SELECT * FROM products WHERE umkm_id = ? ORDER BY id ASC",
    args: [umkmId],
  });
  return res.rows.map((r) => mapProduct(r as Record<string, unknown>));
}

function normalizeWhatsapp(input: unknown): string {
  const digits = String(input ?? "").replace(/[^\d]/g, "");
  if (!digits) return "";
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

/** Server-side length check: normalized 62 + 8-13 subscriber digits (10-15 total). */
function isValidWhatsapp(input: unknown): boolean {
  return /^62\d{8,13}$/.test(normalizeWhatsapp(input));
}

interface AuthedRequest extends Request {
  auth?: TokenPayload;
}

function signToken(payload: Omit<TokenPayload, "exp">): string {
  const full: TokenPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(full), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expected = crypto
      .createHmac("sha256", SESSION_SECRET)
      .update(encoded)
      .digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as TokenPayload;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractBearer(req: Request): TokenPayload | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  return verifyToken(authHeader.slice(7).trim());
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  req.auth = extractBearer(req) ?? undefined;
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const payload = extractBearer(req);
  if (!payload) {
    res.status(401).json({ error: "Silakan masuk terlebih dahulu." });
    return;
  }
  req.auth = payload;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const payload = extractBearer(req);
  if (!payload || payload.role !== "admin") {
    res.status(403).json({ error: "Akses khusus admin diperlukan." });
    return;
  }
  req.auth = payload;
  next();
}

function isLocalRequest(req: Request): boolean {
  const host = String(req.headers.host || "").toLowerCase();
  const remote = String(req.socket.remoteAddress || "").toLowerCase();
  const localHosts = ["127.0.0.1", "localhost", "[::1]", "::1"];
  const hostname = host.startsWith("[")
    ? host.slice(0, host.indexOf("]") + 1)
    : host.split(":")[0];
  return (
    localHosts.includes(hostname) &&
    (localHosts.includes(remote) || remote.startsWith("::ffff:127."))
  );
}

function normalizeTursoUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const url = value.trim();
  if (!url || url.length > 500 || /\s/.test(url)) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "libsql:" || parsed.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function normalizeTursoToken(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const token = value.trim();
  return token && token.length <= 4096 && !/\s/.test(token) ? token : null;
}

function escapeEnvValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r/g, "").replace(/\n/g, "");
}

function upsertEnvFile(updates: Record<string, string>): void {
  const envPath = path.resolve(__dirname, ".env");
  const existing = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
  const lines = existing.split(/\r?\n/);
  const seen = new Set<string>();
  const nextLines = lines.filter((line) => {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    if (!match || !(match[1] in updates)) return true;
    seen.add(match[1]);
    return false;
  });
  for (const [key, value] of Object.entries(updates)) {
    nextLines.push(`${key}="${escapeEnvValue(value)}"`);
    seen.add(key);
  }
  void seen;
  const content = `${nextLines.join("\n").replace(/\n+$/, "")}\n`;
  fs.writeFileSync(envPath, content, { encoding: "utf8", mode: 0o600 });
}

function removeEnvKeys(keys: string[]): void {
  const envPath = path.resolve(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;
  const existing = fs.readFileSync(envPath, "utf8");
  const nextLines = existing.split(/\r?\n/).filter((line) => {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    return !match || !keys.includes(match[1]);
  });
  const content = `${nextLines.join("\n").replace(/\n+$/, "")}\n`;
  fs.writeFileSync(envPath, content, { encoding: "utf8", mode: 0o600 });
}

function sanitizeSlug(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 64) +
    "-" +
    crypto.randomBytes(2).toString("hex")
  );
}

function isSafeImageUrl(url: string | undefined | null): boolean {
  if (!url) return true;
  if (url.startsWith("data:image/")) return url.length <= 1000000;
  if (url.startsWith("/src/assets/") || url.startsWith("/assets/")) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

async function getPlacesWithRatings(filters?: {
  kind?: string;
  category?: string;
  region?: string;
  q?: string;
  minRating?: number;
  sort?: string;
  includePending?: boolean;
}) {
  const db = getDb();
  const whereClauses: string[] = [];
  const args: (string | number)[] = [];

  if (!filters?.includePending) {
    whereClauses.push("p.status = 'approved'");
  }
  if (filters?.kind && filters.kind !== "all") {
    whereClauses.push("p.kind = ?");
    args.push(filters.kind);
  }
  if (filters?.category && filters.category !== "all") {
    whereClauses.push("p.category_slug = ?");
    args.push(filters.category);
  }
  if (filters?.region && filters.region !== "all") {
    whereClauses.push("p.region = ?");
    args.push(filters.region);
  }
  if (filters?.q && filters.q.trim() !== "") {
    const like = `%${filters.q.trim()}%`;
    whereClauses.push(
      "(p.name LIKE ? OR p.summary LIKE ? OR p.region LIKE ? OR p.category_label LIKE ?)"
    );
    args.push(like, like, like, like);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

  const sql = `
    SELECT
      p.*,
      COALESCE(AVG(CASE WHEN r.status = 'approved' THEN r.rating END), 0) AS avg_rating,
      COUNT(CASE WHEN r.status = 'approved' THEN r.id END) AS review_count
    FROM places p
    LEFT JOIN reviews r ON r.place_id = p.id
    ${whereSql}
    GROUP BY p.id
  `;

  const result = await db.execute({ sql, args });
  let rows = result.rows.map((row) => ({
    id: Number(row.id),
    slug: String(row.slug ?? ""),
    kind: String(row.kind ?? "destination") as "destination" | "culinary" | "umkm",
    category_slug: String(row.category_slug ?? ""),
    category_label: String(row.category_label ?? ""),
    name: String(row.name ?? ""),
    region: String(row.region ?? ""),
    address: String(row.address ?? ""),
    lat: Number(row.lat),
    lng: Number(row.lng),
    image_url: String(row.image_url ?? ""),
    gallery_json: String(row.gallery_json ?? "[]"),
    summary: String(row.summary ?? ""),
    description: String(row.description ?? ""),
    opening_hours: row.opening_hours != null ? String(row.opening_hours) : null,
    hours_verified: Number(row.hours_verified),
    ticket_info: row.ticket_info != null ? String(row.ticket_info) : null,
    ticket_verified: Number(row.ticket_verified),
    price_range: row.price_range != null ? String(row.price_range) : null,
    estimated_cost_idr: Number(row.estimated_cost_idr),
    visit_duration_min: Number(row.visit_duration_min),
    facilities_json: String(row.facilities_json ?? "[]"),
    accessibility: row.accessibility != null ? String(row.accessibility) : null,
    tips: row.tips != null ? String(row.tips) : null,
    menu_or_products_json: String(row.menu_or_products_json ?? "[]"),
    contact_info: row.contact_info != null ? String(row.contact_info) : null,
    interests_json: String(row.interests_json ?? "[]"),
    is_popular: Number(row.is_popular),
    is_local_gem: Number(row.is_local_gem),
    is_demo: Number(row.is_demo),
    status: String(row.status ?? "approved"),
    view_count: Number(row.view_count),
    like_count: Number(row.like_count || 0),
    created_at: String(row.created_at ?? ""),
    avg_rating: Math.round(Number(row.avg_rating || 0) * 10) / 10,
    review_count: Number(row.review_count || 0),
  }));

  if (filters?.minRating && filters.minRating > 0) {
    rows = rows.filter((r) => r.avg_rating >= filters.minRating!);
  }

  switch (filters?.sort) {
    case "rating":
      rows.sort((a, b) => b.avg_rating - a.avg_rating || b.review_count - a.review_count);
      break;
    case "newest":
      rows.sort((a, b) => b.id - a.id);
      break;
    case "local_gem":
      rows.sort((a, b) => b.is_local_gem - a.is_local_gem || b.avg_rating - a.avg_rating);
      break;
    case "popular":
    default:
      rows.sort((a, b) => b.is_popular - a.is_popular || b.view_count - a.view_count);
      break;
  }

  return rows;
}

const WILAYAH_API_BASE_URL = "https://wilayah.id/api";
const WILAYAH_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const wilayahProxyCache = new Map<string, { expiresAt: number; payload: unknown }>();

async function fetchWilayahApi(pathname: string): Promise<unknown> {
  const cached = wilayahProxyCache.get(pathname);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const upstream = await fetch(`${WILAYAH_API_BASE_URL}/${pathname}`, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!upstream.ok) {
      throw new Error(`wilayah.id membalas status ${upstream.status}`);
    }
    const payload = (await upstream.json()) as { data?: unknown };
    if (!payload || !Array.isArray(payload.data)) {
      throw new Error("Format respons wilayah.id tidak valid.");
    }
    if (wilayahProxyCache.size > 40) wilayahProxyCache.clear();
    wilayahProxyCache.set(pathname, {
      expiresAt: Date.now() + WILAYAH_CACHE_TTL_MS,
      payload,
    });
    return payload;
  } finally {
    clearTimeout(timeout);
  }
}

const SHIP_SCHEDULE_CATEGORIES = ["pemkab", "wisata", "perintis"] as const;
const SHIP_SCHEDULE_STATUSES = [
  "operasional",
  "sesuai_jadwal",
  "gangguan",
  "tidak_beroperasi",
  "info",
] as const;

function mapShipScheduleRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    slug: String(row.slug ?? ""),
    category: String(row.category ?? "pemkab"),
    route_name: String(row.route_name ?? ""),
    vessel: String(row.vessel ?? ""),
    origin: String(row.origin ?? ""),
    destination: String(row.destination ?? ""),
    departure_time: String(row.departure_time ?? ""),
    return_time: String(row.return_time ?? ""),
    duration: String(row.duration ?? ""),
    operating_days: String(row.operating_days ?? ""),
    status: String(row.status ?? "operasional"),
    status_note: String(row.status_note ?? ""),
    sort_order: Number(row.sort_order ?? 0),
    updated_at: String(row.updated_at ?? ""),
  };
}

function cleanShipText(value: unknown, max: number, fallback = ""): string {
  if (value === undefined || value === null) return fallback;
  return String(value).replace(/\s+/g, " ").trim().slice(0, max);
}

const CHAT_TOPICS = ["Wisata", "Kapal", "UMKM", "Umum"] as const;
type ChatTopicServer = (typeof CHAT_TOPICS)[number];
type ChatRoleServer = "visitor" | "auto" | "admin";
type ChatStatusServer = "pending" | "replied" | "done";

function newChatSessionId(): string {
  return `PKP-CHAT-${Math.floor(1000 + Math.random() * 9000)}`;
}
function newVisitorLabel(): string {
  return `Wisatawan #${Math.floor(1000 + Math.random() * 9000)}`;
}
function msgId(): string {
  return `m-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
}
function cleanChatText(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 2000) : "";
}
function cleanChatTopic(value: unknown): ChatTopicServer {
  const v = String(value ?? "Umum");
  return (CHAT_TOPICS as readonly string[]).includes(v) ? (v as ChatTopicServer) : "Umum";
}
function chatStatusFromDb(v: unknown): ChatStatusServer {
  const s = String(v ?? "pending");
  return s === "replied" || s === "done" ? s : "pending";
}
function chatRoleFromDb(v: unknown): ChatRoleServer {
  const s = String(v ?? "visitor");
  return s === "admin" || s === "auto" ? s : "visitor";
}

interface ChatSessionRow {
  id: string;
  visitor_name: string;
  visitor_token: string;
  topic: ChatTopicServer;
  status: ChatStatusServer;
  visitor_seen_at: string;
  created_at: string;
  updated_at: string;
}

async function getChatSessionRow(sessionId: string): Promise<ChatSessionRow | null> {
  const db = getDb();
  const res = await db.execute({ sql: "SELECT * FROM chat_sessions WHERE id = ?", args: [sessionId] });
  const r = res.rows[0] as Record<string, unknown> | undefined;
  if (!r) return null;
  return {
    id: String(r.id),
    visitor_name: String(r.visitor_name ?? ""),
    visitor_token: String(r.visitor_token ?? ""),
    topic: cleanChatTopic(r.topic),
    status: chatStatusFromDb(r.status),
    visitor_seen_at: String(r.visitor_seen_at ?? ""),
    created_at: String(r.created_at ?? ""),
    updated_at: String(r.updated_at ?? ""),
  };
}

async function getChatSessionPayload(sessionId: string) {
  const db = getDb();
  const sres = await db.execute({ sql: "SELECT * FROM chat_sessions WHERE id = ?", args: [sessionId] });
  const sr = sres.rows[0] as Record<string, unknown> | undefined;
  if (!sr) return null;
  const mres = await db.execute({
    sql: "SELECT * FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC, id ASC",
    args: [sessionId],
  });
  return {
    id: String(sr.id),
    visitorName: String(sr.visitor_name ?? ""),
    topic: cleanChatTopic(sr.topic),
    status: chatStatusFromDb(sr.status),
    createdAt: String(sr.created_at ?? ""),
    updatedAt: String(sr.updated_at ?? ""),
    visitorSeenAt: String(sr.visitor_seen_at ?? ""),
    visitorToken: String(sr.visitor_token ?? ""),
    messages: mres.rows.map((r) => {
      const mr = r as Record<string, unknown>;
      return { id: String(mr.id), role: chatRoleFromDb(mr.role), text: String(mr.text ?? ""), at: String(mr.created_at ?? "") };
    }),
  };
}

async function getAllChatSessionsPayload() {
  const db = getDb();
  const sres = await db.execute("SELECT * FROM chat_sessions ORDER BY updated_at DESC");
  const mres = await db.execute("SELECT * FROM chat_messages ORDER BY created_at ASC, id ASC");
  const byId = new Map<string, { id: string; role: ChatRoleServer; text: string; at: string }[]>();
  for (const r of mres.rows) {
    const mr = r as Record<string, unknown>;
    const sid = String(mr.session_id);
    const arr = byId.get(sid) ?? [];
    arr.push({ id: String(mr.id), role: chatRoleFromDb(mr.role), text: String(mr.text ?? ""), at: String(mr.created_at ?? "") });
    byId.set(sid, arr);
  }
  return sres.rows.map((r) => {
    const sr = r as Record<string, unknown>;
    const id = String(sr.id);
    return {
      id,
      visitorName: String(sr.visitor_name ?? ""),
      topic: cleanChatTopic(sr.topic),
      status: chatStatusFromDb(sr.status),
      createdAt: String(sr.created_at ?? ""),
      updatedAt: String(sr.updated_at ?? ""),
      visitorSeenAt: String(sr.visitor_seen_at ?? ""),
      visitorToken: String(sr.visitor_token ?? ""),
      messages: byId.get(id) ?? [],
    };
  });
}

function isAdminRequest(req: AuthedRequest): boolean {
  const payload = extractBearer(req);
  return !!payload && payload.role === "admin";
}

async function insertChatMessage(sessionId: string, role: ChatRoleServer, text: string): Promise<string> {
  const db = getDb();
  const at = new Date().toISOString();
  const id = msgId();
  await db.execute({
    sql: "INSERT INTO chat_messages (id, session_id, role, text, created_at) VALUES (?, ?, ?, ?, ?)",
    args: [id, sessionId, role, text, at],
  });
  await db.execute({
    sql: `UPDATE chat_sessions SET updated_at = ?,
      status = CASE
        WHEN ? = 'visitor' AND status = 'done' THEN 'pending'
        WHEN ? = 'admin' AND status = 'pending' THEN 'replied'
        ELSE status END,
      visitor_seen_at = CASE WHEN ? = 'visitor' THEN ? ELSE visitor_seen_at END
      WHERE id = ?`,
    args: [at, role, role, role, at, sessionId],
  });
  return at;
}

function mapEventRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    slug: String(row.slug ?? ""),
    title: String(row.title ?? ""),
    category: String(row.category ?? "Festival & Budaya"),
    event_date: String(row.event_date ?? ""),
    start_date: String(row.start_date ?? ""),
    end_date: String(row.end_date ?? ""),
    event_time: String(row.event_time ?? ""),
    location: String(row.location ?? ""),
    region: String(row.region ?? ""),
    image_url: String(row.image_url ?? ""),
    description: String(row.description ?? ""),
    is_demo: Number(row.is_demo ?? 1),
    created_at: String(row.created_at ?? ""),
  };
}

export async function createApp() {
  await initializeDatabase();

  const app = express();
  app.use(express.json({ limit: "8mb" }));

  // Local-only Turso setup form (never enabled on Vercel/production hosts)
  const localTursoSetupEnabled = !process.env.VERCEL && process.env.NODE_ENV !== "production";
  if (localTursoSetupEnabled) {
    app.get("/setup-turso", (req, res) => {
      if (!isLocalRequest(req)) {
        res.status(403).send("Halaman setup ini hanya dapat dibuka dari localhost.");
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
      res.sendFile(path.resolve(__dirname, "server", "turso-setup.html"));
    });

    app.get("/api/local/turso-config", (req, res) => {
      if (!isLocalRequest(req)) {
        res.status(403).json({ error: "Endpoint ini hanya dapat diakses dari localhost." });
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      res.json(getTursoConfigStatus());
    });

    app.post("/api/local/turso-config", async (req, res) => {
      if (!isLocalRequest(req)) {
        res.status(403).json({ error: "Endpoint ini hanya dapat diakses dari localhost." });
        return;
      }
      const databaseUrl = normalizeTursoUrl(req.body?.databaseUrl);
      const authToken = normalizeTursoToken(req.body?.authToken);
      if (!databaseUrl) {
        res.status(400).json({
          error: "URL Turso tidak valid. Gunakan URL libsql://... atau https://... dari Turso.",
        });
        return;
      }
      if (!authToken) {
        res.status(400).json({ error: "Token Turso wajib diisi dan tidak boleh berisi spasi." });
        return;
      }
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(databaseUrl);
      } catch {
        res.status(400).json({ error: "URL Turso tidak valid." });
        return;
      }
      if (!parsedUrl.hostname) {
        res.status(400).json({ error: "URL Turso harus memiliki hostname." });
        return;
      }
      try {
        await testTursoConnection(databaseUrl, authToken);
      } catch {
        res.status(400).json({
          error: "Koneksi Turso gagal. Periksa kembali URL dan token Anda, lalu coba lagi.",
        });
        return;
      }
      try {
        upsertEnvFile({
          TURSO_DATABASE_URL: databaseUrl,
          TURSO_AUTH_TOKEN: authToken,
        });
      } catch {
        res.status(500).json({ error: "Gagal menyimpan konfigurasi ke file .env lokal." });
        return;
      }
      applyTursoConfig(databaseUrl, authToken);
      try {
        await initializeDatabase();
      } catch {
        // The connection test already passed; keep the saved config for retry on next start.
      }
      res.setHeader("Cache-Control", "no-store");
      res.status(201).json({
        configured: true,
        hasToken: true,
        message: "Turso berhasil diuji, disimpan ke .env lokal, dan langsung dipakai server.",
      });
    });

    app.delete("/api/local/turso-config", (req, res) => {
      if (!isLocalRequest(req)) {
        res.status(403).json({ error: "Endpoint ini hanya dapat diakses dari localhost." });
        return;
      }
      try {
        removeEnvKeys(["TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN"]);
      } catch {
        res.status(500).json({ error: "Gagal menghapus konfigurasi dari file .env lokal." });
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      res.json({ configured: false, hasToken: false });
    });
  }

  // Health
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      dbMode: isUsingRemoteTurso() ? "turso" : "local",
    });
  });

  // Data wilayah resmi Kemendagri via wilayah.id (proxy same-origin, kode Kab. Pangkep 73.10)
  app.get("/api/wilayah/districts/:code", async (req, res) => {
    const code = String(req.params.code || "").trim().replace(/\.json$/i, "");
    if (code !== "73.10") {
      res.status(400).json({
        error: "Kode kabupaten tidak didukung. Gunakan 73.10 untuk Kabupaten Pangkep.",
      });
      return;
    }
    try {
      const payload = await fetchWilayahApi(`districts/${code}.json`);
      res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
      res.json(payload);
    } catch (err) {
      console.error("Wilayah districts proxy error:", err);
      res.status(502).json({
        error: "Data kecamatan resmi wilayah.id sedang tidak dapat dimuat.",
      });
    }
  });

  app.get("/api/wilayah/villages/:code", async (req, res) => {
    const code = String(req.params.code || "").trim().replace(/\.json$/i, "");
    if (!/^73\.10\.\d{2}$/.test(code)) {
      res.status(400).json({
        error: "Kode kecamatan tidak valid untuk Kabupaten Pangkep.",
      });
      return;
    }
    try {
      const payload = await fetchWilayahApi(`villages/${code}.json`);
      res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
      res.json(payload);
    } catch (err) {
      console.error("Wilayah villages proxy error:", err);
      res.status(502).json({
        error: "Data desa & kelurahan resmi wilayah.id sedang tidak dapat dimuat.",
      });
    }
  });

  // Jadwal resmi pelabuhan & penyeberangan Kepulauan Pangkep (publik)
  app.get("/api/ship-schedules", async (_req, res) => {
    try {
      const db = getDb();
      const rows = await db.execute(
        `SELECT * FROM ship_schedules
         ORDER BY CASE category WHEN 'pemkab' THEN 0 WHEN 'wisata' THEN 1 ELSE 2 END, sort_order ASC, id ASC`
      );
      res.json({
        schedules: rows.rows.map((r) => mapShipScheduleRow(r as Record<string, unknown>)),
      });
    } catch (err) {
      console.error("Ship schedules list error:", err);
      res.status(500).json({ error: "Gagal memuat jadwal kapal kepulauan." });
    }
  });

  // Prakiraan cuaca resmi BMKG (proxy same-origin) untuk Kabupaten Pangkep
  app.get("/api/weather/pangkep", async (_req, res) => {
    try {
      const response = await fetch(
        "https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=73.10.04.1001"
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      res.setHeader(
        "Cache-Control",
        "public, max-age=1800, stale-while-revalidate=3600"
      );
      res.json(payload);
    } catch (err) {
      console.error("Weather proxy error:", err);
      res.status(502).json({
        error: "Prakiraan cuaca BMKG sedang tidak dapat dimuat.",
      });
    }
  });

  // Live Chat Pengunjung <-> Super Admin (tersimpan di database, sinkron antar perangkat via polling)
  app.post("/api/chat/sessions", async (req, res) => {
    try {
      const topic = cleanChatTopic(req.body?.topic);
      const rawName = typeof req.body?.visitorName === "string" ? req.body.visitorName.trim().slice(0, 60) : "";
      const visitorName = rawName || newVisitorLabel();
      const db = getDb();
      const now = new Date().toISOString();
      for (let attempt = 0; attempt < 8; attempt++) {
        const id = newChatSessionId();
        const token = crypto.randomBytes(24).toString("hex");
        try {
          await db.execute({
            sql: "INSERT INTO chat_sessions (id, visitor_name, visitor_token, topic, status, visitor_seen_at, created_at, updated_at) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?)",
            args: [id, visitorName, token, topic, now, now, now],
          });
          const payload = await getChatSessionPayload(id);
          res.status(201).json({ session: payload });
          return;
        } catch (e) {
          const msg = String((e as Error)?.message ?? "");
          if (msg.includes("UNIQUE") || msg.includes("constraint")) continue;
          throw e;
        }
      }
      res.status(503).json({ error: "Gagal membuat sesi chat. Coba lagi sebentar." });
    } catch (err) {
      console.error("Chat create session error:", err);
      res.status(500).json({ error: "Gagal membuat sesi chat." });
    }
  });

  app.get("/api/chat/sessions/:id", async (req, res) => {
    try {
      const payload = await getChatSessionPayload(String(req.params.id || ""));
      if (!payload) {
        res.status(404).json({ error: "Sesi chat tidak ditemukan." });
        return;
      }
      const supplied = String(req.headers["x-chat-token"] || "");
      if (!isAdminRequest(req) && supplied !== payload.visitorToken) {
        res.status(403).json({ error: "Token sesi tidak valid." });
        return;
      }
      res.json({ session: payload });
    } catch (err) {
      console.error("Chat get session error:", err);
      res.status(500).json({ error: "Gagal memuat sesi chat." });
    }
  });

  app.post("/api/chat/sessions/:id/messages", async (req, res) => {
    try {
      const sessionId = String(req.params.id || "");
      const row = await getChatSessionRow(sessionId);
      if (!row) {
        res.status(404).json({ error: "Sesi chat tidak ditemukan." });
        return;
      }
      const supplied = String(req.headers["x-chat-token"] || "");
      const isAdmin = isAdminRequest(req);
      const roleRaw = String(req.body?.role || (isAdmin ? "admin" : "visitor"));
      const requestedRole: ChatRoleServer = roleRaw === "admin" ? "admin" : roleRaw === "auto" ? "auto" : "visitor";
      if (!isAdmin && requestedRole === "admin") {
        res.status(403).json({ error: "Hanya Super Admin yang dapat mengirim sebagai admin." });
        return;
      }
      if (!isAdmin && supplied !== row.visitor_token) {
        res.status(403).json({ error: "Token sesi tidak valid." });
        return;
      }
      const text = cleanChatText(req.body?.text);
      if (!text) {
        res.status(400).json({ error: "Pesan tidak boleh kosong." });
        return;
      }
      await insertChatMessage(sessionId, requestedRole, text);
      const payload = await getChatSessionPayload(sessionId);
      res.status(201).json({ session: payload });
    } catch (err) {
      console.error("Chat post message error:", err);
      res.status(500).json({ error: "Gagal mengirim pesan." });
    }
  });

  app.post("/api/chat/sessions/:id/read", async (req, res) => {
    try {
      const sessionId = String(req.params.id || "");
      const row = await getChatSessionRow(sessionId);
      if (!row) {
        res.status(404).json({ error: "Sesi chat tidak ditemukan." });
        return;
      }
      const supplied = String(req.headers["x-chat-token"] || "");
      if (!isAdminRequest(req) && supplied !== row.visitor_token) {
        res.status(403).json({ error: "Token sesi tidak valid." });
        return;
      }
      const db = getDb();
      await db.execute({ sql: "UPDATE chat_sessions SET visitor_seen_at = ? WHERE id = ?", args: [new Date().toISOString(), sessionId] });
      const payload = await getChatSessionPayload(sessionId);
      res.json({ session: payload });
    } catch (err) {
      console.error("Chat mark read error:", err);
      res.status(500).json({ error: "Gagal menandai pesan terbaca." });
    }
  });

  app.get("/api/admin/chat/sessions", requireAdmin, async (_req, res) => {
    try {
      const sessions = await getAllChatSessionsPayload();
      res.json({ sessions });
    } catch (err) {
      console.error("Admin chat list error:", err);
      res.status(500).json({ error: "Gagal memuat daftar chat." });
    }
  });

  app.patch("/api/admin/chat/sessions/:id", requireAdmin, async (req, res) => {
    try {
      const sessionId = String(req.params.id || "");
      const row = await getChatSessionRow(sessionId);
      if (!row) {
        res.status(404).json({ error: "Sesi chat tidak ditemukan." });
        return;
      }
      const statusRaw = String(req.body?.status || "");
      if (statusRaw !== "done") {
        res.status(400).json({ error: "Status yang didukung: done." });
        return;
      }
      const db = getDb();
      await db.execute({ sql: "UPDATE chat_sessions SET status = 'done', updated_at = ? WHERE id = ?", args: [new Date().toISOString(), sessionId] });
      const payload = await getChatSessionPayload(sessionId);
      res.json({ session: payload });
    } catch (err) {
      console.error("Admin chat patch error:", err);
      res.status(500).json({ error: "Gagal memperbarui sesi chat." });
    }
  });

  app.delete("/api/admin/chat/sessions/:id", requireAdmin, async (req, res) => {
    try {
      const sessionId = String(req.params.id || "");
      const db = getDb();
      const row = await getChatSessionRow(sessionId);
      if (!row) {
        res.status(404).json({ error: "Sesi chat tidak ditemukan." });
        return;
      }
      await db.execute({ sql: "DELETE FROM chat_messages WHERE session_id = ?", args: [sessionId] });
      await db.execute({ sql: "DELETE FROM chat_sessions WHERE id = ?", args: [sessionId] });
      res.json({ message: "Sesi chat dihapus." });
    } catch (err) {
      console.error("Admin chat delete error:", err);
      res.status(500).json({ error: "Gagal menghapus sesi chat." });
    }
  });

  // Download clean source code archive (.zip)
  app.get("/api/download-source", (_req, res) => {
    const publicZip = path.resolve(__dirname, "public", "ExplorePangkep-source.zip");
    const distZip = path.resolve(__dirname, "dist", "ExplorePangkep-source.zip");
    const staticZip = fs.existsSync(publicZip)
      ? publicZip
      : fs.existsSync(distZip)
        ? distZip
        : null;

    if (staticZip) {
      res.setHeader("Cache-Control", "no-store");
      res.download(staticZip, "ExplorePangkep-source.zip");
      return;
    }

    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="ExplorePangkep-source.zip"');
    res.setHeader("Cache-Control", "no-store");

    const archive = spawn("git", ["archive", "--format=zip", "--prefix=ExplorePangkep/", "HEAD"], {
      cwd: __dirname,
    });

    archive.stdout.pipe(res);
    archive.on("error", () => {
      if (!res.headersSent) {
        res.status(500).json({ error: "Gagal menyiapkan arsip source code." });
      }
    });
    archive.on("close", (code) => {
      if (code !== 0 && !res.headersSent) {
        res.status(500).json({ error: "Arsip source code belum tersedia." });
      }
    });
  });

  // Bootstrap payload
  app.get("/api/bootstrap", async (_req, res) => {
    try {
      const db = getDb();
      const [categoriesRes, places, storiesRes, eventsRes, umkmRes] = await Promise.all([
        db.execute("SELECT * FROM categories ORDER BY id ASC"),
        getPlacesWithRatings(),
        db.execute("SELECT * FROM stories ORDER BY id DESC"),
        db.execute("SELECT * FROM events ORDER BY id ASC"),
        db.execute("SELECT * FROM umkm_profiles WHERE status = 'approved' ORDER BY id ASC"),
      ]);

      const regions = Array.from(new Set(places.map((p) => String(p.region)))).sort();
      const umkmStores = umkmRes.rows
        .map((r) => mapUmkmProfile(r as Record<string, unknown>))
        .filter(Boolean);

      const siteSettingsRes = await db.execute(
        "SELECT key, value FROM app_settings WHERE key LIKE 'site_%'"
      );
      const siteSettings: Record<string, string> = {};
      for (const r of siteSettingsRes.rows) {
        siteSettings[String(r.key)] = String(r.value ?? "");
      }
      const districtOverridesRes = await db.execute(
        "SELECT value FROM app_settings WHERE key = 'site_district_overrides'"
      ).catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      res.json({
        dbMode: isUsingRemoteTurso() ? "turso" : "local",
        categories: categoriesRes.rows,
        places,
        stories: storiesRes.rows,
        events: eventsRes.rows.map((r) => mapEventRow(r as Record<string, unknown>)),
        regions,
        umkmStores,
        siteSettings,
        districtOverrides: districtOverridesRes.rows[0]?.value
          ? JSON.parse(String(districtOverridesRes.rows[0].value))
          : {},
      });
    } catch (err) {
      logServerError("Bootstrap error:", err);
      res.status(500).json({ error: "Gagal memuat data awal aplikasi." });
    }
  });

  // Public Events listing
  app.get("/api/events", async (req, res) => {
    try {
      const db = getDb();
      const category = typeof req.query.category === "string" ? req.query.category : undefined;
      const result =
        category && category !== "all"
          ? await db.execute({
              sql: "SELECT * FROM events WHERE category = ? ORDER BY id ASC",
              args: [category],
            })
          : await db.execute("SELECT * FROM events ORDER BY id ASC");

      res.json({
        events: result.rows.map((r) => mapEventRow(r as Record<string, unknown>)),
      });
    } catch (err) {
      logServerError("Events query error:", err);
      res.status(500).json({ error: "Gagal memuat daftar event." });
    }
  });

  // Places listing with filters
  app.get("/api/places", async (req, res) => {
    try {
      const kind = typeof req.query.kind === "string" ? req.query.kind : undefined;
      const category = typeof req.query.category === "string" ? req.query.category : undefined;
      const region = typeof req.query.region === "string" ? req.query.region : undefined;
      const q = typeof req.query.q === "string" ? req.query.q : undefined;
      const minRating = req.query.minRating ? Number(req.query.minRating) : undefined;
      const sort = typeof req.query.sort === "string" ? req.query.sort : undefined;

      const places = await getPlacesWithRatings({
        kind,
        category,
        region,
        q,
        minRating,
        sort,
      });
      res.json({ places });
    } catch (err) {
      logServerError("Places query error:", err);
      res.status(500).json({ error: "Gagal mengambil daftar tempat." });
    }
  });

  // Single place detail + approved reviews
  app.get("/api/places/:id", async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "ID tempat tidak valid." });
        return;
      }
      const db = getDb();
      await db.execute({
        sql: "UPDATE places SET view_count = view_count + 1 WHERE id = ?",
        args: [id],
      });

      const places = await getPlacesWithRatings();
      const place = places.find((p) => p.id === id);
      if (!place) {
        res.status(404).json({ error: "Destinasi atau usaha lokal tidak ditemukan." });
        return;
      }

      const reviewsRes = await db.execute({
        sql: "SELECT * FROM reviews WHERE place_id = ? AND status = 'approved' ORDER BY created_at DESC, id DESC",
        args: [id],
      });

      res.json({ place, reviews: reviewsRes.rows });
    } catch (err) {
      logServerError("Place detail error:", err);
      res.status(500).json({ error: "Gagal memuat detail tempat." });
    }
  });

  // Submit review (enters moderation queue)
  app.post("/api/places/:id/reviews", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const placeId = Number(req.params.id);
      const { authorName, rating, comment, photoUrl } = req.body ?? {};
      const numRating = Number(rating);

      if (!Number.isInteger(placeId) || placeId <= 0) {
        res.status(400).json({ error: "ID tempat tidak valid." });
        return;
      }
      if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
        res.status(400).json({ error: "Rating harus antara 1 sampai 5 bintang." });
        return;
      }
      if (typeof comment !== "string" || comment.trim().length < 8) {
        res.status(400).json({ error: "Tulis ulasan minimal 8 karakter." });
        return;
      }
      if (photoUrl && !isSafeImageUrl(String(photoUrl))) {
        res.status(400).json({ error: "URL foto tidak valid." });
        return;
      }

      const db = getDb();
      const author = req.auth?.name || String(authorName || "").trim() || "Wisatawan Pangkep";

      await db.execute({
        sql: `INSERT INTO reviews (place_id, user_id, author_name, rating, comment, photo_url, rating_source, status, created_at)
              VALUES (?, ?, ?, ?, ?, ?, 'Pengguna Aplikasi', 'pending', date('now'))`,
        args: [
          placeId,
          req.auth?.userId ?? null,
          author.slice(0, 80),
          numRating,
          comment.trim().slice(0, 1000),
          photoUrl ? String(photoUrl).trim() : null,
        ],
      });

      res.status(201).json({
        message: "Ulasan Anda telah dikirim dan sedang menunggu moderasi admin.",
      });
    } catch (err) {
      logServerError("Submit review error:", err);
      res.status(500).json({ error: "Gagal mengirim ulasan." });
    }
  });

  // Auth routes
  app.post("/api/auth/register", async (req, res) => {
    try {
      const {
        name,
        email,
        password,
        preferences,
        role: rawRole,
        phone,
        ownerName,
        businessName,
        businessCategory,
        region,
        village,
        paymentMethod,
        qrisImageUrl,
        whatsapp,
      } = req.body ?? {};
      const requestedRole = normalizeRole(rawRole);
      if (requestedRole === "admin") {
        res.status(403).json({ error: "Pendaftaran akun admin tidak tersedia untuk publik." });
        return;
      }
      if (typeof name !== "string" || name.trim().length < 2) {
        res.status(400).json({ error: "Nama minimal 2 karakter." });
        return;
      }
      if (typeof email !== "string" || !email.includes("@")) {
        res.status(400).json({ error: "Format email tidak valid." });
        return;
      }
      if (typeof password !== "string" || password.length < 6) {
        res.status(400).json({ error: "Kata sandi minimal 6 karakter." });
        return;
      }

      const waNumber = normalizeWhatsapp(whatsapp || phone);
      if (requestedRole === "umkm") {
        if (typeof businessName !== "string" || businessName.trim().length < 2) {
          res.status(400).json({ error: "Nama usaha/toko minimal 2 karakter." });
          return;
        }
        if (typeof region !== "string" || region.trim().length < 2) {
          res.status(400).json({ error: "Kecamatan di Pangkep wajib dipilih." });
          return;
        }
        if (!isValidWhatsapp(waNumber)) {
          res.status(400).json({ error: "Nomor WhatsApp toko tidak valid (10-15 digit, format 08xxx/628xxx)." });
          return;
        }
      }

      const db = getDb();
      const normalizedEmail = email.trim().toLowerCase();
      const existing = await db.execute({
        sql: "SELECT id FROM users WHERE email = ?",
        args: [normalizedEmail],
      });
      if (existing.rows.length > 0) {
        res.status(409).json({ error: "Email sudah terdaftar." });
        return;
      }

      const prefs = Array.isArray(preferences) ? preferences : ["alam", "kuliner"];
      const pwHash = hashPassword(password);
      const displayName = name.trim().slice(0, 80);
      const inserted = await db.execute({
        sql: "INSERT INTO users (name, email, password_hash, role, phone, preferences_json) VALUES (?, ?, ?, ?, ?, ?)",
        args: [displayName, normalizedEmail, pwHash, requestedRole, waNumber || null, JSON.stringify(prefs)],
      });

      const userId = Number(inserted.lastInsertRowid);
      let umkm: UmkmProfileRow | null = null;
      if (requestedRole === "umkm") {
        const cleanPayment = paymentMethod === "qris" ? "qris" : "bayar_nanti";
        const cleanQris =
          cleanPayment === "qris" && typeof qrisImageUrl === "string" && qrisImageUrl.trim()
            ? qrisImageUrl.trim().slice(0, 200000)
            : null;
        const cleanVillage =
          typeof village === "string" && village.trim() ? village.trim().slice(0, 80) : null;
        await db.execute({
          sql: "INSERT INTO umkm_profiles (user_id, owner_name, business_name, category, region, village, whatsapp, payment_method, qris_image_url, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')",
          args: [
            userId,
            String(ownerName || name).trim().slice(0, 80),
            String(businessName).trim().slice(0, 120),
            String(businessCategory || "Kuliner").trim().slice(0, 40),
            String(region).trim().slice(0, 60),
            cleanVillage,
            waNumber,
            cleanPayment,
            cleanQris,
          ],
        });
        umkm = await getUmkmProfileForUser(userId);
      }

      const token = signToken({
        userId,
        email: normalizedEmail,
        name: displayName,
        role: requestedRole,
      });

      res.status(201).json({
        token,
        user: {
          id: userId,
          name: displayName,
          email: normalizedEmail,
          role: requestedRole,
          phone: waNumber || null,
          preferences: prefs,
          umkm,
        },
      });
    } catch (err) {
      logServerError("Register error:", err);
      res.status(500).json({ error: "Gagal mendaftarkan akun." });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const { email, password } = req.body ?? {};
      if (typeof email !== "string" || typeof password !== "string") {
        res.status(400).json({ error: "Email dan kata sandi wajib diisi." });
        return;
      }

      const db = getDb();
      const normalizedEmail = email.trim().toLowerCase();
      const found = await db.execute({
        sql: "SELECT id, name, email, password_hash, role, phone, preferences_json FROM users WHERE email = ?",
        args: [normalizedEmail],
      });
      const row = found.rows[0];
      if (!row || !verifyPassword(password, String(row.password_hash))) {
        res.status(401).json({ error: "Email atau kata sandi salah." });
        return;
      }

      const userId = Number(row.id);
      const role = normalizeRole(row.role);
      const token = signToken({
        userId,
        email: String(row.email),
        name: String(row.name),
        role,
      });

      let prefs: string[] = ["alam", "kuliner"];
      try {
        prefs = JSON.parse(String(row.preferences_json || "[]"));
      } catch {
        prefs = ["alam", "kuliner"];
      }

      const umkm = role === "umkm" ? await getUmkmProfileForUser(userId) : null;

      res.json({
        token,
        user: {
          id: userId,
          name: String(row.name),
          email: String(row.email),
          role,
          phone: row.phone == null ? null : String(row.phone),
          preferences: prefs,
          umkm,
        },
      });
    } catch (err) {
      logServerError("Login error:", err);
      res.status(500).json({ error: "Gagal masuk ke akun." });
    }
  });

  // Pembeli & mitra dapat mengubah nama dan nomor WhatsApp akunnya sendiri
  app.put("/api/auth/profile", requireAuth, async (req: AuthedRequest, res) => {
    try {
      if (req.auth!.userId === 0) {
        res.status(400).json({ error: "Profil admin demo tidak dapat diubah dari halaman ini." });
        return;
      }
      const b = req.body ?? {};
      const db = getDb();
      const found = await db.execute({
        sql: "SELECT id, name, email, role, phone, preferences_json, created_at FROM users WHERE id = ?",
        args: [req.auth!.userId],
      });
      const row = found.rows[0];
      if (!row) {
        res.status(404).json({ error: "Pengguna tidak ditemukan." });
        return;
      }

      let nextName = String(row.name ?? "");
      if (b.name !== undefined) {
        const cleanName = typeof b.name === "string" ? b.name.trim() : "";
        if (cleanName.length < 2) {
          res.status(400).json({ error: "Nama minimal 2 karakter." });
          return;
        }
        nextName = cleanName.slice(0, 80);
      }

      let nextPhone = row.phone == null ? null : String(row.phone);
      if (b.phone !== undefined) {
        const wa = normalizeWhatsapp(b.phone);
        if (wa && !isValidWhatsapp(wa)) {
          res.status(400).json({ error: "Nomor WhatsApp tidak valid (10-15 digit, format 08xxx/628xxx)." });
          return;
        }
        nextPhone = wa || null;
      }

      await db.execute({
        sql: "UPDATE users SET name = ?, phone = ? WHERE id = ?",
        args: [nextName, nextPhone, req.auth!.userId],
      });

      let prefs: string[] = ["alam", "kuliner"];
      try {
        prefs = JSON.parse(String(row.preferences_json || "[]"));
      } catch {
        prefs = ["alam", "kuliner"];
      }
      const role = normalizeRole(row.role);
      const umkm = role === "umkm" ? await getUmkmProfileForUser(req.auth!.userId) : null;

      res.json({
        message: "Profil berhasil diperbarui.",
        user: {
          id: Number(row.id),
          name: nextName,
          email: String(row.email),
          role,
          phone: nextPhone,
          preferences: prefs,
          umkm,
          created_at: String(row.created_at),
        },
      });
    } catch (err) {
      logServerError("Update profile error:", err);
      res.status(500).json({ error: "Gagal memperbarui profil." });
    }
  });

  app.get("/api/auth/me", requireAuth, async (req: AuthedRequest, res) => {
    try {
      if (req.auth!.userId === 0 && req.auth!.role === "admin") {
        res.json({
          user: {
            id: 0,
            name: req.auth!.name,
            email: req.auth!.email,
            role: "admin",
            preferences: ["alam", "bahari", "kuliner", "budaya"],
          },
        });
        return;
      }

      const db = getDb();
      const found = await db.execute({
        sql: "SELECT id, name, email, role, phone, preferences_json, created_at FROM users WHERE id = ?",
        args: [req.auth!.userId],
      });
      const row = found.rows[0];
      if (!row) {
        res.status(404).json({ error: "Pengguna tidak ditemukan." });
        return;
      }

      let prefs: string[] = ["alam", "kuliner"];
      try {
        prefs = JSON.parse(String(row.preferences_json || "[]"));
      } catch {
        prefs = ["alam", "kuliner"];
      }

      const role = normalizeRole(row.role);
      const umkm = role === "umkm" ? await getUmkmProfileForUser(Number(row.id)) : null;

      res.json({
        user: {
          id: Number(row.id),
          name: String(row.name),
          email: String(row.email),
          role,
          phone: row.phone == null ? null : String(row.phone),
          preferences: prefs,
          umkm,
          created_at: String(row.created_at),
        },
      });
    } catch (err) {
      logServerError("Auth me error:", err);
      res.status(500).json({ error: "Gagal memuat profil pengguna." });
    }
  });

  app.put("/api/auth/preferences", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const { preferences } = req.body ?? {};
      if (!Array.isArray(preferences)) {
        res.status(400).json({ error: "Format preferensi tidak valid." });
        return;
      }
      if (req.auth!.userId > 0) {
        const db = getDb();
        await db.execute({
          sql: "UPDATE users SET preferences_json = ? WHERE id = ?",
          args: [JSON.stringify(preferences), req.auth!.userId],
        });
      }
      res.json({ preferences });
    } catch (err) {
      logServerError("Update preferences error:", err);
      res.status(500).json({ error: "Gagal menyimpan preferensi." });
    }
  });

  // Favorites
  app.get("/api/favorites", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const db = getDb();
      const rows = await db.execute({
        sql: "SELECT place_id FROM favorites WHERE user_id = ? ORDER BY created_at DESC",
        args: [req.auth!.userId],
      });
      res.json({ favoriteIds: rows.rows.map((r) => Number(r.place_id)) });
    } catch (err) {
      logServerError("Favorites fetch error:", err);
      res.status(500).json({ error: "Gagal memuat daftar favorit." });
    }
  });

  app.post("/api/favorites/toggle", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const placeId = Number(req.body?.placeId);
      if (!Number.isInteger(placeId) || placeId <= 0) {
        res.status(400).json({ error: "ID tempat tidak valid." });
        return;
      }
      const db = getDb();
      const existing = await db.execute({
        sql: "SELECT id FROM favorites WHERE user_id = ? AND place_id = ?",
        args: [req.auth!.userId, placeId],
      });

      let saved = false;
      if (existing.rows.length > 0) {
        await db.execute({
          sql: "DELETE FROM favorites WHERE user_id = ? AND place_id = ?",
          args: [req.auth!.userId, placeId],
        });
        saved = false;
        await db.execute({
          sql: "UPDATE places SET like_count = MAX(like_count - 1, 0) WHERE id = ?",
          args: [placeId],
        });
      } else {
        await db.execute({
          sql: "INSERT INTO favorites (user_id, place_id) VALUES (?, ?)",
          args: [req.auth!.userId, placeId],
        });
        saved = true;
        await db.execute({
          sql: "UPDATE places SET like_count = like_count + 1 WHERE id = ?",
          args: [placeId],
        });
      }

      const all = await db.execute({
        sql: "SELECT place_id FROM favorites WHERE user_id = ?",
        args: [req.auth!.userId],
      });

      const likeRes = await db.execute({
        sql: "SELECT like_count FROM places WHERE id = ?",
        args: [placeId],
      });

      res.json({
        saved,
        favoriteIds: all.rows.map((r) => Number(r.place_id)),
        placeId,
        likeCount: Number(likeRes.rows[0]?.like_count ?? 0),
      });
    } catch (err) {
      logServerError("Toggle favorite error:", err);
      res.status(500).json({ error: "Gagal memperbarui favorit." });
    }
  });

  // Smart Itinerary Planner
  app.post("/api/itineraries/generate", async (req, res) => {
    try {
      const { durationDays, interests, budgetTier, pace, mustVisitIds } = req.body ?? {};
      const db = getDb();
      const placesRes = await db.execute(
        "SELECT * FROM places WHERE status = 'approved'"
      );
      const places = placesRes.rows as unknown as PlaceRow[];

      const generated = buildSmartItinerary(places, {
        durationDays: Number(durationDays) || 1,
        interests: Array.isArray(interests) ? interests.map(String) : ["alam", "kuliner"],
        budgetTier:
          budgetTier === "hemat" || budgetTier === "fleksibel"
            ? budgetTier
            : "menengah",
        pace:
          pace === "santai" || pace === "eksploratif" ? pace : "seimbang",
        mustVisitIds: Array.isArray(mustVisitIds)
          ? mustVisitIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)
          : [],
      });

      res.json(generated);
    } catch (err) {
      logServerError("Generate itinerary error:", err);
      res.status(500).json({ error: "Gagal menyusun itinerary cerdas." });
    }
  });

  app.get("/api/itineraries", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const db = getDb();
      const rows = await db.execute({
        sql: "SELECT * FROM itineraries WHERE user_id = ? ORDER BY id DESC",
        args: [req.auth!.userId],
      });
      res.json({
        itineraries: rows.rows.map((r) => ({
          ...r,
          id: Number(r.id),
          duration_days: Number(r.duration_days),
          start_date: r.start_date != null ? String(r.start_date) : null,
          total_estimated_cost_idr: Number(r.total_estimated_cost_idr),
          interests: JSON.parse(String(r.interests_json || "[]")),
          days: JSON.parse(String(r.days_json || "[]")),
        })),
      });
    } catch (err) {
      logServerError("Get itineraries error:", err);
      res.status(500).json({ error: "Gagal memuat daftar perjalanan." });
    }
  });

  app.get("/api/itineraries/share/:code", async (req, res) => {
    try {
      const db = getDb();
      const rows = await db.execute({
        sql: "SELECT * FROM itineraries WHERE share_code = ?",
        args: [req.params.code],
      });
      const r = rows.rows[0];
      if (!r) {
        res.status(404).json({ error: "Itinerary yang dibagikan tidak ditemukan." });
        return;
      }
      res.json({
        itinerary: {
          ...r,
          id: Number(r.id),
          duration_days: Number(r.duration_days),
          start_date: r.start_date != null ? String(r.start_date) : null,
          total_estimated_cost_idr: Number(r.total_estimated_cost_idr),
          interests: JSON.parse(String(r.interests_json || "[]")),
          days: JSON.parse(String(r.days_json || "[]")),
        },
      });
    } catch (err) {
      logServerError("Share itinerary lookup error:", err);
      res.status(500).json({ error: "Gagal membuka itinerary." });
    }
  });

  app.post("/api/itineraries", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const { title, durationDays, startDate, budgetTier, interests, days, totalEstimatedCostIdr } =
        req.body ?? {};
      if (!Array.isArray(days) || days.length === 0) {
        res.status(400).json({ error: "Rencana perjalanan tidak boleh kosong." });
        return;
      }
      const shareCode = "PKP-" + crypto.randomBytes(3).toString("hex").toUpperCase();
      const db = getDb();
      const cleanStartDate =
        typeof startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(startDate.trim())
          ? startDate.trim()
          : null;
      const inserted = await db.execute({
        sql: `INSERT INTO itineraries (user_id, title, duration_days, start_date, budget_tier, interests_json, days_json, total_estimated_cost_idr, share_code)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          req.auth?.userId ?? null,
          String(title || `Perjalanan Pangkep ${durationDays || days.length} Hari`).slice(0, 120),
          Number(durationDays) || days.length,
          cleanStartDate,
          String(budgetTier || "menengah"),
          JSON.stringify(Array.isArray(interests) ? interests : []),
          JSON.stringify(days),
          Number(totalEstimatedCostIdr) || 0,
          shareCode,
        ],
      });

      res.status(201).json({
        id: Number(inserted.lastInsertRowid),
        shareCode,
        message: "Itinerary berhasil disimpan ke database.",
      });
    } catch (err) {
      logServerError("Save itinerary error:", err);
      res.status(500).json({ error: "Gagal menyimpan itinerary." });
    }
  });

  app.put("/api/itineraries/:id", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const id = Number(req.params.id);
      const { title, startDate, days, totalEstimatedCostIdr } = req.body ?? {};
      const db = getDb();
      const existing = await db.execute({
        sql: "SELECT user_id FROM itineraries WHERE id = ?",
        args: [id],
      });
      if (!existing.rows[0] || Number(existing.rows[0].user_id) !== req.auth!.userId) {
        res.status(403).json({ error: "Anda tidak memiliki izin mengubah itinerary ini." });
        return;
      }

      const cleanStartDate =
        typeof startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(startDate.trim())
          ? startDate.trim()
          : null;

      await db.execute({
        sql: "UPDATE itineraries SET title = ?, start_date = COALESCE(?, start_date), days_json = ?, total_estimated_cost_idr = ? WHERE id = ?",
        args: [
          String(title || "Perjalanan Pangkep").slice(0, 120),
          cleanStartDate,
          JSON.stringify(days),
          Number(totalEstimatedCostIdr) || 0,
          id,
        ],
      });
      res.json({ message: "Perubahan itinerary disimpan." });
    } catch (err) {
      logServerError("Update itinerary error:", err);
      res.status(500).json({ error: "Gagal memperbarui itinerary." });
    }
  });

  app.delete("/api/itineraries/:id", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const id = Number(req.params.id);
      const db = getDb();
      const existing = await db.execute({
        sql: "SELECT user_id FROM itineraries WHERE id = ?",
        args: [id],
      });
      if (!existing.rows[0] || Number(existing.rows[0].user_id) !== req.auth!.userId) {
        res.status(403).json({ error: "Anda tidak memiliki izin menghapus itinerary ini." });
        return;
      }
      await db.execute({ sql: "DELETE FROM itineraries WHERE id = ?", args: [id] });
      res.json({ message: "Itinerary dihapus." });
    } catch (err) {
      logServerError("Delete itinerary error:", err);
      res.status(500).json({ error: "Gagal menghapus itinerary." });
    }
  });

  // Community Contributions
  app.get("/api/contributions/mine", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const db = getDb();
      const rows = await db.execute({
        sql: "SELECT * FROM contributions WHERE user_id = ? ORDER BY id DESC",
        args: [req.auth!.userId],
      });
      res.json({ contributions: rows.rows });
    } catch (err) {
      logServerError("My contributions error:", err);
      res.status(500).json({ error: "Gagal memuat daftar kontribusi." });
    }
  });

  app.post("/api/contributions", optionalAuth, async (req: AuthedRequest, res) => {
    try {
      const {
        submitterName,
        contributionType,
        placeId,
        title,
        categoryLabel,
        region,
        village,
        paymentMethod,
        qrisImageUrl,
        address,
        description,
        photoUrl,
        contactInfo,
      } = req.body ?? {};

      const validTypes = ["destination", "umkm", "photo", "correction"];
      if (!validTypes.includes(contributionType)) {
        res.status(400).json({ error: "Jenis kontribusi tidak valid." });
        return;
      }
      if (typeof title !== "string" || title.trim().length < 3) {
        res.status(400).json({ error: "Judul usulan minimal 3 karakter." });
        return;
      }
      if (typeof description !== "string" || description.trim().length < 10) {
        res.status(400).json({ error: "Deskripsi minimal 10 karakter." });
        return;
      }
      if (photoUrl && !isSafeImageUrl(String(photoUrl))) {
        res.status(400).json({ error: "URL foto harus menggunakan http atau https." });
        return;
      }
      const cleanPayment = paymentMethod === "qris" ? "qris" : "bayar_nanti";
      const cleanQris =
        typeof qrisImageUrl === "string" &&
        qrisImageUrl.trim() &&
        isSafeImageUrl(qrisImageUrl.trim())
          ? qrisImageUrl.trim().slice(0, 200000)
          : null;
      const cleanVillage =
        typeof village === "string" && village.trim() ? village.trim().slice(0, 80) : null;

      const db = getDb();
      const name = req.auth?.name || String(submitterName || "").trim() || "Warga Pangkep";

      await db.execute({
        sql: `INSERT INTO contributions (user_id, submitter_name, contribution_type, place_id, title, category_label, region, village, payment_method, qris_image_url, address, description, photo_url, contact_info, status)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
        args: [
          req.auth?.userId ?? null,
          name.slice(0, 80),
          contributionType,
          placeId ? Number(placeId) : null,
          title.trim().slice(0, 120),
          String(categoryLabel || "Wisata Alam").slice(0, 60),
          String(region || "Pangkajene").slice(0, 60),
          cleanVillage,
          cleanPayment,
          cleanQris,
          address ? String(address).trim().slice(0, 200) : null,
          description.trim().slice(0, 1200),
          photoUrl ? String(photoUrl).trim() : null,
          contactInfo ? String(contactInfo).trim().slice(0, 120) : null,
        ],
      });

      res.status(201).json({
        message: "Terima kasih! Kontribusi Anda telah masuk antrean verifikasi admin sebelum dipublikasikan.",
      });
    } catch (err) {
      logServerError("Create contribution error:", err);
      res.status(500).json({ error: "Gagal mengirim kontribusi." });
    }
  });

  // Community Gallery (photos of Pangkep beauty)
  function mapGalleryRow(row: Record<string, unknown>) {
    return {
      id: Number(row.id),
      user_id: row.user_id == null ? null : Number(row.user_id),
      uploader_name: String(row.uploader_name ?? "Pengguna"),
      title: String(row.title ?? ""),
      caption: String(row.caption ?? ""),
      region: String(row.region ?? "Pangkep"),
      place_id: row.place_id == null ? null : Number(row.place_id),
      place_name: row.place_name == null ? null : String(row.place_name),
      image_url: String(row.image_url ?? ""),
      status: String(row.status ?? "approved"),
      created_at: String(row.created_at ?? ""),
    };
  }

  app.get("/api/gallery", async (req, res) => {
    try {
      const db = getDb();
      const region = typeof req.query.region === "string" ? req.query.region.trim() : "";
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
      const where: string[] = ["g.status = 'approved'"];
      const args: (string | number)[] = [];
      if (region && region !== "all") {
        where.push("g.region = ?");
        args.push(region);
      }
      if (q) {
        const like = `%${q}%`;
        where.push(
          "(g.title LIKE ? OR g.caption LIKE ? OR g.uploader_name LIKE ? OR g.region LIKE ?)"
        );
        args.push(like, like, like, like);
      }
      const result = await db.execute({
        sql: `SELECT g.*, p.name AS place_name
              FROM gallery_photos g
              LEFT JOIN places p ON p.id = g.place_id
              WHERE ${where.join(" AND ")}
              ORDER BY g.id DESC
              LIMIT 200`,
        args,
      });
      res.json({
        photos: result.rows.map((r) => mapGalleryRow(r as Record<string, unknown>)),
      });
    } catch (err) {
      logServerError("Gallery query error:", err);
      res.status(500).json({ error: "Gagal memuat galeri." });
    }
  });

  app.post("/api/gallery", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const { title, caption, region, placeId, imageDataUrl } = req.body ?? {};
      if (typeof title !== "string" || title.trim().length < 3) {
        res.status(400).json({ error: "Judul foto minimal 3 karakter." });
        return;
      }
      if (typeof imageDataUrl !== "string") {
        res.status(400).json({ error: "Pilih file gambar terlebih dahulu." });
        return;
      }
      const match = imageDataUrl.match(
        /^data:image\/(jpeg|jpg|png|webp|gif);base64,([A-Za-z0-9+/=]+)$/
      );
      if (!match) {
        res.status(400).json({
          error: "Format gambar tidak didukung. Gunakan JPG, PNG, WEBP, atau GIF.",
        });
        return;
      }
      const base64 = match[2];
      const approxBytes = Math.floor((base64.length * 3) / 4);
      if (approxBytes > 4 * 1024 * 1024) {
        res.status(400).json({ error: "Ukuran gambar maksimal 4 MB setelah dikompresi." });
        return;
      }

      const db = getDb();
      const name = req.auth?.name || "Pengguna";
      const cleanCaption =
        typeof caption === "string" ? caption.trim().slice(0, 600) : "";
      const cleanRegion =
        typeof region === "string" && region.trim() ? region.trim().slice(0, 60) : "Pangkep";
      const cleanPlaceId =
        placeId !== undefined && placeId !== null && placeId !== "" && Number.isFinite(Number(placeId))
          ? Number(placeId)
          : null;

      const inserted = await db.execute({
        sql: `INSERT INTO gallery_photos (user_id, uploader_name, title, caption, region, place_id, image_url, status)
              VALUES (?, ?, ?, ?, ?, ?, ?, 'approved')`,
        args: [
          req.auth!.userId,
          name.slice(0, 80),
          title.trim().slice(0, 120),
          cleanCaption,
          cleanRegion,
          cleanPlaceId,
          imageDataUrl,
        ],
      });

      const newRow = await db.execute({
        sql: `SELECT g.*, p.name AS place_name
              FROM gallery_photos g
              LEFT JOIN places p ON p.id = g.place_id
              WHERE g.id = ?`,
        args: [Number(inserted.lastInsertRowid)],
      });

      res.status(201).json({
        message: "Foto berhasil ditambahkan ke galeri.",
        photo: mapGalleryRow(newRow.rows[0] as Record<string, unknown>),
      });
    } catch (err) {
      logServerError("Gallery upload error:", err);
      res.status(500).json({ error: "Gagal mengunggah foto ke galeri." });
    }
  });

  app.delete("/api/gallery/:id", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const id = Number(req.params.id);
      const db = getDb();
      const found = await db.execute({
        sql: "SELECT id, user_id FROM gallery_photos WHERE id = ?",
        args: [id],
      });
      const photo = found.rows[0];
      if (!photo) {
        res.status(404).json({ error: "Foto tidak ditemukan." });
        return;
      }
      const ownerId = photo.user_id == null ? null : Number(photo.user_id);
      const isAdmin = req.auth!.role === "admin";
      if (!isAdmin && ownerId !== req.auth!.userId) {
        res.status(403).json({ error: "Anda hanya dapat menghapus foto milik sendiri." });
        return;
      }
      await db.execute({ sql: "DELETE FROM gallery_photos WHERE id = ?", args: [id] });
      res.json({ message: "Foto dihapus dari galeri." });
    } catch (err) {
      logServerError("Gallery delete error:", err);
      res.status(500).json({ error: "Gagal menghapus foto." });
    }
  });

  // Smart Travel Assistant (Gemini API grounded in Turso DB)
  app.post("/api/assistant/chat", async (req, res) => {
    try {
      const { message, history } = req.body ?? {};
      if (typeof message !== "string" || message.trim().length === 0) {
        res.status(400).json({ error: "Pertanyaan tidak boleh kosong." });
        return;
      }

      const apiKey =
        process.env.GEMINI_API_KEY?.trim() || process.env.GEMINI_KEY_API?.trim();
      if (!apiKey) {
        res.status(503).json({
          error:
            "Layanan Smart Travel Assistant belum terhubung ke kunci Gemini API. Simpan GEMINI_API_KEY di Secrets proyek.",
        });
        return;
      }

      const db = getDb();
      const [places, eventsRes, storiesRes] = await Promise.all([
        getPlacesWithRatings(),
        db.execute("SELECT * FROM events ORDER BY id ASC"),
        db.execute("SELECT title, category, excerpt FROM stories ORDER BY id DESC"),
      ]);

      const catalogText = places
        .map(
          (p) =>
            `[ID:${p.id}] ${p.name} | Jenis:${p.kind} | Kategori:${p.category_label} | Wilayah:${p.region} | Ringkasan:${p.summary} | Biaya_Estimasi:Rp${p.estimated_cost_idr} (${p.ticket_verified ? "Terverifikasi" : "Estimasi"}) | Jam:${p.opening_hours || "Belum tersedia"} | Tag:${p.interests_json} | Kontak:${p.contact_info || "Belum tersedia"} | Rating_Internal:${p.avg_rating} (${p.review_count} ulasan)`
        )
        .join("\n");

      const eventsText = eventsRes.rows
        .map(
          (e) =>
            `- ${String(e.title)} | Kategori:${String(e.category)} | Jadwal:${String(e.event_date)} | Lokasi:${String(e.location)} (Kec. ${String(e.region)}) | ${Number(e.is_demo) === 1 ? "Estimasi" : "Terverifikasi"} | ${String(e.description)}`
        )
        .join("\n");

      const storiesText = storiesRes.rows
        .map((s) => `- ${String(s.title)} (${String(s.category)}): ${String(s.excerpt)}`)
        .join("\n");

      const conversationContext = Array.isArray(history)
        ? history
            .slice(-6)
            .map((h: { role?: string; text?: string }) => `${h.role === "user" ? "Pengguna" : "Asisten"}: ${h.text || ""}`)
            .join("\n")
        : "";

      const prompt = conversationContext
        ? `Riwayat percakapan:\n${conversationContext}\n\nPertanyaan terbaru pengguna: ${message.trim()}`
        : message.trim();

      const systemInstruction = `Anda adalah Smart Travel Assistant resmi untuk aplikasi "ExplorePangkep" (Kabupaten Pangkajene dan Kepulauan, Sulawesi Selatan).
ATURAN KETAT:
1. Jawab HANYA berdasarkan katalog destinasi, kuliner, UMKM, event/festival, serta catatan budaya Pangkep yang tersedia di bawah ini.
2. DILARANG KERAS mengarang tempat baru, harga tiket pasti, jam buka pasti, alamat, atau fasilitas yang tidak ada di katalog. Jika informasi berstatus "Estimasi" atau "Belum tersedia", jelaskan secara wajar bahwa angka/jadwal tersebut merupakan perkiraan dan dapat dikonfirmasi langsung di lokasi.
3. Ketika pengguna meminta rencana perjalanan berdasarkan durasi, minat (alam, bahari, budaya, keluarga, kuliner, UMKM), atau anggaran, susun urutan kunjungan realistis per hari beserta perkiraan biaya yang jujur berdasarkan katalog.
4. Gunakan bahasa Indonesia yang ramah, ringkas, terstruktur, dan membantu wisatawan sekaligus mendukung UMKM lokal Pangkep.
5. Jangan menuliskan ID, kode, atau nomor katalog tempat di dalam teks jawaban; cukup sebut nama tempatnya. Kembalikan respons JSON sesuai skema: reply (teks jawaban ramah), dan recommendedPlaceIds (array ID angka tempat dari katalog yang relevan dengan jawaban).

KATALOG DESTINASI, KULINER & UMKM EXPLOREPANGKEP:
${catalogText}

EVENT & FESTIVAL PANGKEP:
${eventsText}

BUDAYA & CERITA LOKAL PANGKEP:
${storiesText}`;

      const requestBody = {
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              reply: {
                type: "STRING",
                description: "Jawaban asisten wisata dalam Bahasa Indonesia yang informatif dan jujur berdasarkan katalog.",
              },
              recommendedPlaceIds: {
                type: "ARRAY",
                items: { type: "INTEGER" },
                description: "Daftar ID tempat dari katalog yang disebut atau direkomendasikan.",
              },
            },
            required: ["reply", "recommendedPlaceIds"],
          },
        },
      };

      // Coba beberapa model berurutan: bila model utama sedang sibuk (503) atau
      // kuota habis (429), pakai model cadangan agar asisten tetap menjawab.
      const modelCandidates = [
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash",
        "gemini-4-hydrogen",
      ];
      let rawText = "{}";
      let lastError: { status: number; message: string } | null = null;
      for (const model of modelCandidates) {
        let response: globalThis.Response;
        try {
          response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey,
              },
              body: JSON.stringify(requestBody),
              signal: AbortSignal.timeout(30000),
            }
          );
        } catch (fetchErr) {
          lastError = {
            status: 504,
            message: fetchErr instanceof Error ? fetchErr.message : String(fetchErr),
          };
          continue;
        }

        if (!response.ok) {
          const errBody = (await response.json().catch(() => ({}))) as {
            error?: { status?: string; message?: string };
          };
          lastError = {
            status: response.status,
            message: errBody.error?.message || `HTTP ${response.status}`,
          };
          if ([503, 429, 404, 500].includes(response.status)) {
            continue;
          }
          break;
        }

        const data = (await response.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const parts = data.candidates?.[0]?.content?.parts ?? [];
        rawText = parts
          .map((part) => part.text ?? "")
          .join("")
          .trim() || "{}";
        lastError = null;
        break;
      }

      if (lastError) {
        const overloadErr = new Error(lastError.message) as Error & { status?: number };
        overloadErr.status = lastError.status;
        throw overloadErr;
      }
      let parsed: { reply?: string; recommendedPlaceIds?: number[] } = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { reply: rawText, recommendedPlaceIds: [] };
      }

      const validIds = new Set(places.map((p) => p.id));
      const recIds = Array.isArray(parsed.recommendedPlaceIds)
        ? parsed.recommendedPlaceIds.filter((id) => validIds.has(Number(id))).slice(0, 4)
        : [];

      res.json({
        reply: parsed.reply || "Maaf, saya belum menemukan informasi yang sesuai di katalog Pangkep.",
        recommendedPlaces: places.filter((p) => recIds.includes(p.id)),
      });
    } catch (err) {
      logServerError("Assistant chat error:", err);
      const status = Number((err as { status?: number })?.status);
      const detail = err instanceof Error ? err.message : String(err);
      if (status === 429) {
        res.status(429).json({
          error: "Kuota Gemini API sedang habis atau terlalu banyak permintaan. Coba lagi beberapa saat lagi.",
        });
        return;
      }
      if (status === 503 || status === 504) {
        res.status(503).json({
          error: "Server Gemini sedang sibuk. Coba kirim pertanyaan lagi beberapa saat lagi.",
        });
        return;
      }
      if (status === 401 || status === 403 || /API key/i.test(detail)) {
        res.status(502).json({
          error: "Kunci Gemini API tidak valid atau tidak punya akses. Periksa kembali kunci di Secrets proyek.",
        });
        return;
      }
      res.status(500).json({
        error: "Terjadi kendala saat menghubungi Smart Travel Assistant. Coba lagi sebentar lagi.",
      });
    }
  });

  // Admin bootstrap status & auth (per SecureCoder first-run claim pattern)
  app.get("/api/admin/bootstrap-status", async (_req, res) => {
    try {
      const hasPasscodeEnv = Boolean(process.env.ADMIN_PASSCODE?.trim());
      const db = getDb();
      const row = await db.execute({
        sql: "SELECT value FROM app_settings WHERE key = 'admin_passcode_hash'",
        args: [],
      });
      res.json({
        hasPasscodeEnv,
        isClaimed: row.rows.length > 0,
      });
    } catch (err) {
      logServerError("Admin bootstrap status error:", err);
      res.status(500).json({ error: "Gagal memeriksa status admin." });
    }
  });

  app.post("/api/admin/claim", async (req, res) => {
    try {
      if (process.env.ADMIN_PASSCODE?.trim()) {
        res.status(403).json({ error: "Passcode admin dikelola melalui Secrets environment." });
        return;
      }
      const { passcode } = req.body ?? {};
      if (typeof passcode !== "string" || passcode.length < 6) {
        res.status(400).json({ error: "Passcode admin minimal 6 karakter." });
        return;
      }
      const db = getDb();
      const existing = await db.execute({
        sql: "SELECT value FROM app_settings WHERE key = 'admin_passcode_hash'",
        args: [],
      });
      if (existing.rows.length > 0) {
        res.status(409).json({ error: "Akses admin sudah diklaim sebelumnya." });
        return;
      }

      const hashed = hashPassword(passcode);
      await db.execute({
        sql: "INSERT INTO app_settings (key, value) VALUES ('admin_passcode_hash', ?)",
        args: [hashed],
      });

      const token = signToken({
        userId: 0,
        email: "admin@pangkep.local",
        name: "Admin ExplorePangkep",
        role: "admin",
      });

      res.status(201).json({ token, message: "Akses admin berhasil diaktifkan." });
    } catch (err) {
      logServerError("Admin claim error:", err);
      res.status(500).json({ error: "Gagal mengklaim akses admin." });
    }
  });

  app.post("/api/admin/login", async (req, res) => {
    try {
      const { passcode } = req.body ?? {};
      if (typeof passcode !== "string" || !passcode) {
        res.status(400).json({ error: "Masukkan passcode admin." });
        return;
      }

      const envPass = process.env.ADMIN_PASSCODE?.trim();
      let valid = false;

      if (envPass) {
        const a = Buffer.from(passcode);
        const b = Buffer.from(envPass);
        valid = a.length === b.length && crypto.timingSafeEqual(a, b);
      } else {
        const db = getDb();
        const existing = await db.execute({
          sql: "SELECT value FROM app_settings WHERE key = 'admin_passcode_hash'",
          args: [],
        });
        if (existing.rows[0]) {
          valid = verifyPassword(passcode, String(existing.rows[0].value));
        }
      }

      if (!valid) {
        res.status(401).json({ error: "Passcode admin tidak sesuai." });
        return;
      }

      const token = signToken({
        userId: 0,
        email: "admin@pangkep.local",
        name: "Admin ExplorePangkep",
        role: "admin",
      });

      res.json({ token });
    } catch (err) {
      logServerError("Admin login error:", err);
      res.status(500).json({ error: "Gagal masuk sebagai admin." });
    }
  });

  // Public UMKM catalog (approved stores & their products)
  app.get("/api/umkm", async (_req, res) => {
    try {
      const db = getDb();
      const profiles = await db.execute(
        "SELECT * FROM umkm_profiles WHERE status = 'approved' ORDER BY business_name ASC"
      );
      const stores = [];
      for (const row of profiles.rows) {
        const profile = mapUmkmProfile(row as Record<string, unknown>);
        if (!profile) continue;
        stores.push({ ...profile, products: await getProductsForStore(profile.id) });
      }
      res.json({ stores });
    } catch (err) {
      logServerError("UMKM list error:", err);
      res.status(500).json({ error: "Gagal memuat direktori UMKM." });
    }
  });

  app.get("/api/umkm/place/:placeId", async (req, res) => {
    try {
      const placeId = Number(req.params.placeId);
      const db = getDb();
      const found = await db.execute({
        sql: "SELECT * FROM umkm_profiles WHERE place_id = ? AND status = 'approved' ORDER BY id ASC LIMIT 1",
        args: [placeId],
      });
      const profile = mapUmkmProfile(found.rows[0] as Record<string, unknown> | undefined);
      if (!profile) {
        res.json({ store: null });
        return;
      }
      res.json({ store: { ...profile, products: await getProductsForStore(profile.id) } });
    } catch (err) {
      logServerError("UMKM store error:", err);
      res.status(500).json({ error: "Gagal memuat data toko UMKM." });
    }
  });

  // Mitra UMKM product management
  // Rute "/mine" harus dideklarasikan sebelum "/:id" agar tidak tertangkap sebagai id.
  app.get("/api/umkm/mine", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const profile = await getUmkmProfileForUser(req.auth!.userId);
      if (!profile) {
        res.json({ store: null, products: [] });
        return;
      }
      res.json({ store: profile, products: await getProductsForStore(profile.id) });
    } catch (err) {
      logServerError("My UMKM error:", err);
      res.status(500).json({ error: "Gagal memuat data toko Anda." });
    }
  });

  app.get("/api/umkm/:id", async (req, res) => {
    try {
      const id = Number(req.params.id);
      const db = getDb();
      const found = await db.execute({
        sql: "SELECT * FROM umkm_profiles WHERE id = ?",
        args: [id],
      });
      const profile = mapUmkmProfile(found.rows[0] as Record<string, unknown> | undefined);
      if (!profile) {
        res.status(404).json({ error: "Toko UMKM tidak ditemukan." });
        return;
      }
      const products = await getProductsForStore(id);
      res.json({ store: { ...profile, products } });
    } catch (err) {
      logServerError("UMKM detail error:", err);
      res.status(500).json({ error: "Gagal memuat detail toko UMKM." });
    }
  });

  // Mitra UMKM dapat mengubah profil tokonya sendiri (termasuk nomor WhatsApp)
  app.put("/api/umkm/mine", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const profile = await getUmkmProfileForUser(req.auth!.userId);
      if (!profile) {
        res.status(403).json({ error: "Akun ini tidak terdaftar sebagai mitra UMKM." });
        return;
      }
      const b = req.body ?? {};

      const ownerName = typeof b.ownerName === "string" && b.ownerName.trim() ? b.ownerName.trim().slice(0, 80) : profile.owner_name;
      const businessName = typeof b.businessName === "string" && b.businessName.trim() ? b.businessName.trim().slice(0, 120) : profile.business_name;
      const category = typeof b.category === "string" && b.category.trim() ? b.category.trim().slice(0, 40) : profile.category;
      const region = typeof b.region === "string" && b.region.trim() ? b.region.trim().slice(0, 60) : profile.region;
      const village =
        b.village !== undefined
          ? typeof b.village === "string" && b.village.trim()
            ? b.village.trim().slice(0, 80)
            : null
          : profile.village ?? null;

      if (ownerName.length < 2) {
        res.status(400).json({ error: "Nama pemilik minimal 2 karakter." });
        return;
      }
      if (businessName.length < 2) {
        res.status(400).json({ error: "Nama usaha/toko minimal 2 karakter." });
        return;
      }
      if (region.length < 2) {
        res.status(400).json({ error: "Kecamatan di Pangkep wajib dipilih." });
        return;
      }

      const waNumber = b.whatsapp !== undefined ? normalizeWhatsapp(b.whatsapp) : profile.whatsapp;
      if (!isValidWhatsapp(waNumber)) {
        res.status(400).json({ error: "Nomor WhatsApp toko tidak valid (10-15 digit, format 08xxx/628xxx)." });
        return;
      }

      const currentPayment = profile.payment_method === "qris" ? "qris" : "bayar_nanti";
      const paymentMethod =
        b.paymentMethod === "qris" || b.paymentMethod === "bayar_nanti" ? b.paymentMethod : currentPayment;
      let qrisImageUrl =
        b.qrisImageUrl !== undefined
          ? typeof b.qrisImageUrl === "string" && b.qrisImageUrl.trim()
            ? b.qrisImageUrl.trim()
            : null
          : profile.qris_image_url ?? null;
      if (qrisImageUrl && !isSafeImageUrl(qrisImageUrl)) {
        res.status(400).json({ error: "URL gambar QRIS tidak valid." });
        return;
      }
      if (paymentMethod === "qris" && !qrisImageUrl) {
        res.status(400).json({ error: "Upload foto QRIS atau pilih Belum Punya QRIS." });
        return;
      }
      if (paymentMethod !== "qris") qrisImageUrl = null;

      const db = getDb();
      await db.execute({
        sql: `UPDATE umkm_profiles SET
          owner_name = ?, business_name = ?, category = ?, region = ?, village = ?,
          whatsapp = ?, payment_method = ?, qris_image_url = ?
          WHERE id = ? AND user_id = ?`,
        args: [
          ownerName,
          businessName,
          category,
          region,
          village,
          waNumber,
          paymentMethod,
          qrisImageUrl,
          profile.id,
          req.auth!.userId,
        ],
      });
      const updated = await getUmkmProfileForUser(req.auth!.userId);
      res.json({ message: "Profil toko berhasil diperbarui.", store: updated });
    } catch (err) {
      logServerError("Update my UMKM error:", err);
      res.status(500).json({ error: "Gagal memperbarui profil toko." });
    }
  });

  app.post("/api/umkm/products", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const profile = await getUmkmProfileForUser(req.auth!.userId);
      if (!profile) {
        res.status(403).json({ error: "Akun ini tidak terdaftar sebagai mitra UMKM." });
        return;
      }
      if (profile.status !== "approved") {
        res.status(403).json({ error: "Toko menunggu persetujuan admin sebelum bisa memajang produk." });
        return;
      }
      const { name, price, unit, description, imageUrl, isAvailable } = req.body ?? {};
      if (typeof name !== "string" || name.trim().length < 2) {
        res.status(400).json({ error: "Nama produk minimal 2 karakter." });
        return;
      }
      const numPrice = Number(price);
      if (!Number.isFinite(numPrice) || numPrice < 0) {
        res.status(400).json({ error: "Harga produk tidak valid." });
        return;
      }

      const db = getDb();
      await db.execute({
        sql: "INSERT INTO products (umkm_id, name, price, unit, description, image_url, is_available) VALUES (?, ?, ?, ?, ?, ?, ?)",
        args: [
          profile.id,
          name.trim().slice(0, 120),
          Math.round(numPrice),
          String(unit || "porsi").trim().slice(0, 30),
          String(description || "").trim().slice(0, 400),
          String(imageUrl || "").trim() || null,
          isAvailable === false || isAvailable === 0 ? 0 : 1,
        ],
      });
      res.status(201).json({ message: "Produk berhasil ditambahkan.", products: await getProductsForStore(profile.id) });
    } catch (err) {
      logServerError("Create product error:", err);
      res.status(500).json({ error: "Gagal menambah produk." });
    }
  });

  app.put("/api/umkm/products/:id", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const profile = await getUmkmProfileForUser(req.auth!.userId);
      if (!profile) {
        res.status(403).json({ error: "Akun ini tidak terdaftar sebagai mitra UMKM." });
        return;
      }
      const productId = Number(req.params.id);
      const db = getDb();
      const own = await db.execute({
        sql: "SELECT id FROM products WHERE id = ? AND umkm_id = ?",
        args: [productId, profile.id],
      });
      if (own.rows.length === 0) {
        res.status(404).json({ error: "Produk tidak ditemukan di toko Anda." });
        return;
      }

      const { name, price, unit, description, imageUrl, isAvailable } = req.body ?? {};
      const numPrice = price === undefined ? null : Number(price);
      if (numPrice !== null && (!Number.isFinite(numPrice) || numPrice < 0)) {
        res.status(400).json({ error: "Harga produk tidak valid." });
        return;
      }

      await db.execute({
        sql: `UPDATE products SET
          name = COALESCE(?, name),
          price = COALESCE(?, price),
          unit = COALESCE(?, unit),
          description = COALESCE(?, description),
          image_url = COALESCE(?, image_url),
          is_available = COALESCE(?, is_available)
          WHERE id = ? AND umkm_id = ?`,
        args: [
          typeof name === "string" && name.trim().length >= 2 ? name.trim().slice(0, 120) : null,
          numPrice === null ? null : Math.round(numPrice),
          typeof unit === "string" && unit.trim() ? unit.trim().slice(0, 30) : null,
          typeof description === "string" ? description.trim().slice(0, 400) : null,
          typeof imageUrl === "string" && imageUrl.trim() ? imageUrl.trim() : null,
          isAvailable === undefined ? null : isAvailable ? 1 : 0,
          productId,
          profile.id,
        ],
      });
      res.json({ message: "Produk diperbarui.", products: await getProductsForStore(profile.id) });
    } catch (err) {
      logServerError("Update product error:", err);
      res.status(500).json({ error: "Gagal memperbarui produk." });
    }
  });

  app.delete("/api/umkm/products/:id", requireAuth, async (req: AuthedRequest, res) => {
    try {
      const profile = await getUmkmProfileForUser(req.auth!.userId);
      if (!profile) {
        res.status(403).json({ error: "Akun ini tidak terdaftar sebagai mitra UMKM." });
        return;
      }
      const productId = Number(req.params.id);
      const db = getDb();
      await db.execute({
        sql: "DELETE FROM products WHERE id = ? AND umkm_id = ?",
        args: [productId, profile.id],
      });
      res.json({ message: "Produk dihapus.", products: await getProductsForStore(profile.id) });
    } catch (err) {
      logServerError("Delete product error:", err);
      res.status(500).json({ error: "Gagal menghapus produk." });
    }
  });

  // Admin CRUD jadwal kapal kepulauan
  app.get("/api/admin/ship-schedules", requireAdmin, async (_req, res) => {
    try {
      const db = getDb();
      const rows = await db.execute(
        `SELECT * FROM ship_schedules
         ORDER BY CASE category WHEN 'pemkab' THEN 0 WHEN 'wisata' THEN 1 ELSE 2 END, sort_order ASC, id ASC`
      );
      res.json({
        schedules: rows.rows.map((r) => mapShipScheduleRow(r as Record<string, unknown>)),
      });
    } catch (err) {
      console.error("Admin ship schedules list error:", err);
      res.status(500).json({ error: "Gagal memuat daftar jadwal kapal." });
    }
  });

  app.post("/api/admin/ship-schedules", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const category = cleanShipText(b.category, 20, "pemkab");
      if (!(SHIP_SCHEDULE_CATEGORIES as readonly string[]).includes(category)) {
        res.status(400).json({ error: "Kategori jadwal kapal tidak valid." });
        return;
      }
      const routeName = cleanShipText(b.routeName, 180);
      if (routeName.length < 2) {
        res.status(400).json({ error: "Nama rute kapal minimal 2 karakter." });
        return;
      }
      const statusRaw = cleanShipText(b.status, 30, "operasional");
      const status = (SHIP_SCHEDULE_STATUSES as readonly string[]).includes(statusRaw)
        ? statusRaw
        : "operasional";
      const sortOrder = Number.isFinite(Number(b.sortOrder)) ? Math.round(Number(b.sortOrder)) : 0;

      const db = getDb();
      const slug = sanitizeSlug(routeName);
      await db.execute({
        sql: `INSERT INTO ship_schedules
          (slug, category, route_name, vessel, origin, destination, departure_time, return_time, duration, operating_days, status, status_note, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          slug,
          category,
          routeName,
          cleanShipText(b.vessel, 120),
          cleanShipText(b.origin, 140),
          cleanShipText(b.destination, 220),
          cleanShipText(b.departureTime, 120),
          cleanShipText(b.returnTime, 120),
          cleanShipText(b.duration, 80),
          cleanShipText(b.operatingDays, 120),
          status,
          cleanShipText(b.statusNote, 400),
          sortOrder,
        ],
      });
      res.status(201).json({ message: "Jadwal kapal berhasil ditambahkan." });
    } catch (err) {
      console.error("Admin create ship schedule error:", err);
      res.status(500).json({ error: "Gagal menambahkan jadwal kapal." });
    }
  });

  app.put("/api/admin/ship-schedules/:id", requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const db = getDb();
      const found = await db.execute({
        sql: "SELECT * FROM ship_schedules WHERE id = ?",
        args: [id],
      });
      const existingRow = found.rows[0] as Record<string, unknown> | undefined;
      if (!existingRow) {
        res.status(404).json({ error: "Jadwal kapal tidak ditemukan." });
        return;
      }
      const current = mapShipScheduleRow(existingRow);
      const b = req.body ?? {};

      const category =
        b.category === undefined ? current.category : cleanShipText(b.category, 20, current.category);
      if (!(SHIP_SCHEDULE_CATEGORIES as readonly string[]).includes(category)) {
        res.status(400).json({ error: "Kategori jadwal kapal tidak valid." });
        return;
      }
      const routeName =
        b.routeName === undefined ? current.route_name : cleanShipText(b.routeName, 180, current.route_name);
      if (routeName.length < 2) {
        res.status(400).json({ error: "Nama rute kapal minimal 2 karakter." });
        return;
      }
      const statusCandidate =
        b.status === undefined ? current.status : cleanShipText(b.status, 30, current.status);
      const status = (SHIP_SCHEDULE_STATUSES as readonly string[]).includes(statusCandidate)
        ? statusCandidate
        : current.status;
      const sortOrder =
        b.sortOrder === undefined || b.sortOrder === null || !Number.isFinite(Number(b.sortOrder))
          ? current.sort_order
          : Math.round(Number(b.sortOrder));

      await db.execute({
        sql: `UPDATE ship_schedules SET
          category = ?,
          route_name = ?,
          vessel = ?,
          origin = ?,
          destination = ?,
          departure_time = ?,
          return_time = ?,
          duration = ?,
          operating_days = ?,
          status = ?,
          status_note = ?,
          sort_order = ?,
          updated_at = datetime('now')
          WHERE id = ?`,
        args: [
          category,
          routeName,
          b.vessel === undefined ? current.vessel : cleanShipText(b.vessel, 120, current.vessel),
          b.origin === undefined ? current.origin : cleanShipText(b.origin, 140, current.origin),
          b.destination === undefined
            ? current.destination
            : cleanShipText(b.destination, 220, current.destination),
          b.departureTime === undefined
            ? current.departure_time
            : cleanShipText(b.departureTime, 120, current.departure_time),
          b.returnTime === undefined
            ? current.return_time
            : cleanShipText(b.returnTime, 120, current.return_time),
          b.duration === undefined ? current.duration : cleanShipText(b.duration, 80, current.duration),
          b.operatingDays === undefined
            ? current.operating_days
            : cleanShipText(b.operatingDays, 120, current.operating_days),
          status,
          b.statusNote === undefined
            ? current.status_note
            : cleanShipText(b.statusNote, 400, current.status_note),
          sortOrder,
          id,
        ],
      });
      res.json({ message: "Jadwal kapal berhasil diperbarui." });
    } catch (err) {
      console.error("Admin update ship schedule error:", err);
      res.status(500).json({ error: "Gagal memperbarui jadwal kapal." });
    }
  });

  app.delete("/api/admin/ship-schedules/:id", requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const db = getDb();
      await db.execute({ sql: "DELETE FROM ship_schedules WHERE id = ?", args: [id] });
      res.json({ message: "Jadwal kapal dihapus." });
    } catch (err) {
      console.error("Admin delete ship schedule error:", err);
      res.status(500).json({ error: "Gagal menghapus jadwal kapal." });
    }
  });

  // Admin account list (role admin login)
  app.get("/api/admin/users", requireAdmin, async (_req, res) => {
    try {
      const db = getDb();
      const rows = await db.execute(
        `SELECT u.id, u.name, u.email, u.role, u.phone, u.created_at,
          p.business_name, p.status AS umkm_status
         FROM users u
         LEFT JOIN umkm_profiles p ON p.user_id = u.id
         ORDER BY u.id DESC`
      );
      res.json({
        users: rows.rows.map((r) => {
          const row = r as Record<string, unknown>;
          return {
            id: Number(row.id),
            name: String(row.name ?? ""),
            email: String(row.email ?? ""),
            role: normalizeRole(row.role),
            phone: row.phone == null ? null : String(row.phone),
            business_name: row.business_name == null ? null : String(row.business_name),
            umkm_status: row.umkm_status == null ? null : String(row.umkm_status),
            created_at: String(row.created_at ?? ""),
          };
        }),
      });
    } catch (err) {
      logServerError("Admin users error:", err);
      res.status(500).json({ error: "Gagal memuat daftar pengguna." });
    }
  });

  // Tambah akun admin baru (khusus admin yang sudah masuk)
  app.post("/api/admin/admins", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const name = typeof b.name === "string" ? b.name.trim() : "";
      const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
      const password = typeof b.password === "string" ? b.password : "";
      const phone = b.phone ? normalizeWhatsapp(b.phone) : "";

      if (name.length < 2) {
        res.status(400).json({ error: "Nama admin minimal 2 karakter." });
        return;
      }
      if (!email || !email.includes("@") || email.length > 120) {
        res.status(400).json({ error: "Format email admin tidak valid." });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: "Kata sandi admin minimal 8 karakter." });
        return;
      }
      if (phone && !isValidWhatsapp(phone)) {
        res.status(400).json({ error: "Nomor WhatsApp admin tidak valid (10-15 digit, format 08xxx/628xxx)." });
        return;
      }

      const db = getDb();
      const existing = await db.execute({
        sql: "SELECT id FROM users WHERE email = ?",
        args: [email],
      });
      if (existing.rows.length > 0) {
        res.status(409).json({ error: "Email sudah terdaftar. Gunakan email lain." });
        return;
      }

      const inserted = await db.execute({
        sql: "INSERT INTO users (name, email, password_hash, role, phone, preferences_json) VALUES (?, ?, ?, 'admin', ?, ?)",
        args: [name.slice(0, 80), email, hashPassword(password), phone || null, JSON.stringify(["alam", "kuliner"])],
      });
      res.status(201).json({
        message: `Akun admin ${email} berhasil ditambahkan.`,
        admin: {
          id: Number(inserted.lastInsertRowid),
          name: name.slice(0, 80),
          email,
          role: "admin",
          phone: phone || null,
        },
      });
    } catch (err) {
      logServerError("Admin create admin error:", err);
      res.status(500).json({ error: "Gagal menambahkan akun admin." });
    }
  });

  // Admin UMKM verification
  app.get("/api/admin/umkm", requireAdmin, async (_req, res) => {
    try {
      const db = getDb();
      const rows = await db.execute(
        `SELECT u.*, us.email AS owner_email, us.name AS owner_account_name,
          (SELECT COUNT(*) FROM products p WHERE p.umkm_id = u.id) AS product_count
         FROM umkm_profiles u
         LEFT JOIN users us ON us.id = u.user_id
         ORDER BY CASE u.status WHEN 'pending' THEN 0 ELSE 1 END, u.id DESC`
      );
      res.json({
        partners: rows.rows.map((r) => {
          const row = r as Record<string, unknown>;
          return {
            ...mapUmkmProfile(row),
            owner_email: String(row.owner_email ?? ""),
            product_count: Number(row.product_count ?? 0),
          };
        }),
      });
    } catch (err) {
      logServerError("Admin UMKM list error:", err);
      res.status(500).json({ error: "Gagal memuat daftar mitra UMKM." });
    }
  });

  app.patch("/api/admin/umkm/:id", requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const status = String(req.body?.status || "");
      if (!["approved", "pending", "inactive"].includes(status)) {
        res.status(400).json({ error: "Status toko tidak valid." });
        return;
      }
      const db = getDb();
      await db.execute({
        sql: "UPDATE umkm_profiles SET status = ? WHERE id = ?",
        args: [status, id],
      });
      res.json({ message: `Status toko diubah menjadi ${status}.` });
    } catch (err) {
      logServerError("Admin UMKM update error:", err);
      res.status(500).json({ error: "Gagal mengubah status toko." });
    }
  });

  // Protected Admin Routes
  app.get("/api/admin/overview", requireAdmin, async (_req, res) => {
    try {
      const db = getDb();
      const [places, usersRes, contribsRes, reviewsRes, itinRes, eventsRes] = await Promise.all([
        getPlacesWithRatings({ includePending: true }),
        db.execute("SELECT id, name, email, role, created_at FROM users ORDER BY id DESC"),
        db.execute("SELECT * FROM contributions ORDER BY id DESC"),
        db.execute(
          `SELECT r.*, p.name AS place_name
           FROM reviews r
           LEFT JOIN places p ON p.id = r.place_id
           ORDER BY r.id DESC`
        ),
        db.execute("SELECT COUNT(*) as cnt FROM itineraries"),
        db.execute("SELECT * FROM events ORDER BY id ASC"),
      ]);

      const totalViews = places.reduce((sum, p) => sum + p.view_count, 0);
      const events = eventsRes.rows.map((r) => mapEventRow(r as Record<string, unknown>));

      res.json({
        stats: {
          destinations: places.filter((p) => p.kind === "destination").length,
          culinary: places.filter((p) => p.kind === "culinary").length,
          umkm: places.filter((p) => p.kind === "umkm").length,
          eventsCount: events.length,
          users: usersRes.rows.length,
          pendingContributions: contribsRes.rows.filter((c) => c.status === "pending").length,
          pendingReviews: reviewsRes.rows.filter((r) => r.status === "pending").length,
          itinerariesSaved: Number(itinRes.rows[0]?.cnt ?? 0),
          totalViews,
        },
        places,
        events,
        users: usersRes.rows,
        contributions: contribsRes.rows,
        reviews: reviewsRes.rows,
      });
    } catch (err) {
      logServerError("Admin overview error:", err);
      res.status(500).json({ error: "Gagal memuat ringkasan admin." });
    }
  });

  app.post("/api/admin/places", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      if (!b.name || !b.kind || !b.categorySlug || !b.region) {
        res.status(400).json({ error: "Nama, jenis, kategori, dan wilayah wajib diisi." });
        return;
      }
      if (b.imageUrl && !isSafeImageUrl(String(b.imageUrl))) {
        res.status(400).json({ error: "URL gambar tidak valid." });
        return;
      }
      const db = getDb();
      const slug = sanitizeSlug(String(b.name));
      const defaultImg =
        b.kind === "culinary"
          ? "/src/assets/images/pangkep_kuliner_sop_saudara_1797221897812.jpg"
          : b.kind === "umkm"
            ? "/src/assets/images/pangkep_umkm_dange_craft_1797221896093.jpg"
            : "/src/assets/images/rammang_rammang_hero_1797221897340.jpg";

      const img = b.imageUrl ? String(b.imageUrl).trim() : defaultImg;

      await db.execute({
        sql: `INSERT INTO places (
          slug, kind, category_slug, category_label, name, region, address,
          lat, lng, image_url, gallery_json, summary, description,
          opening_hours, hours_verified, ticket_info, ticket_verified,
          price_range, estimated_cost_idr, visit_duration_min,
          facilities_json, accessibility, tips, menu_or_products_json,
          contact_info, interests_json, is_popular, is_local_gem, is_demo, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved')`,
        args: [
          slug,
          String(b.kind),
          String(b.categorySlug),
          String(b.categoryLabel || b.categorySlug),
          String(b.name).trim(),
          String(b.region).trim(),
          String(b.address || `${b.region}, Kabupaten Pangkep`),
          Number(b.lat) || -4.8372,
          Number(b.lng) || 119.5528,
          img,
          JSON.stringify([img]),
          String(b.summary || b.description || "").slice(0, 220),
          String(b.description || b.summary || ""),
          b.openingHours ? String(b.openingHours) : null,
          b.hoursVerified ? 1 : 0,
          b.ticketInfo ? String(b.ticketInfo) : null,
          b.ticketVerified ? 1 : 0,
          b.priceRange ? String(b.priceRange) : null,
          Number(b.estimatedCostIdr) || 0,
          Number(b.visitDurationMin) || 90,
          JSON.stringify(Array.isArray(b.facilities) ? b.facilities : []),
          b.accessibility ? String(b.accessibility) : null,
          b.tips ? String(b.tips) : null,
          JSON.stringify(Array.isArray(b.menuOrProducts) ? b.menuOrProducts : []),
          b.contactInfo ? String(b.contactInfo) : null,
          JSON.stringify(Array.isArray(b.interests) ? b.interests : [b.kind === "culinary" ? "kuliner" : "alam"]),
          b.isPopular ? 1 : 0,
          b.isLocalGem ? 1 : 0,
          b.isDemo === false ? 0 : 1,
        ],
      });

      res.status(201).json({ message: "Tempat berhasil ditambahkan." });
    } catch (err) {
      logServerError("Admin create place error:", err);
      res.status(500).json({ error: "Gagal menambahkan data tempat." });
    }
  });

  app.put("/api/admin/places/:id", requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const b = req.body ?? {};
      if (b.imageUrl && !isSafeImageUrl(String(b.imageUrl))) {
        res.status(400).json({ error: "URL gambar tidak valid." });
        return;
      }
      const db = getDb();
      await db.execute({
        sql: `UPDATE places SET
          name = COALESCE(?, name),
          region = COALESCE(?, region),
          address = COALESCE(?, address),
          summary = COALESCE(?, summary),
          description = COALESCE(?, description),
          opening_hours = ?,
          hours_verified = ?,
          ticket_info = ?,
          ticket_verified = ?,
          price_range = ?,
          estimated_cost_idr = COALESCE(?, estimated_cost_idr),
          tips = ?,
          accessibility = ?,
          menu_or_products_json = COALESCE(?, menu_or_products_json),
          contact_info = ?,
          image_url = COALESCE(?, image_url),
          is_popular = COALESCE(?, is_popular),
          is_local_gem = COALESCE(?, is_local_gem),
          status = COALESCE(?, status)
        WHERE id = ?`,
        args: [
          b.name ?? null,
          b.region ?? null,
          b.address ?? null,
          b.summary ?? null,
          b.description ?? null,
          b.openingHours ?? null,
          b.hoursVerified ? 1 : 0,
          b.ticketInfo ?? null,
          b.ticketVerified ? 1 : 0,
          b.priceRange ?? null,
          b.estimatedCostIdr !== undefined ? Number(b.estimatedCostIdr) : null,
          b.tips !== undefined ? (b.tips ? String(b.tips) : null) : null,
          b.accessibility !== undefined ? (b.accessibility ? String(b.accessibility) : null) : null,
          b.menuOrProducts !== undefined ? JSON.stringify(Array.isArray(b.menuOrProducts) ? b.menuOrProducts : []) : null,
          b.contactInfo !== undefined ? (b.contactInfo ? String(b.contactInfo) : null) : null,
          b.imageUrl ?? null,
          b.isPopular !== undefined ? (b.isPopular ? 1 : 0) : null,
          b.isLocalGem !== undefined ? (b.isLocalGem ? 1 : 0) : null,
          b.status ?? null,
          id,
        ],
      });
      res.json({ message: "Informasi tempat diperbarui." });
    } catch (err) {
      logServerError("Admin update place error:", err);
      res.status(500).json({ error: "Gagal memperbarui tempat." });
    }
  });

  app.delete("/api/admin/places/:id", requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const db = getDb();
      await db.execute({ sql: "DELETE FROM places WHERE id = ?", args: [id] });
      res.json({ message: "Data tempat dihapus." });
    } catch (err) {
      logServerError("Admin delete place error:", err);
      res.status(500).json({ error: "Gagal menghapus data tempat." });
    }
  });

  app.patch("/api/admin/contributions/:id", requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { status, adminNote } = req.body ?? {};
      if (!["approved", "rejected"].includes(status)) {
        res.status(400).json({ error: "Status moderasi tidak valid." });
        return;
      }
      const db = getDb();
      const found = await db.execute({
        sql: "SELECT * FROM contributions WHERE id = ?",
        args: [id],
      });
      const c = found.rows[0];
      if (!c) {
        res.status(404).json({ error: "Kontribusi tidak ditemukan." });
        return;
      }

      await db.execute({
        sql: "UPDATE contributions SET status = ?, admin_note = ? WHERE id = ?",
        args: [status, adminNote ? String(adminNote) : null, id],
      });

      // When approved and it's a new destination or UMKM, publish into places table
      if (status === "approved" && (c.contribution_type === "destination" || c.contribution_type === "umkm")) {
        const kind = c.contribution_type === "umkm" ? "umkm" : "destination";
        const catSlug = kind === "umkm" ? "produk-umkm" : "wisata-alam";
        const defaultImg =
          kind === "umkm"
            ? "/src/assets/images/pangkep_umkm_dange_craft_1797221896093.jpg"
            : "/src/assets/images/rammang_rammang_hero_1797221897340.jpg";
        const img = c.photo_url ? String(c.photo_url) : defaultImg;
        const publishedAddress = c.address
          ? String(c.address)
          : c.village
            ? `${c.village}, Kec. ${c.region}, Kabupaten Pangkep`
            : `${c.region}, Kabupaten Pangkep`;
        const paymentNote =
          c.payment_method === "qris" ? "Pembayaran: QRIS" : "Pembayaran: Bayar Nanti/COD";
        const publishedContact = c.contact_info
          ? `${String(c.contact_info)} · ${paymentNote}`
          : paymentNote;

        await db.execute({
          sql: `INSERT INTO places (
            slug, kind, category_slug, category_label, name, region, address,
            lat, lng, image_url, gallery_json, summary, description,
            contact_info, interests_json, is_local_gem, is_demo, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, -4.8372, 119.5528, ?, ?, ?, ?, ?, ?, 1, 0, 'approved')`,
          args: [
            sanitizeSlug(String(c.title)),
            kind,
            catSlug,
            String(c.category_label),
            String(c.title),
            String(c.region),
            publishedAddress,
            img,
            JSON.stringify([img]),
            String(c.description).slice(0, 180),
            String(c.description),
            publishedContact,
            JSON.stringify([kind === "umkm" ? "umkm" : "alam"]),
          ],
        });
      }

      res.json({ message: `Kontribusi ${status === "approved" ? "disetujui" : "ditolak"}.` });
    } catch (err) {
      logServerError("Admin moderate contribution error:", err);
      res.status(500).json({ error: "Gagal memproses kontribusi." });
    }
  });

  app.patch("/api/admin/reviews/:id", requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { status } = req.body ?? {};
      if (!["approved", "rejected"].includes(status)) {
        res.status(400).json({ error: "Status ulasan tidak valid." });
        return;
      }
      const db = getDb();
      await db.execute({
        sql: "UPDATE reviews SET status = ? WHERE id = ?",
        args: [status, id],
      });
      res.json({ message: `Ulasan ${status === "approved" ? "ditampilkan" : "ditolak"}.` });
    } catch (err) {
      logServerError("Admin moderate review error:", err);
      res.status(500).json({ error: "Gagal memoderasi ulasan." });
    }
  });

  app.post("/api/admin/categories", requireAdmin, async (req, res) => {
    try {
      const { name, groupType, description } = req.body ?? {};
      if (!name || !groupType) {
        res.status(400).json({ error: "Nama dan grup kategori wajib diisi." });
        return;
      }
      const db = getDb();
      const slug = sanitizeSlug(String(name));
      await db.execute({
        sql: "INSERT INTO categories (slug, name, group_type, description) VALUES (?, ?, ?, ?)",
        args: [slug, String(name).trim(), String(groupType), String(description || "")],
      });
      res.status(201).json({ message: "Kategori ditambahkan." });
    } catch (err) {
      logServerError("Admin create category error:", err);
      res.status(500).json({ error: "Gagal menambah kategori." });
    }
  });

  app.post("/api/admin/events", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      if (!b.title || !b.eventDate || !b.location) {
        res.status(400).json({ error: "Judul, jadwal, dan lokasi event wajib diisi." });
        return;
      }
      if (b.imageUrl && !isSafeImageUrl(String(b.imageUrl))) {
        res.status(400).json({ error: "URL gambar event tidak valid." });
        return;
      }
      const db = getDb();
      const slug = sanitizeSlug(String(b.title));
      const img = b.imageUrl
        ? String(b.imageUrl).trim()
        : "/src/assets/images/pangkep_geopark_heritage_1797221896664.jpg";

      await db.execute({
        sql: `INSERT INTO events (slug, title, category, event_date, start_date, end_date, event_time, location, region, image_url, description, is_demo)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          slug,
          String(b.title).trim().slice(0, 140),
          String(b.category || "Festival & Budaya").trim(),
          String(b.eventDate || b.startDate || "").trim(),
          b.startDate ? String(b.startDate).trim().slice(0, 20) : null,
          b.endDate ? String(b.endDate).trim().slice(0, 20) : null,
          b.eventTime ? String(b.eventTime).trim().slice(0, 60) : null,
          String(b.location).trim(),
          String(b.region || "Pangkajene").trim(),
          img,
          String(b.description || "").trim(),
          b.isDemo === false ? 0 : 1,
        ],
      });
      res.status(201).json({ message: "Event berhasil ditambahkan." });
    } catch (err) {
      logServerError("Admin create event error:", err);
      res.status(500).json({ error: "Gagal menambahkan event." });
    }
  });

  app.put("/api/admin/events/:id", requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const b = req.body ?? {};
      if (b.imageUrl && !isSafeImageUrl(String(b.imageUrl))) {
        res.status(400).json({ error: "URL gambar event tidak valid." });
        return;
      }
      const db = getDb();
      await db.execute({
        sql: `UPDATE events SET
          title = COALESCE(?, title),
          category = COALESCE(?, category),
          event_date = COALESCE(?, event_date),
          start_date = ?,
          end_date = ?,
          event_time = ?,
          location = COALESCE(?, location),
          region = COALESCE(?, region),
          image_url = COALESCE(?, image_url),
          description = COALESCE(?, description),
          is_demo = COALESCE(?, is_demo)
        WHERE id = ?`,
        args: [
          b.title ?? null,
          b.category ?? null,
          b.eventDate ?? null,
          b.startDate !== undefined ? (b.startDate ? String(b.startDate) : null) : null,
          b.endDate !== undefined ? (b.endDate ? String(b.endDate) : null) : null,
          b.eventTime !== undefined ? (b.eventTime ? String(b.eventTime) : null) : null,
          b.location ?? null,
          b.region ?? null,
          b.imageUrl ?? null,
          b.description ?? null,
          b.isDemo !== undefined ? (b.isDemo ? 1 : 0) : null,
          id,
        ],
      });
      res.json({ message: "Data event diperbarui." });
    } catch (err) {
      logServerError("Admin update event error:", err);
      res.status(500).json({ error: "Gagal memperbarui event." });
    }
  });


  // ---------- Admin: Site settings (Hero & Banner) ----------
  const SITE_SETTING_KEYS = new Set([
    "site_home_slides",
    "site_maritime_hero_image",
    "site_about_hero_image",
    "site_home_title",
    "site_home_subtitle",
    "site_default_whatsapp",
  ]);

  function cleanSettingValue(key: string, value: unknown): string {
    const raw = String(value ?? "");
    if (key === "site_home_slides") {
      try {
        const arr = JSON.parse(raw);
        if (!Array.isArray(arr)) return "[]";
        const cleaned = arr.slice(0, 8).map((it: Record<string, unknown>) => ({
          id: String(it?.id ?? "").slice(0, 60),
          image: String(it?.image ?? "").slice(0, 2000),
          alt: String(it?.alt ?? "").slice(0, 200),
          eyebrow: String(it?.eyebrow ?? "").slice(0, 120),
          title: String(it?.title ?? "").slice(0, 160),
          description: String(it?.description ?? "").slice(0, 400),
        })).filter((it) => it.image && it.title);
        return JSON.stringify(cleaned);
      } catch {
        return "[]";
      }
    }
    if (key === "site_default_whatsapp") return normalizeWhatsapp(raw);
    return raw.slice(0, 4000);
  }

  app.get("/api/admin/site-settings", requireAdmin, async (_req, res) => {
    try {
      const db = getDb();
      const rows = await db.execute(
        "SELECT key, value FROM app_settings WHERE key LIKE 'site_%'"
      );
      const settings: Record<string, string> = {};
      for (const r of rows.rows) settings[String(r.key)] = String(r.value ?? "");
      res.json({ settings });
    } catch (err) {
      logServerError("Admin site settings error:", err);
      res.status(500).json({ error: "Gagal memuat pengaturan hero & banner." });
    }
  });

  app.put("/api/admin/site-settings", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const settings = (typeof b.settings === "object" && b.settings) ? b.settings as Record<string, unknown> : {};
      const entries = Object.entries(settings).filter(([k]) => SITE_SETTING_KEYS.has(k));
      if (entries.length === 0) {
        res.status(400).json({ error: "Tidak ada pengaturan yang valid untuk disimpan." });
        return;
      }
      for (const [key, value] of entries) {
        if (key === "site_default_whatsapp") {
          const cleanedWa = cleanSettingValue(key, value);
          if (cleanedWa && !isValidWhatsapp(cleanedWa)) {
            res.status(400).json({ error: "Nomor WhatsApp Default / Demo tidak valid (10-15 digit, format 08xxx/628xxx)." });
            return;
          }
        }
      }
      for (const [key, value] of entries) {
        const cleaned = cleanSettingValue(key, value);
        if ((key.endsWith("_image") || key === "site_home_slides") && cleaned && !isSafeImageUrl(cleaned.startsWith("[") ? JSON.parse(cleaned)[0]?.image : cleaned)) {
          res.status(400).json({ error: "URL gambar pada pengaturan tidak valid." });
          return;
        }
        const db = getDb();
        await db.execute({
          sql: "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
          args: [key, cleaned],
        });
      }
      res.json({ message: "Pengaturan hero & banner disimpan." });
    } catch (err) {
      logServerError("Admin save site settings error:", err);
      res.status(500).json({ error: "Gagal menyimpan pengaturan hero & banner." });
    }
  });

  // ---------- Admin: District overrides (hasil bumi & foto kecamatan) ----------
  app.get("/api/admin/district-overrides", requireAdmin, async (_req, res) => {
    try {
      const db = getDb();
      const row = await db.execute(
        "SELECT value FROM app_settings WHERE key = 'site_district_overrides'"
      );
      res.json({ overrides: row.rows[0]?.value ? JSON.parse(String(row.rows[0].value)) : {} });
    } catch (err) {
      logServerError("Admin district overrides error:", err);
      res.status(500).json({ error: "Gagal memuat data kecamatan." });
    }
  });

  app.put("/api/admin/district-overrides", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const overrides = (typeof b.overrides === "object" && b.overrides) ? b.overrides as Record<string, unknown> : {};
      const cleaned: Record<string, unknown> = {};
      for (const [code, val] of Object.entries(overrides)) {
        if (!/^73\.10\.\d{2}$/.test(code)) continue;
        const o = (typeof val === "object" && val) ? val as Record<string, unknown> : {};
        const photo = String(o.photo ?? "").slice(0, 2000);
        if (photo && !isSafeImageUrl(photo)) {
          res.status(400).json({ error: "URL foto kecamatan tidak valid." });
          return;
        }
        cleaned[code] = {
          commodities: Array.isArray(o.commodities) ? (o.commodities as unknown[]).slice(0, 15).map((c) => String(c).slice(0, 120)) : [],
          summary: String(o.summary ?? "").slice(0, 300),
          photo,
          photoAlt: String(o.photoAlt ?? "").slice(0, 200),
        };
      }
      const db = getDb();
      await db.execute({
        sql: "INSERT INTO app_settings (key, value) VALUES ('site_district_overrides', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        args: [JSON.stringify(cleaned)],
      });
      res.json({ message: "Data kecamatan disimpan." });
    } catch (err) {
      logServerError("Admin save district overrides error:", err);
      res.status(500).json({ error: "Gagal menyimpan data kecamatan." });
    }
  });

  // ---------- Admin: Stories / Budaya CRUD ----------
  app.get("/api/admin/stories", requireAdmin, async (_req, res) => {
    try {
      const db = getDb();
      const rows = await db.execute("SELECT * FROM stories ORDER BY id DESC");
      res.json({ stories: rows.rows });
    } catch (err) {
      logServerError("Admin stories error:", err);
      res.status(500).json({ error: "Gagal memuat cerita budaya." });
    }
  });

  app.post("/api/admin/stories", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      if (!b.title || !b.content) {
        res.status(400).json({ error: "Judul dan isi cerita wajib diisi." });
        return;
      }
      if (b.imageUrl && !isSafeImageUrl(String(b.imageUrl))) {
        res.status(400).json({ error: "URL gambar tidak valid." });
        return;
      }
      const db = getDb();
      const slug = sanitizeSlug(String(b.title));
      const img = b.imageUrl ? String(b.imageUrl).trim() : "/src/assets/images/pangkep_geopark_heritage_1797221896664.jpg";
      await db.execute({
        sql: `INSERT INTO stories (slug, title, category, read_time, image_url, excerpt, content, author, published_at, region, meaning)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          slug,
          String(b.title).trim().slice(0, 160),
          String(b.category || "Budaya Pangkep").trim().slice(0, 80),
          String(b.readTime || "4 menit baca").trim().slice(0, 40),
          img,
          String(b.excerpt || String(b.content).slice(0, 180)).trim().slice(0, 400),
          String(b.content).trim(),
          String(b.author || "Tim Editorial ExplorePangkep").trim().slice(0, 120),
          String(b.publishedAt || new Date().toISOString().slice(0, 10)).trim().slice(0, 20),
          String(b.region || "").trim().slice(0, 80),
          String(b.meaning || "").trim().slice(0, 2000),
        ],
      });
      res.status(201).json({ message: "Cerita budaya berhasil ditambahkan." });
    } catch (err) {
      logServerError("Admin create story error:", err);
      res.status(500).json({ error: "Gagal menambahkan cerita budaya." });
    }
  });

  app.put("/api/admin/stories/:id", requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const b = req.body ?? {};
      if (b.imageUrl && !isSafeImageUrl(String(b.imageUrl))) {
        res.status(400).json({ error: "URL gambar tidak valid." });
        return;
      }
      const db = getDb();
      await db.execute({
        sql: `UPDATE stories SET
          title = COALESCE(?, title),
          category = COALESCE(?, category),
          read_time = COALESCE(?, read_time),
          image_url = COALESCE(?, image_url),
          excerpt = COALESCE(?, excerpt),
          content = COALESCE(?, content),
          author = COALESCE(?, author),
          published_at = COALESCE(?, published_at),
          region = ?,
          meaning = ?
        WHERE id = ?`,
        args: [
          b.title ?? null,
          b.category ?? null,
          b.readTime ?? null,
          b.imageUrl ?? null,
          b.excerpt ?? null,
          b.content ?? null,
          b.author ?? null,
          b.publishedAt ?? null,
          b.region !== undefined ? String(b.region) : null,
          b.meaning !== undefined ? String(b.meaning) : null,
          id,
        ],
      });
      res.json({ message: "Cerita budaya diperbarui." });
    } catch (err) {
      logServerError("Admin update story error:", err);
      res.status(500).json({ error: "Gagal memperbarui cerita budaya." });
    }
  });

  app.delete("/api/admin/stories/:id", requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const db = getDb();
      await db.execute({ sql: "DELETE FROM stories WHERE id = ?", args: [id] });
      res.json({ message: "Cerita budaya dihapus." });
    } catch (err) {
      logServerError("Admin delete story error:", err);
      res.status(500).json({ error: "Gagal menghapus cerita budaya." });
    }
  });

  // ---------- Admin: UMKM partners full CRUD ----------
  app.post("/api/admin/umkm", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const wa = normalizeWhatsapp(b.whatsapp);
      if (!b.businessName || !wa) {
        res.status(400).json({ error: "Nama usaha dan nomor WhatsApp wajib diisi." });
        return;
      }
      if (!isValidWhatsapp(wa)) {
        res.status(400).json({ error: "Nomor WhatsApp penjual tidak valid (10-15 digit, format 08xxx/628xxx)." });
        return;
      }
      if (b.qrisImageUrl && !isSafeImageUrl(String(b.qrisImageUrl))) {
        res.status(400).json({ error: "URL gambar QRIS tidak valid." });
        return;
      }
      const db = getDb();
      const email = `admin-umkm-${Date.now()}-${Math.floor(Math.random() * 100000)}@explorepangkep.id`;
      const ownerName = String(b.ownerName || b.businessName).trim().slice(0, 120);
      const userRes = await db.execute({
        sql: "INSERT INTO users (name, email, password_hash, role, phone) VALUES (?, ?, ?, 'umkm', ?)",
        args: [ownerName, email, hashPassword(`admin-${Date.now()}`), wa],
      });
      const userId = Number(userRes.lastInsertRowid);
      const profileRes = await db.execute({
        sql: `INSERT INTO umkm_profiles (user_id, owner_name, business_name, category, region, village, whatsapp, payment_method, qris_image_url, place_id, status)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved')`,
        args: [
          userId,
          ownerName,
          String(b.businessName).trim().slice(0, 160),
          String(b.category || "Produk UMKM").trim().slice(0, 80),
          String(b.region || "Pangkajene").trim().slice(0, 80),
          b.village ? String(b.village).trim().slice(0, 120) : null,
          wa,
          b.paymentMethod === "qris" ? "qris" : "bayar_nanti",
          b.qrisImageUrl ? String(b.qrisImageUrl) : null,
          b.placeId ? Number(b.placeId) : null,
        ],
      });
      const profileId = Number(profileRes.lastInsertRowid);
      if (Array.isArray(b.products)) {
        for (const p of b.products as Array<Record<string, unknown>>) {
          const pname = String(p?.name ?? "").trim();
          if (!pname) continue;
          const pimage = String(p?.imageUrl ?? p?.image_url ?? "").trim();
          if (pimage && !isSafeImageUrl(pimage)) continue;
          await db.execute({
            sql: "INSERT INTO products (umkm_id, name, price, unit, description, image_url, is_available) VALUES (?, ?, ?, ?, ?, ?, ?)",
            args: [
              profileId,
              pname.slice(0, 160),
              Number(p.price) || 0,
              String(p.unit || "porsi").slice(0, 40),
              String(p.description ?? "").slice(0, 1000),
              pimage || null,
              p.isAvailable === false || p.is_available === 0 ? 0 : 1,
            ],
          });
        }
      }
      res.status(201).json({ message: "UMKM baru berhasil ditambahkan.", id: profileId });
    } catch (err) {
      logServerError("Admin create umkm error:", err);
      res.status(500).json({ error: "Gagal menambahkan UMKM." });
    }
  });

  app.put("/api/admin/umkm/:id", requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const b = req.body ?? {};
      if (b.qrisImageUrl && !isSafeImageUrl(String(b.qrisImageUrl))) {
        res.status(400).json({ error: "URL gambar QRIS tidak valid." });
        return;
      }
      const waRaw = b.whatsapp !== undefined ? String(b.whatsapp).replace(/\D/g, "") : "";
      if (waRaw && !isValidWhatsapp(waRaw)) {
        res.status(400).json({ error: "Nomor WhatsApp penjual tidak valid (10-15 digit, format 08xxx/628xxx)." });
        return;
      }
      const wa = waRaw ? normalizeWhatsapp(waRaw) : null;
      const db = getDb();
      await db.execute({
        sql: `UPDATE umkm_profiles SET
          owner_name = COALESCE(?, owner_name),
          business_name = COALESCE(?, business_name),
          category = COALESCE(?, category),
          region = COALESCE(?, region),
          village = ?,
          whatsapp = COALESCE(?, whatsapp),
          payment_method = COALESCE(?, payment_method),
          qris_image_url = ?,
          status = COALESCE(?, status),
          place_id = CASE WHEN ? = 1 THEN ? ELSE place_id END
        WHERE id = ?`,
        args: [
          b.ownerName ?? null,
          b.businessName ?? null,
          b.category ?? null,
          b.region ?? null,
          b.village !== undefined ? (b.village ? String(b.village) : null) : null,
          wa,
          b.paymentMethod ?? null,
          b.qrisImageUrl !== undefined ? (b.qrisImageUrl ? String(b.qrisImageUrl) : null) : null,
          b.status ?? null,
          b.placeId !== undefined ? 1 : 0,
          b.placeId !== undefined ? (b.placeId ? Number(b.placeId) : null) : null,
          id,
        ],
      });
      // Products replace (optional): array of {name, price, unit, description, imageUrl, isAvailable}
      if (Array.isArray(b.products)) {
        await db.execute({ sql: "DELETE FROM products WHERE umkm_id = ?", args: [id] });
        for (const p of b.products as Array<Record<string, unknown>>) {
          const pname = String(p?.name ?? "").trim();
          if (!pname) continue;
          const pimg = p?.imageUrl ? String(p.imageUrl) : null;
          if (pimg && !isSafeImageUrl(pimg)) continue;
          await db.execute({
            sql: "INSERT INTO products (umkm_id, name, price, unit, description, image_url, is_available) VALUES (?, ?, ?, ?, ?, ?, ?)",
            args: [
              id,
              pname.slice(0, 160),
              Number(p?.price) || 0,
              String(p?.unit || "porsi").slice(0, 40),
              p?.description ? String(p.description).slice(0, 500) : null,
              pimg,
              p?.isAvailable === false ? 0 : 1,
            ],
          });
        }
      }
      res.json({ message: "Data UMKM diperbarui." });
    } catch (err) {
      logServerError("Admin update umkm error:", err);
      res.status(500).json({ error: "Gagal memperbarui UMKM." });
    }
  });

  app.delete("/api/admin/umkm/:id", requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const db = getDb();
      await db.execute({ sql: "DELETE FROM umkm_profiles WHERE id = ?", args: [id] });
      res.json({ message: "UMKM dihapus." });
    } catch (err) {
      logServerError("Admin delete umkm error:", err);
      res.status(500).json({ error: "Gagal menghapus UMKM." });
    }
  });

  // ---------- Admin: Backup export & reset ----------
  app.get("/api/admin/backup", requireAdmin, async (_req, res) => {
    try {
      const db = getDb();
      const tables = ["places", "stories", "events", "umkm_profiles", "products", "ship_schedules", "categories", "app_settings"];
      const data: Record<string, unknown> = { exportedAt: new Date().toISOString(), version: 1 };
      for (const tbl of tables) {
        try {
          const rows = await db.execute(`SELECT * FROM ${tbl}`);
          data[tbl] = rows.rows;
        } catch {
          data[tbl] = [];
        }
      }
      res.json(data);
    } catch (err) {
      logServerError("Admin backup error:", err);
      res.status(500).json({ error: "Gagal membuat backup data." });
    }
  });

  app.post("/api/admin/reset-data", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      if (String(b.confirm ?? "") !== "RESET") {
        res.status(400).json({ error: "Konfirmasi reset tidak valid. Ketik RESET untuk melanjutkan." });
        return;
      }
      const db = getDb();
      await db.execute("DELETE FROM app_settings WHERE key LIKE 'site_%' AND key <> 'site_default_whatsapp'");
      res.json({ message: "Pengaturan hero & data kecamatan dikembalikan ke bawaan. Data wisata, budaya, event, UMKM, dan jadwal kapal tetap tersimpan." });
    } catch (err) {
      logServerError("Admin reset error:", err);
      res.status(500).json({ error: "Gagal mereset data." });
    }
  });

  app.delete("/api/admin/events/:id", requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const db = getDb();
      await db.execute({ sql: "DELETE FROM events WHERE id = ?", args: [id] });
      res.json({ message: "Event dihapus." });
    } catch (err) {
      logServerError("Admin delete event error:", err);
      res.status(500).json({ error: "Gagal menghapus event." });
    }
  });

  return app;
}

async function startServer() {
  const app = await createApp();

  // Vite dev middleware or static production build
  const distPath = path.resolve(__dirname, "dist");
  if (process.env.NODE_ENV !== "production") {
    const { createServer } = await import("vite");
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`ExplorePangkep server running on http://0.0.0.0:${port}`);
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    logServerError("Failed to start server:", err);
    process.exit(1);
  });
}
