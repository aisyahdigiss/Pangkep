/**
 * Live Chat Pengunjung — tersimpan di server/database.
 * Pengunjung hanya menyimpan id sesi + token rahasia di localStorage
 * (kunci explorepangkep_chat_my_session & ..._token). Isi chat selalu
 * diambil dari server: polling 3 detik + BroadcastChannel antar tab
 * di perangkat yang sama. Super Admin di perangkat lain melihat
 * sesi yang sama karena data ada di database server.
 */

export type ChatRole = "visitor" | "auto" | "admin";
export type ChatTopic = "Wisata" | "Kapal" | "UMKM" | "Umum";
export type ChatStatus = "pending" | "replied" | "done";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  at: string;
}

export interface ChatSession {
  id: string;
  visitorName: string;
  topic: ChatTopic;
  createdAt: string;
  updatedAt: string;
  status: ChatStatus;
  visitorSeenAt: string;
  visitorToken?: string;
  messages: ChatMessage[];
}

export const CHAT_CHANNEL = "explorepangkep_live_chat";
export const CHAT_TOPICS: ChatTopic[] = ["Wisata", "Kapal", "UMKM", "Umum"];
export const MY_SESSION_KEY = "explorepangkep_chat_my_session";
export const MY_TOKEN_KEY = "explorepangkep_chat_my_token";

// Kunci lama (localStorage snapshot penuh) tidak dipakai lagi; tetap
// diekspor agar kode lama yang membersihkannya tidak rusak.
export const CHAT_STORAGE_KEY = "explorepangkep_chat_sessions";

const CHANGED_EVENT = "explorepangkep:chat-updated";

export function getMySessionId(): string | null {
  try {
    return localStorage.getItem(MY_SESSION_KEY);
  } catch {
    return null;
  }
}

export function setMySessionId(id: string): void {
  try {
    localStorage.setItem(MY_SESSION_KEY, id);
  } catch {
    // Abaikan.
  }
}

