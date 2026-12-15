/**
 * Live Chat Pengunjung — penyimpanan terpusat di localStorage.
 * Kunci: explorepangkep_chat_sessions (satu kunci untuk semua tab/jendela).
 * Sinkron real-time antar tab memakai tiga lapis:
 *  1) window "storage" event (otomatis bila tab lain menulis)
 *  2) BroadcastChannel "explorepangkep_live_chat"
 *  3) Polling cepat tiap 2 detik + baca ulang saat window kembali fokus
 * Data disimpan apa adanya (snapshot penuh) agar Admin & Pengunjung
 * selalu membaca sumber yang sama tanpa perlu server.
 */

export type ChatRole = "visitor" | "auto" | "admin";
export type ChatTopic = "Wisata" | "Kapal" | "UMKM" | "Umum";
export type ChatStatus = "pending" | "replied" | "done";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  at: string; // ISO timestamp
}

export interface ChatSession {
  id: string; // "PKP-CHAT-XXXX"
  visitorName: string;
  topic: ChatTopic;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
  status: ChatStatus;
  visitorSeenAt: string; // terakhir pengunjung membaca balasan admin
  messages: ChatMessage[];
}

export const CHAT_STORAGE_KEY = "explorepangkep_chat_sessions";
export const CHAT_CHANNEL = "explorepangkep_live_chat";
export const CHAT_TOPICS: ChatTopic[] = ["Wisata", "Kapal", "UMKM", "Umum"];
export const MY_SESSION_KEY = "explorepangkep_chat_my_session";

const MAX_SESSIONS = 200;

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export function newSessionId(): string {
  return `PKP-CHAT-${Math.floor(1000 + Math.random() * 9000)}`;
}

export function newVisitorLabel(): string {
  return `Wisatawan #${Math.floor(1000 + Math.random() * 9000)}`;
}

export function readSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter(
      (s): s is ChatSession =>
        !!s && typeof s.id === "string" && Array.isArray(s.messages)
    );
  } catch {
    return [];
  }
}

let channel: BroadcastChannel | null = null;
function getChannel(): BroadcastChannel | null {
  try {
    if (!channel) channel = new BroadcastChannel(CHAT_CHANNEL);
    return channel;
  } catch {
    return null;
  }
}

export function writeSessions(sessions: ChatSession[]): void {
  try {
    const trimmed = sessions
      .slice()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, MAX_SESSIONS);
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Storage penuh / mode privat: abaikan, chat tetap tampil di layar.
  }
  try {
    getChannel()?.postMessage({ type: "sessions-updated", at: Date.now() });
  } catch {
    // BroadcastChannel tidak tersedia: polling + storage event tetap jalan.
  }
  try {
    window.dispatchEvent(new CustomEvent("explorepangkep:chat-updated"));
  } catch {
    // Lingkungan tanpa window: abaikan.
  }
}

/** Dengarkan perubahan dari tab/jendela lain. Mengembalikan fungsi berhenti. */
export function subscribeSessions(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === CHAT_STORAGE_KEY || e.key === null) onChange();
  };
  const onCustom = () => onChange();
  const onFocus = () => onChange();
  let bc: BroadcastChannel | null = null;
  try {
    bc = getChannel();
    if (bc) bc.onmessage = () => onChange();
  } catch {
    bc = null;
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener("explorepangkep:chat-updated", onCustom);
  window.addEventListener("focus", onFocus);
  const poll = window.setInterval(onChange, 2000);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("explorepangkep:chat-updated", onCustom);
    window.removeEventListener("focus", onFocus);
    window.clearInterval(poll);
    if (bc) bc.onmessage = null;
  };
}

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

function mutateSession(id: string, fn: (s: ChatSession) => ChatSession): ChatSession[] {
  const all = readSessions();
  const idx = all.findIndex((s) => s.id === id);
  if (idx >= 0) all[idx] = fn(all[idx]);
  writeSessions(all);
  return all;
}

export function createSession(input: {
  visitorName?: string;
  topic: ChatTopic;
}): ChatSession {
  const now = new Date().toISOString();
  const session: ChatSession = {
    id: newSessionId(),
    visitorName: (input.visitorName || "").trim() || newVisitorLabel(),
    topic: input.topic,
    createdAt: now,
    updatedAt: now,
    status: "pending",
    visitorSeenAt: now,
    messages: [],
  };
  const all = readSessions();
  all.unshift(session);
  writeSessions(all);
  setMySessionId(session.id);
  return session;
}

export function appendMessage(
  sessionId: string,
  role: ChatRole,
  text: string
): ChatSession[] {
  const clean = text.trim();
  if (!clean) return readSessions();
  const now = new Date().toISOString();
  return mutateSession(sessionId, (s) => ({
    ...s,
    updatedAt: now,
    status:
      role === "visitor"
        ? s.status === "done"
          ? "pending"
          : s.status
        : s.status === "pending" && role === "admin"
          ? "replied"
          : s.status,
    visitorSeenAt: role === "visitor" ? now : s.visitorSeenAt,
    messages: [
      ...s.messages,
      { id: uid("m"), role, text: clean.slice(0, 2000), at: now },
    ],
  }));
}

export function adminReply(sessionId: string, text: string): ChatSession[] {
  const clean = text.trim();
  if (!clean) return readSessions();
  return mutateSession(sessionId, (s) => {
    const now = new Date().toISOString();
    return {
      ...s,
      updatedAt: now,
      status: s.status === "done" ? "done" : "replied",
      messages: [
        ...s.messages,
        { id: uid("m"), role: "admin" as ChatRole, text: clean.slice(0, 2000), at: now },
      ],
    };
  });
}

/** Tandai balasan admin sudah dibaca pengunjung (badge hilang permanen). */
export function markVisitorRead(sessionId: string): ChatSession[] {
  return mutateSession(sessionId, (s) => ({
    ...s,
    visitorSeenAt: new Date().toISOString(),
  }));
}

export function markSessionDone(sessionId: string): ChatSession[] {
  return mutateSession(sessionId, (s) => ({
    ...s,
    status: "done",
    updatedAt: new Date().toISOString(),
  }));
}

export function deleteSession(sessionId: string): ChatSession[] {
  const all = readSessions().filter((s) => s.id !== sessionId);
  writeSessions(all);
  return all;
}

/** Jumlah balasan admin yang belum dibaca pengunjung pada sesi saya. */
export function countUnreadAdmin(session: ChatSession | null | undefined): number {
  if (!session) return 0;
  return session.messages.filter(
    (m) => m.role === "admin" && m.at > session.visitorSeenAt
  ).length;
}

export function lastMessage(session: ChatSession): ChatMessage | null {
  return session.messages.length ? session.messages[session.messages.length - 1] : null;
}

/** Format waktu WITA (Asia/Makassar). */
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
