import { useEffect, useMemo, useRef, useState } from "react";
import { Send, ShieldCheck, Sparkles, X } from "lucide-react";
import {
  CHAT_TOPICS,
  countUnreadAdmin,
  createSessionRemote,
  fetchMySession,
  fmtTimeWita,
  fmtWita,
  getMySessionId,
  markVisitorReadRemote,
  sendMessageRemote,
  smartAutoReply,
  subscribeSessions,
  type ChatSession,
  type ChatTopic,
} from "../lib/liveChat";

const QUICK_QUESTIONS = [
  "Jadwal kapal ke pulau hari ini?",
  "Rekomendasi wisata karst Balocci?",
  "Cara daftar UMKM pemula?",
  "Tanya Admin langsung",
] as const;

interface LiveChatDrawerProps {
  open: boolean;
  onClose: () => void;
  onMarkRead: () => void;
  onNavigate?: (page: string) => void;
}

function topicFromQuestion(q: string): ChatTopic {
  const t = q.toLowerCase();
  if (t.includes("kapal") || t.includes("pulau")) return "Kapal";
  if (t.includes("umkm")) return "UMKM";
  if (t.includes("karst") || t.includes("balocci")) return "Wisata";
  return "Umum";
}

export function LiveChatDrawer({ open, onClose, onMarkRead, onNavigate }: LiveChatDrawerProps) {
  const [session, setSession] = useState<ChatSession | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [topicInput, setTopicInput] = useState<ChatTopic>("Umum");
  const [draft, setDraft] = useState("");
  const [started, setStarted] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const autoReplySessionRef = useRef<string>("");

  // Muat sesi saya dari server bila sudah ada.
  useEffect(() => {
    let cancelled = false;
    if (!getMySessionId()) return;
    fetchMySession()
      .then((mine) => {
        if (cancelled || !mine) return;
        setSession(mine);
        setStarted(true);
      })
      .catch(() => {
        // Server belum bisa dijangkau: tampilkan form mulai chat seperti biasa.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Sinkron real-time: polling server 3 detik + BroadcastChannel antar tab.
  // Tandai terbaca hanya sekali saat drawer dibuka (snapshot saat itu),
  // agar balasan admin yang datang setelah drawer ditutup tetap memunculkan badge.
  const readMarkedFor = useRef<string>("");
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const sync = () => {
      if (!getMySessionId()) return;
      fetchMySession()
        .then((mine) => {
          if (cancelled || !mine) return;
          setSession(mine);
          setStarted(true);
          const sig = `${mine.id}:${mine.updatedAt}:${mine.messages.length}`;
          if (countUnreadAdmin(mine) > 0 && readMarkedFor.current !== sig) {
            readMarkedFor.current = sig;
            void markVisitorReadRemote(mine.id).then((read) => {
              if (read && !cancelled) setSession(read);
            }).catch(() => {});
          }
          onMarkRead();
        })
        .catch(() => {
          // Jaringan sesaat gagal: polling berikutnya mencoba lagi.
        });
    };
    sync();
    const stop = subscribeSessions(sync, true);
    return () => {
      cancelled = true;
      stop();
    };
  }, [open, onMarkRead]);

  // Auto-scroll ke pesan terbaru.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [session?.messages.length, open, started]);

  // Fokus ke kotak pesan saat drawer dibuka.
  useEffect(() => {
    if (open && started) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 250);
      return () => window.clearTimeout(t);
    }
  }, [open, started]);

  const messages = useMemo(() => session?.messages ?? [], [session]);

  const ensureSession = async (topic: ChatTopic): Promise<ChatSession> => {
    if (session) return session;
    const created = await createSessionRemote({
      visitorName: nameInput.trim() || undefined,
      topic,
    });
    setSession(created);
    setStarted(true);
    return created;
  };

  const sendText = async (raw: string, topicOverride?: ChatTopic) => {
    const text = raw.trim();
    if (!text || sending) return;
    setSending(true);
    setErrorMsg("");
    try {
      const s = await ensureSession(topicOverride ?? topicInput);
      const updated = await sendMessageRemote(s.id, "visitor", text);
      setSession(updated);
      setDraft("");

      // Auto-reply Daeng Uda hanya sekali per sesi, dan tidak dikirim bila
      // Super Admin sudah membalas. Setelah itu pengunjung cukup menunggu
      // balasan Super Admin tanpa perlu mengirim pesan lagi.
      const alreadyHandled = updated.messages.some(
        (m) => m.role === "auto" || m.role === "admin"
      );
      if (!alreadyHandled && autoReplySessionRef.current !== s.id) {
        autoReplySessionRef.current = s.id;
        const lower = text.toLowerCase();
        const wantsAdmin =
          lower.includes("tanya admin") ||
          lower.includes("admin langsung") ||
          lower.includes("manusia") ||
          lower.includes("operator");
        window.setTimeout(() => {
          const reply = wantsAdmin
            ? "Siap, saya teruskan ke Super Admin ya. Tuliskan keperluan Anda dengan jelas di sini — admin akan membalas langsung di percakapan ini. Sesi Anda tercatat di History & Rekap Live Chat Dashboard Admin."
            : smartAutoReply(text, s.topic);
          void sendMessageRemote(s.id, "auto", reply)
            .then((withAuto) => setSession(withAuto))
            .catch(() => {});
        }, 650);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengirim pesan. Coba lagi.");
    } finally {
      setSending(false);
    }
  };

  const startWithQuick = (q: string) => {
    if (q === "Tanya Admin langsung") {
      sendText("Halo Admin, saya mau tanya langsung.", "Umum");
      return;
    }
    sendText(q, topicFromQuestion(q));
  };

  const handleStart = () => {
    void (async () => {
      setErrorMsg("");
      try {
        await ensureSession(topicInput);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Gagal memulai chat. Coba lagi.");
      }
    })();
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60]"
      role="dialog"
      aria-modal="true"
      aria-label="Live Chat Pusat Bantuan ExplorePangkep"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-[#0B1120]/45 backdrop-blur-[2px]"
      />
      <div className="pk-sheet-up absolute inset-x-0 bottom-0 z-[61] mx-auto flex max-h-[72dvh] w-full max-w-[480px] flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:right-6 sm:bottom-6 sm:left-auto sm:mx-0 sm:max-h-[78dvh] sm:rounded-[28px] sm:ring-1 sm:ring-[#172B25]/10">
        {/* Header chat */}
        <div className="flex items-center gap-3 border-b border-[#172B25]/8 bg-[#075B43] px-4 py-3 text-white">
          <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#F97316] text-sm font-extrabold text-white ring-2 ring-white/40">
            DU
            <span className="absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-[#075B43] bg-emerald-400" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-extrabold">Live Chat • Pusat Bantuan ExplorePangkep</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-100">
              <span className="inline-flex h-2 w-2 rounded-full bg-emerald-300" />
              Online • Siap Membantu
              {session ? <span className="text-emerald-200/80">· {session.id}</span> : null}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup live chat"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#F8FAF9] px-4 py-4">
          {!started ? (
            <div className="space-y-4">
              <div className="max-w-[88%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#172B25] shadow-sm ring-1 ring-[#172B25]/6">
                Tabe'! Saya Daeng Uda. Silakan isi nama dan topik singkat agar chat Anda tercatat rapi di Admin — atau langsung mulai chat, nama Anda dicatat sebagai Wisatawan.
              </div>
              <div className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-[#172B25]/8">
                <div>
                  <label htmlFor="livechat-name" className="text-xs font-bold text-[#172B25]">
                    Nama Pengunjung <span className="font-medium text-[#94A3B8]">(opsional)</span>
                  </label>
                  <input
                    id="livechat-name"
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="mis. Sari dari Makassar"
                    maxLength={60}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3.5 text-sm outline-none focus:border-[#059669] focus:ring-4 focus:ring-[#059669]/10"
                  />
                </div>
                <div>
                  <label htmlFor="livechat-topic" className="text-xs font-bold text-[#172B25]">
                    Topik / Keperluan
                  </label>
                  <select
                    id="livechat-topic"
                    value={topicInput}
                    onChange={(e) => setTopicInput(e.target.value as ChatTopic)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#172B25]/12 bg-white px-3.5 text-sm outline-none focus:border-[#059669] focus:ring-4 focus:ring-[#059669]/10"
                  >
                    {CHAT_TOPICS.map((t) => (
                      <option key={t} value={t}>
                        {t === "Wisata" ? "Wisata" : t === "Kapal" ? "Jadwal Kapal" : t === "UMKM" ? "Pemesanan UMKM" : "Umum"}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleStart}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#075B43] px-4 text-sm font-bold text-white hover:bg-[#047857]"
                >
                  <Sparkles className="h-4 w-4" />
                  Mulai Chat dengan Daeng Uda
                </button>
                {errorMsg && (
                  <p role="alert" className="text-[12px] font-semibold text-rose-600">{errorMsg}</p>
                )}
                <p className="text-[11px] leading-relaxed text-[#64748B]">
                  Tanpa nama pun bisa. Sesi chat tersimpan otomatis dan Super Admin bisa melihat serta membalasnya secara real-time.
                </p>
              </div>
            </div>
          ) : (
            <>
              {messages.map((m) => {
                if (m.role === "visitor") {
                  return (
                    <div key={m.id} className="flex flex-col items-end">
                      <div className="max-w-[85%] rounded-2xl rounded-br-md bg-[#075B43] px-3.5 py-2.5 text-sm leading-relaxed text-white shadow-sm">
                        <p className="whitespace-pre-wrap">{m.text}</p>
                      </div>
                      <span className="mt-1 text-[10px] text-[#94A3B8]">{fmtTimeWita(m.at)}</span>
                    </div>
                  );
                }
                const isAdmin = m.role === "admin";
                return (
                  <div key={m.id} className="flex flex-col items-start">
                    <div
                      className={`max-w-[88%] rounded-2xl rounded-bl-md px-3.5 py-2.5 text-sm leading-relaxed shadow-sm ${
                        isAdmin
                          ? "bg-[#FFFBEB] text-[#172B25] ring-1 ring-amber-300/60"
                          : "bg-white text-[#172B25] ring-1 ring-[#172B25]/6"
                      }`}
                    >
                      <p className="mb-1 flex items-center gap-1 text-[10px] font-extrabold tracking-wide uppercase">
                        {isAdmin ? (
                          <span className="inline-flex items-center gap-1 text-amber-700">
                            <ShieldCheck className="h-3.5 w-3.5" /> Super Admin
                          </span>
                        ) : (
                          <span className="text-[#F97316]">Daeng Uda • Auto-Reply</span>
                        )}
                      </p>
                      <p className="whitespace-pre-wrap">{m.text}</p>
                    </div>
                    <span className="mt-1 text-[10px] text-[#94A3B8]">{fmtTimeWita(m.at)}</span>
                  </div>
                );
              })}
              {messages.length === 0 && (
                <p className="py-6 text-center text-sm text-[#64748B]">
                  Tulis pesan pertama Anda di bawah, atau tap salah satu pertanyaan cepat.
                </p>
              )}
              {messages.length > 0 &&
                messages[messages.length - 1].role === "visitor" &&
                messages.some((m) => m.role === "auto" || m.role === "admin") && (
                  <p className="rounded-2xl bg-[#EAF4EF] px-3.5 py-2.5 text-center text-[11px] font-semibold text-[#075B43]">
                    Pesan Anda sudah diterima. Mohon tunggu balasan Super Admin di percakapan ini.
                  </p>
                )}
            </>
          )}

          {/* Quick reply chips */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {QUICK_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => startWithQuick(q)}
                className="min-h-[36px] rounded-full border border-[#075B43]/25 bg-white px-3 text-[11px] font-bold text-[#075B43] shadow-sm transition-colors hover:bg-[#075B43] hover:text-white"
              >
                {q}
              </button>
            ))}
          </div>

          {session && (
            <p className="text-center text-[10px] text-[#94A3B8]">
              Terhubung sejak {fmtWita(session.createdAt)} • Terakhir aktif {fmtWita(session.updatedAt, false)}
            </p>
          )}
        </div>

        {/* Kotak pesan */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendText(draft);
          }}
          className="border-t border-[#172B25]/8 bg-white px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <div className="flex items-end gap-2">
            <label htmlFor="livechat-input" className="sr-only">
              Tulis pesan Anda
            </label>
            <textarea
              id="livechat-input"
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendText(draft);
                }
              }}
              rows={1}
              maxLength={2000}
              placeholder="Tulis pesan… (Enter untuk kirim)"
              className="max-h-[96px] min-h-[44px] flex-1 resize-none rounded-2xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 py-2.5 text-sm outline-none placeholder:text-[#94A3B8] focus:border-[#059669] focus:bg-white focus:ring-4 focus:ring-[#059669]/10"
            />
            <button
              type="submit"
              aria-label="Kirim pesan"
              disabled={!draft.trim() || sending}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#075B43] text-white shadow-sm transition-opacity hover:bg-[#047857] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          {onNavigate && (
            <p className="mt-2 text-center text-[10px] text-[#94A3B8]">
              Butuh peta jadwal? Buka menu Cuaca Laut &amp; Jadwal Kapal di aplikasi ini.
            </p>
          )}
          {sending && (
            <p className="mt-1.5 text-center text-[11px] font-semibold text-[#64748B]">Mengirim…</p>
          )}
          {errorMsg && (
            <p role="alert" className="mt-1.5 text-center text-[11px] font-semibold text-rose-600">{errorMsg}</p>
          )}
        </form>
      </div>
    </div>
  );
}