export function getMyToken(): string | null {
  try {
    return localStorage.getItem(MY_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setMyToken(token: string): void {
  try {
    localStorage.setItem(MY_TOKEN_KEY, token);
  } catch {
    // Abaikan.
  }
}

export function clearMySession(): void {
  try {
    localStorage.removeItem(MY_SESSION_KEY);
    localStorage.removeItem(MY_TOKEN_KEY);
  } catch {
    // Abaikan.
  }
}

// --- HTTP ke server -------------------------------------------------------

async function chatFetch<T>(
  url: string,
  init: RequestInit & { adminToken?: string | null } = {}
): Promise<T> {
  const { adminToken, ...fetchInit } = init;
  const headers = new Headers(fetchInit.headers);
  if (fetchInit.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const token = getMyToken();
  if (token) headers.set("x-chat-token", token);
  if (adminToken) headers.set("Authorization", `Bearer ${adminToken}`);
  const res = await fetch(url, { ...fetchInit, headers });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(String(data.error || `Permintaan gagal (${res.status})`));
  }
  return data as T;
}

function normalizeSession(raw: unknown): ChatSession | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string") return null;
  const msgs = Array.isArray(r.messages) ? r.messages : [];
  return {
    id: r.id,
    visitorName: typeof r.visitorName === "string" ? r.visitorName : "",
    topic: (CHAT_TOPICS as string[]).includes(String(r.topic)) ? (r.topic as ChatTopic) : "Umum",
    createdAt: typeof r.createdAt === "string" ? r.createdAt : "",
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : "",
    status: r.status === "replied" || r.status === "done" ? r.status : "pending",
    visitorSeenAt: typeof r.visitorSeenAt === "string" ? r.visitorSeenAt : "",
    visitorToken: typeof r.visitorToken === "string" ? r.visitorToken : undefined,
    messages: msgs
      .filter((m): m is Record<string, unknown> => !!m && typeof m === "object")
      .map((m) => ({
        id: typeof m.id === "string" ? m.id : "",
        role: m.role === "admin" || m.role === "auto" ? m.role : "visitor",
        text: typeof m.text === "string" ? m.text : "",
        at: typeof m.at === "string" ? m.at : "",
      })),
  };
}

export async function fetchMySession(): Promise<ChatSession | null> {
  const id = getMySessionId();
  if (!id) return null;
  const res = await chatFetch<{ session: ChatSession }>(
    `/api/chat/sessions/${encodeURIComponent(id)}`
  );
  return normalizeSession(res.session);
}

export async function fetchAllSessions(adminToken: string | null): Promise<ChatSession[]> {
  const res = await chatFetch<{ sessions: ChatSession[] }>("/api/admin/chat/sessions", { adminToken });
  const arr = Array.isArray(res.sessions) ? res.sessions : [];
  return arr.map(normalizeSession).filter((s): s is ChatSession => !!s);
}

export async function createSessionRemote(input: {
  visitorName?: string;
  topic: ChatTopic;
}): Promise<ChatSession> {
  const res = await chatFetch<{ session: ChatSession }>("/api/chat/sessions", {
    method: "POST",
    body: JSON.stringify({ visitorName: input.visitorName, topic: input.topic }),
  });
  const session = normalizeSession(res.session);
  if (!session) throw new Error("Server tidak mengembalikan sesi chat.");
  setMySessionId(session.id);
  if (session.visitorToken) setMyToken(session.visitorToken);
  notifyChanged();
  return session;
}

export async function sendMessageRemote(
  sessionId: string,
  role: ChatRole,
  text: string,
  adminToken?: string | null
): Promise<ChatSession> {
  const res = await chatFetch<{ session: ChatSession }>(
    `/api/chat/sessions/${encodeURIComponent(sessionId)}/messages`,
    {
      method: "POST",
      body: JSON.stringify({ role, text }),
      adminToken: adminToken ?? undefined,
    }
  );
  const session = normalizeSession(res.session);
  if (!session) throw new Error("Server tidak mengembalikan sesi chat.");
  notifyChanged();
  return session;
}

export async function markVisitorReadRemote(sessionId: string): Promise<ChatSession | null> {
  const res = await chatFetch<{ session: ChatSession }>(
    `/api/chat/sessions/${encodeURIComponent(sessionId)}/read`,
    { method: "POST", body: JSON.stringify({}) }
  );
  const session = normalizeSession(res.session);
  notifyChanged();
  return session;
}

export async function markSessionDoneRemote(
  sessionId: string,
  adminToken: string | null
): Promise<ChatSession> {
  const res = await chatFetch<{ session: ChatSession }>(
    `/api/admin/chat/sessions/${encodeURIComponent(sessionId)}`,
    { method: "PATCH", body: JSON.stringify({ status: "done" }), adminToken }
  );
  const session = normalizeSession(res.session);
  if (!session) throw new Error("Server tidak mengembalikan sesi chat.");
  notifyChanged();
  return session;
}

export async function deleteSessionRemote(
  sessionId: string,
  adminToken: string | null
): Promise<void> {
  await chatFetch<{ message: string }>(
    `/api/admin/chat/sessions/${encodeURIComponent(sessionId)}`,
    { method: "DELETE", adminToken }
  );
  notifyChanged();
}

// --- Sinkron antar tab (perangkat yang sama) ------------------------------

let channel: BroadcastChannel | null = null;
function getChannel(): BroadcastChannel | null {
  try {
    if (!channel) channel = new BroadcastChannel(CHAT_CHANNEL);
    return channel;
  } catch {
    return null;
  }
}

export function notifyChanged(): void {
  try {
    getChannel()?.postMessage({ type: "sessions-updated", at: Date.now() });
  } catch {
    // BroadcastChannel tidak tersedia: polling tetap jalan.
  }
  try {
    window.dispatchEvent(new CustomEvent(CHANGED_EVENT));
  } catch {
    // Lingkungan tanpa window: abaikan.
  }
}

/**
 * Dengarkan perubahan: BroadcastChannel + custom event + fokus.
 * Polling server dilakukan pemanggil lewat onPoll bila perlu,
 * atau aktifkan di sini dengan subscribeSessions(fn, true).
 */
export function subscribeSessions(onChange: () => void, pollServer = false): () => void {
  const onCustom = () => onChange();
  const onFocus = () => onChange();
  let bc: BroadcastChannel | null = null;
  try {
    bc = getChannel();
    if (bc) bc.onmessage = () => onChange();
  } catch {
    bc = null;
  }
  window.addEventListener(CHANGED_EVENT, onCustom);
  window.addEventListener("focus", onFocus);
  const poll = pollServer ? window.setInterval(onChange, 3000) : null;
  return () => {
    window.removeEventListener(CHANGED_EVENT, onCustom);
    window.removeEventListener("focus", onFocus);
    if (poll !== null) window.clearInterval(poll);
    if (bc) bc.onmessage = null;
  };
}

// --- Util tampilan (tetap dipakai komponen) -------------------------------

export function countUnreadAdmin(session: ChatSession | null | undefined): number {
  if (!session) return 0;
  return session.messages.filter(
    (m) => m.role === "admin" && m.at > session.visitorSeenAt
  ).length;
}

export function lastMessage(session: ChatSession): ChatMessage | null {
  return session.messages.length ? session.messages[session.messages.length - 1] : null;
}

export function fmtWita(iso: string, withDate = true): string {
  try {
    const opts: Intl.DateTimeFormatOptions = withDate
      ? {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Makassar",
        }
      : { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Makassar" };
    return new Intl.DateTimeFormat("id-ID", opts).format(new Date(iso)) + " WITA";
  } catch {
    return iso;
  }
}

export function fmtTimeWita(iso: string): string {
  return fmtWita(iso, false);
}

export function chatStatusLabel(status: ChatStatus): string {
  if (status === "pending") return "Belum Dibalas";
  if (status === "replied") return "Sudah Dibalas";
  return "Selesai";
}

export function topTopic(sessions: ChatSession[]): string {
  if (!sessions.length) return "-";
  const counts = new Map<ChatTopic, number>();
  for (const s of sessions) counts.set(s.topic, (counts.get(s.topic) || 0) + 1);
  let best: ChatTopic = "Umum";
  let bestN = -1;
  for (const t of CHAT_TOPICS) {
    const n = counts.get(t) || 0;
    if (n > bestN) {
      bestN = n;
      best = t;
    }
  }
  return best;
}

/** Jawaban otomatis Daeng Uda untuk pertanyaan umum. */
export function smartAutoReply(visitorText: string, topic: ChatTopic): string {
  const t = visitorText.toLowerCase();
  const has = (...words: string[]) => words.some((w) => t.includes(w));

  if (has("jadwal", "kapal", "perahu", "ferry", "maccini baji", "dermaga", "penyeberangan")) {
    return "Untuk jadwal kapal hari ini, buka menu Cuaca Laut & Jadwal Kapal di aplikasi ini. Di sana ada jam keberangkatan dari Pelabuhan Maccini Baji dan dermaga lain, harga tiket, serta status cuaca laut real-time. Berangkat pagi biasanya paling tenang. Mau saya bantu carikan rute ke pulau tertentu?";
  }
  if (has("umkm", "daftar", "daftar usaha", "jual", "toko", "produk saya")) {
    return "Cara daftar UMKM pemula gampang: buka menu Kontribusi Masyarakat, isi nama usaha, kategori, kecamatan, dan nomor WhatsApp penjual. Admin akan memverifikasi, lalu toko Anda tampil di direktori ExplorePangkep dan bisa dipesan langsung lewat chat WhatsApp.";
  }
  if (has("karst", "balocci", "leang", "goa", "gua", "taman batu")) {
    return "Rekomendasi karst terbaik di Balocci: Taman Batu Balocci untuk foto menara kapur, Danau Hijau yang tenang, lalu Leang Lonrong (Minasatene) untuk berenang air toska. Datang pagi atau sore ya, dan pakai sepatu anti-selip karena bebatuan kapur cukup licin.";
  }
  if (has("kapoposang", "cambang", "pulau", "snorkeling", "pantai")) {
    return "Pulau favorit wisatawan: Kapoposang untuk snorkeling dan pasir putih, Pulau Cambang-Cambang untuk santai, dan Panambungan yang tenang. Berangkat dari Dermaga Maccini Baji di pagi hari, dan selalu cek cuaca laut dulu sebelum berlayar.";
  }
  if (has("makan", "kuliner", "sop saudara", "bandeng", "oleh-oleh", "oleh oleh", "dange")) {
    return "Kuliner wajib coba di Pangkep: Sop Saudara (kuliner legendaris tanah kelahiran), bandeng tanpa duri dan bolu bandeng khas Labakkang, serta dange dan kue tradisional pasar. Cari badge UMKM & Kuliner di Jelajah untuk menu dan harga terbarunya.";
  }
  if (has("tiket", "harga masuk", "berapa biaya", "estimasi biaya", "parkir")) {
    return "Sebagian besar destinasi Pangkep berkisar Rp5.000-Rp25.000 untuk tiket, plus parkir motor/mobil. Harga persisnya tertera di halaman detail tiap tempat, lengkap dengan status terverifikasi atau estimasi. Bawa uang tunai pecahan kecil ya, banyak lokasi belum ada QRIS.";
  }
  if (has("cuaca", "gelombang", "angin", "hujan", "laut aman")) {
    return "Cek kondisi laut real-time di menu Cuaca Laut & Jadwal Kapal: ada suhu, tinggi gelombang, arah dan kecepatan angin per titik (Kapoposang, Cambang-Cambang, dst). Saran saya berangkat pagi saat gelombang biasanya lebih rendah dari 0,5 meter.";
  }
  if (has("hotel", "menginap", "penginapan", "homestay")) {
    return "Penginapan di Pangkep banyak di sekitar Kota Pangkajene dan dekat Pelabuhan Maccini Baji. Untuk pengalaman pulau, Kapoposang punya pilihan cottage tepi pantai. Mau saya arahkan ke halaman Jelajah dengan filter terdekat?";
  }
  if (has("halo", "hei", "assalam", "selamat", "pagi", "siang", "malam")) {
    return "Tabe'! Selamat datang di ExplorePangkep. Saya Daeng Uda, pemandu digital Anda. Tanya soal jadwal kapal, rekomendasi karst Balocci, kuliner khas, atau cara daftar UMKM — semua saya bantu. Kalau butuh admin manusia, ketik saja atau tap chip di bawah.";
  }
  if (has("terima kasih", "makasih", "thanks", "ok ", "oke")) {
    return "Sama-sama! Senang bisa membantu. Jelajahi Pangkep dengan aman dan jangan lupa bawa pulang sampahmu ya. Kalau ada yang ingin ditanyakan lagi, saya di sini.";
  }
  if (topic === "Kapal") {
    return "Soal jadwal kapal: silakan buka menu Cuaca Laut & Jadwal Kapal untuk jam keberangkatan, tarif, dan status real-time dari Maccini Baji dan dermaga lain. Sebutkan pulau tujuan Anda, nanti saya bantu arahkan rutenya.";
  }
  if (topic === "UMKM") {
    return "Soal UMKM: pendaftaran gratis lewat menu Kontribusi Masyarakat. Setelah terverifikasi, produk Anda tampil di direktori dan pembeli bisa memesan langsung via WhatsApp. Sebutkan produk Anda, nanti saya bantu jelaskan langkahnya.";
  }
  if (topic === "Wisata") {
    return "Soal wisata Pangkep, favorit saya: karst Balocci dan Leang Lonrong untuk alam karst, Kapoposang untuk laut, dan Taman Batu saat senja. Ceritakan minat Anda — alam, pulau, atau kuliner — nanti saya rekomendasikan yang paling pas.";
  }
  return "Terima kasih atas pesannya! Saya Daeng Uda. Sebentar lagi admin kami akan ikut menanggapi di sini. Sambil menunggu, tanya saya soal jadwal kapal, rekomendasi wisata karst, kuliner khas, atau cara daftar UMKM — saya jawab cepat.";
}
