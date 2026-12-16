import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  CheckCircle2,
  Download,
  MessageCircle,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { getAdminAuthToken as getAdminToken } from "../api";
import {
  chatStatusLabel,
  deleteSessionRemote,
  fetchAllSessions,
  fmtWita,
  lastMessage,
  markSessionDoneRemote,
  sendMessageRemote,
  subscribeSessions,
  topTopic,
  type ChatSession,
  type ChatStatus,
} from "../lib/liveChat";

type StatusFilter = "all" | ChatStatus;

const QUICK_TEMPLATES: Array<{ label: string; text: string }> = [
  {
    label: "Sapa & balas cepat",
    text: "Tabe', terima kasih sudah menghubungi ExplorePangkep. Admin siap membantu — silakan lanjutkan pertanyaan Anda di sini.",
  },
  {
    label: "Info jadwal kapal",
    text: "Untuk jadwal kapal hari ini, cek menu Cuaca Laut & Jadwal Kapal di aplikasi: ada jam berangkat dari Maccini Baji, tarif, dan status laut real-time. Berangkat pagi biasanya paling aman.",
  },
  {
    label: "Rekomendasi wisata",
    text: "Rekomendasi: Taman Batu & Danau Hijau Balocci untuk karst, Leang Lonrong untuk berenang, Kapoposang untuk snorkeling. Datang pagi/sore dan pakai sepatu anti-selip ya.",
  },
  {
    label: "Daftar UMKM",
    text: "Daftar UMKM gratis lewat menu Kontribusi Masyarakat: isi nama usaha, kecamatan, dan nomor WhatsApp penjual. Setelah terverifikasi, toko Anda tampil dan bisa dipesan via WhatsApp.",
  },
  {
    label: "Minta maaf & lanjutkan",
    text: "Mohon maaf atas keterlambatannya. Boleh diulang singkat keperluannya? Admin baca dan balas di percakapan ini juga.",
  },
];

function csvCell(v: string): string {
  return '"' + v.replace(/"/g, '""') + '"';
}

function downloadFile(name: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface AdminLiveChatSectionProps {
  onNotify: (msg: string, type?: "success" | "error") => void;
  onChatSeen?: () => void;
}

export function AdminLiveChatSection({ onNotify, onChatSeen }: AdminLiveChatSectionProps) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [showTemplates, setShowTemplates] = useState(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">(
    () => (typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported")
  );

  // Ambil dari server + polling 3 detik agar chat antar perangkat sinkron.
  useEffect(() => {
    let cancelled = false;
    const sync = () => {
      fetchAllSessions(getAdminToken())
        .then((rows) => {
          if (cancelled) return;
          setSessions(rows);
          setLoading(false);
          setLoadError("");
          onChatSeen?.();
        })
        .catch((err) => {
          if (cancelled) return;
          setLoading(false);
          setLoadError(err instanceof Error ? err.message : "Gagal memuat chat dari server.");
        });
    };
    sync();
    const stop = subscribeSessions(sync, true);
    return () => {
      cancelled = true;
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onChatSeen]);

  const stats = useMemo(() => {
    const pending = sessions.filter((s) => s.status === "pending").length;
    const replied = sessions.filter((s) => s.status === "replied").length;
    const done = sessions.filter((s) => s.status === "done").length;
    return {
      total: sessions.length,
      pending,
      replied,
      done,
      active: pending + replied,
      top: topTopic(sessions),
    };
  }, [sessions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sessions.filter((s) => {
      if (filter !== "all" && s.status !== filter) return false;
      if (!q) return true;
      if (s.visitorName.toLowerCase().includes(q)) return true;
      if (s.id.toLowerCase().includes(q)) return true;
      return s.messages.some((m) => m.text.toLowerCase().includes(q));
    });
  }, [sessions, query, filter]);

  const selected =
    sessions.find((s) => s.id === selectedId) ?? filtered[0] ?? sessions[0] ?? null;

  useEffect(() => {
    if (selected && selected.id !== selectedId) setSelectedId(selected.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered]);

  const handleReply = async () => {
    if (!selected || !draft.trim() || busy) return;
    setBusy(true);
    try {
      await sendMessageRemote(selected.id, "admin", draft, getAdminToken());
      const rows = await fetchAllSessions(getAdminToken());
      setSessions(rows);
      setDraft("");
      setShowTemplates(false);
      onNotify(`Balasan terkirim ke ${selected.visitorName}.`, "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal mengirim balasan.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDone = async () => {
    if (!selected || busy) return;
    setBusy(true);
    try {
      await markSessionDoneRemote(selected.id, getAdminToken());
      const rows = await fetchAllSessions(getAdminToken());
      setSessions(rows);
      onNotify(`Sesi ${selected.id} ditandai selesai.`, "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menandai sesi selesai.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!selected || busy) return;
    if (!window.confirm(`Hapus riwayat chat ${selected.visitorName} (${selected.id})? Tindakan ini tidak bisa dibatalkan.`)) return;
    setBusy(true);
    try {
      await deleteSessionRemote(selected.id, getAdminToken());
      const rows = await fetchAllSessions(getAdminToken());
      setSessions(rows);
      setSelectedId(rows[0]?.id ?? null);
      onNotify("Riwayat chat dihapus.", "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Gagal menghapus riwayat chat.", "error");
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    const rows: string[][] = [
      ["ID Sesi", "Nama Pengunjung", "Topik", "Status", "Waktu (WITA)", "Pengirim", "Isi Pesan"],
    ];
    const sorted = [...sessions].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    for (const s of sorted) {
      for (const m of s.messages) {
        const sender =
          m.role === "visitor" ? s.visitorName : m.role === "admin" ? "Super Admin" : "Daeng Uda (Auto)";
        rows.push([
          s.id,
          s.visitorName,
          s.topic,
          chatStatusLabel(s.status),
          fmtWita(m.at),
          sender,
          m.text.replace(/\s+/g, " ").trim(),
        ]);
      }
      if (s.messages.length === 0) {
        rows.push([s.id, s.visitorName, s.topic, chatStatusLabel(s.status), fmtWita(s.createdAt), "-", "-"]);
      }
    }
    const csv = "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
    downloadFile("rekap-live-chat-explorepangkep.csv", csv, "text/csv;charset=utf-8");
    onNotify("Rekap chat (.csv) terunduh.", "success");
  };

  const exportJson = () => {
    const payload = {
      app: "ExplorePangkep",
      exportedAtWita: fmtWita(new Date().toISOString()),
      totalSessions: sessions.length,
      sessions: [...sessions]
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((s) => ({
          sessionId: s.id,
          visitorName: s.visitorName,
          topic: s.topic,
          status: chatStatusLabel(s.status),
          createdAtWita: fmtWita(s.createdAt),
          updatedAtWita: fmtWita(s.updatedAt),
          messages: s.messages.map((m) => ({
            timeWita: fmtWita(m.at),
            sender: m.role === "visitor" ? s.visitorName : m.role === "admin" ? "Super Admin" : "Daeng Uda (Auto-Reply)",
            role: m.role,
            text: m.text,
          })),
        })),
    };
    downloadFile("rekap-live-chat-explorepangkep.json", JSON.stringify(payload, null, 2), "application/json");
    onNotify("Rekap chat (.json) terunduh.", "success");
  };

  const enableBrowserNotification = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    try {
      const permission = await Notification.requestPermission();
      setNotifPermission(permission);
      onNotify(
        permission === "granted"
          ? "Notifikasi browser aktif. Admin akan diberi tahu saat ada pesan masuk."
          : "Izin notifikasi browser belum diberikan.",
        permission === "granted" ? "success" : "error"
      );
    } catch {
      onNotify("Gagal meminta izin notifikasi browser.", "error");
    }
  };

  const statusBadge = (st: ChatStatus) => {
    if (st === "pending")
      return "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20";
    if (st === "replied") return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20";
    return "bg-[#F1F5F9] text-[#64748B] ring-1 ring-[#64748B]/20";
  };

  return (
    <div className="space-y-4">
      {/* 4 kartu ringkasan */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Total Sesi Percakapan", val: stats.total },
          { label: "Chat Aktif / Belum Dibalas", val: `${stats.active} aktif · ${stats.pending} belum` },
          { label: "Chat Selesai / Terjawab", val: `${stats.done} selesai · ${stats.replied} terjawab` },
          { label: "Topik Paling Sering Ditanyakan", val: stats.top },
        ].map((c) => (
          <div key={c.label} className="rounded-2xl border border-[#172B25]/8 bg-white p-4">
            <p className="text-[11px] font-bold tracking-wide text-[#64748B] uppercase">{c.label}</p>
            <p className="mt-1.5 text-lg leading-snug font-extrabold text-[#075B43]">{c.val}</p>
          </div>
        ))}
      </div>

      {/* Pencarian + filter + export */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#172B25]/8 bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama pengunjung, ID sesi, atau isi pesan…"
              aria-label="Cari history chat"
              className="h-11 w-full rounded-xl border border-[#172B25]/12 bg-[#FAFAFC] pr-3 pl-10 text-sm outline-none placeholder:text-[#94A3B8] focus:border-[#059669] focus:bg-white focus:ring-4 focus:ring-[#059669]/10"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {notifPermission === "default" && (
              <button
                type="button"
                onClick={() => void enableBrowserNotification()}
                className="inline-flex min-h-[11px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
              >
                <Bell className="h-4 w-4" /> Aktifkan Notifikasi Browser
              </button>
            )}
            {notifPermission === "granted" && (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-700">
                <Bell className="h-4 w-4" /> Notifikasi browser aktif
              </span>
            )}
            <button
              type="button"
              onClick={exportCsv}
              disabled={sessions.length === 0}
              className="inline-flex min-h-[11px] items-center gap-1.5 rounded-xl bg-[#075B43] px-3.5 py-2.5 text-xs font-bold text-white hover:bg-[#047857] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download className="h-4 w-4" /> Download Rekap Chat (.CSV)
            </button>
            <button
              type="button"
              onClick={exportJson}
              disabled={sessions.length === 0}
              className="inline-flex min-h-[11px] items-center gap-1.5 rounded-xl border border-[#075B43]/30 bg-[#EAF4EF] px-3.5 py-2.5 text-xs font-bold text-[#075B43] hover:bg-[#075B43] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download className="h-4 w-4" /> (.JSON)
            </button>
          </div>
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {[
            { id: "all" as const, label: "Semua History" },
            { id: "pending" as const, label: "Belum Dibalas" },
            { id: "replied" as const, label: "Sudah Dibalas" },
            { id: "done" as const, label: "Selesai" },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
              className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-full border px-3.5 text-xs font-bold ${
                filter === f.id
                  ? "border-[#075B43] bg-[#075B43] text-white"
                  : "border-[#172B25]/10 bg-white text-[#64748B]"
              }`}
            >
              {f.label}
            </button>
          ))}
          <span className="ml-auto hidden shrink-0 items-center gap-1.5 text-[11px] font-semibold text-emerald-700 sm:inline-flex">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            Live • server • tersinkron antar perangkat
          </span>
        </div>
      </div>

      {loading && sessions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#172B25]/15 bg-white p-8 text-center">
          <p className="text-sm font-bold text-[#172B25]">Memuat chat dari server…</p>
        </div>
      ) : loadError && sessions.length === 0 ? (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center">
          <p className="text-sm font-bold text-rose-700">Gagal memuat chat</p>
          <p className="mt-1 text-xs text-rose-600">{loadError}</p>
        </div>
      ) : sessions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#172B25]/15 bg-white p-8 text-center">
          <MessageCircle className="mx-auto h-8 w-8 text-[#059669]" />
          <p className="mt-2 text-sm font-bold text-[#172B25]">Belum ada sesi live chat</p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#64748B]">
            Saat pengunjung menekan maskot Daeng Uda dan mengirim pesan, sesi akan langsung muncul di sini secara real-time — tanpa refresh.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Daftar sesi */}
          <div className="lg:col-span-5">
            <div className="space-y-2">
              {filtered.length === 0 && (
                <p className="rounded-2xl border border-dashed border-[#172B25]/15 bg-white p-5 text-center text-xs text-[#64748B]">
                  Tidak ada sesi yang cocok dengan pencarian/filter.
                </p>
              )}
              {filtered.map((s) => {
                const last = lastMessage(s);
                const active = selected?.id === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(s.id);
                      setDraft("");
                      setShowTemplates(false);
                    }}
                    aria-pressed={active}
                    className={`w-full rounded-2xl border p-3.5 text-left transition-colors ${
                      active
                        ? "border-[#059669] bg-[#F0FDF6] ring-2 ring-[#059669]/15"
                        : "border-[#172B25]/8 bg-white hover:border-[#059669]/40"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 truncate text-sm font-extrabold text-[#172B25]">{s.visitorName}</p>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${statusBadge(s.status)}`}>
                        {chatStatusLabel(s.status)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                      {s.id} · {fmtWita(s.updatedAt)} · Topik: {s.topic}
                    </p>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#475569]">
                      {last ? last.text : "Sesi dibuka, belum ada pesan."}
                    </p>
                    <p className="mt-1 text-[11px] font-semibold text-[#64748B]">
                      {s.messages.length} pesan
                      {s.status === "pending" && s.messages.some((m) => m.role === "visitor") ? " · menunggu balasan admin" : ""}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Detail percakapan + balas */}
          <div className="lg:col-span-7">
            {selected ? (
              <div className="flex max-h-[78dvh] flex-col overflow-hidden rounded-2xl border border-[#172B25]/8 bg-white lg:sticky lg:top-4">
                <div className="flex flex-wrap items-center gap-2 border-b border-[#172B25]/8 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-extrabold text-[#172B25]">
                      {selected.visitorName} <span className="font-semibold text-[#94A3B8]">· {selected.id}</span>
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      Topik: {selected.topic} · Mulai {fmtWita(selected.createdAt)} · {selected.messages.length} pesan
                    </p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${statusBadge(selected.status)}`}>
                    {chatStatusLabel(selected.status)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDone()}
                    disabled={selected.status === "done" || busy}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#075B43] px-3 text-[11px] font-bold text-white hover:bg-[#047857] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Tandai Selesai
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete()}
                    disabled={busy}
                    aria-label="Hapus riwayat sesi ini"
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-[11px] font-bold text-rose-700 hover:bg-rose-600 hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Hapus Riwayat
                  </button>
                </div>

                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#F8FAF9] px-4 py-4">
                  {selected.messages.length === 0 && (
                    <p className="py-6 text-center text-xs text-[#64748B]">Sesi ini belum berisi pesan.</p>
                  )}
                  {selected.messages.map((m) => {
                    if (m.role === "visitor") {
                      return (
                        <div key={m.id} className="flex flex-col items-start">
                          <div className="max-w-[88%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#172B25] shadow-sm ring-1 ring-[#172B25]/6">
                            <p className="mb-1 text-[10px] font-extrabold tracking-wide text-[#075B43] uppercase">
                              {selected.visitorName}
                            </p>
                            <p className="whitespace-pre-wrap">{m.text}</p>
                          </div>
                          <span className="mt-1 text-[10px] text-[#94A3B8]">{fmtWita(m.at)}</span>
                        </div>
                      );
                    }
                    const isAdmin = m.role === "admin";
                    return (
                      <div key={m.id} className="flex flex-col items-end">
                        <div
                          className={`max-w-[88%] rounded-2xl rounded-br-md px-3.5 py-2.5 text-sm leading-relaxed shadow-sm ${
                            isAdmin
                              ? "bg-[#FFFBEB] text-[#172B25] ring-1 ring-amber-300/60"
                              : "bg-white text-[#172B25] ring-1 ring-[#172B25]/6"
                          }`}
                        >
                          <p className="mb-1 text-[10px] font-extrabold tracking-wide uppercase">
                            {isAdmin ? (
                              <span className="text-amber-700">Super Admin</span>
                            ) : (
                              <span className="text-[#F97316]">Daeng Uda • Auto-Reply</span>
                            )}
                          </p>
                          <p className="whitespace-pre-wrap">{m.text}</p>
                        </div>
                        <span className="mt-1 text-[10px] text-[#94A3B8]">{fmtWita(m.at)}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Template cepat */}
                {showTemplates && (
                  <div className="border-t border-[#172B25]/8 bg-white px-4 pt-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-[#075B43] uppercase">
                      <Sparkles className="h-3.5 w-3.5" /> Template Balasan Cepat
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {QUICK_TEMPLATES.map((t) => (
                        <button
                          key={t.label}
                          type="button"
                          onClick={() => setDraft(t.text)}
                          className="min-h-[36px] rounded-full border border-[#075B43]/25 bg-[#EAF4EF] px-3 text-[11px] font-bold text-[#075B43] hover:bg-[#075B43] hover:text-white"
                        >
                          {t.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setShowTemplates(false)}
                        aria-label="Tutup template"
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#172B25]/10 bg-white px-3 text-[11px] font-bold text-[#64748B]"
                      >
                        <X className="h-3.5 w-3.5" /> Tutup
                      </button>
                    </div>
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleReply();
                  }}
                  className="border-t border-[#172B25]/8 bg-white px-4 py-3"
                >
                  <div className="flex items-end gap-2">
                    <div className="min-w-0 flex-1">
                      <label htmlFor="admin-chat-reply" className="sr-only">
                        Balas sebagai Super Admin
                      </label>
                      <textarea
                        id="admin-chat-reply"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        rows={2}
                        maxLength={2000}
                        placeholder={`Balas ${selected.visitorName} sebagai Super Admin…`}
                        className="w-full resize-none rounded-2xl border border-[#172B25]/12 bg-[#F8FAF9] px-3.5 py-2.5 text-sm outline-none placeholder:text-[#94A3B8] focus:border-[#059669] focus:bg-white focus:ring-4 focus:ring-[#059669]/10"
                      />
                    </div>
                    <div className="flex shrink-0 flex-col gap-1.5">
                      <button
                        type="submit"
                        disabled={!draft.trim() || busy}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#075B43] px-3.5 text-xs font-bold text-white hover:bg-[#047857] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Send className="h-3.5 w-3.5" /> Kirim Balasan
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowTemplates((v) => !v)}
                        aria-expanded={showTemplates}
                        className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-[#075B43]/25 bg-[#EAF4EF] px-3 text-[11px] font-bold text-[#075B43] hover:bg-[#075B43] hover:text-white"
                      >
                        <Sparkles className="h-3.5 w-3.5" /> Template Balasan Cepat
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            ) : (
              <p className="rounded-2xl border border-dashed border-[#172B25]/15 bg-white p-6 text-center text-xs text-[#64748B]">
                Pilih sesi di daftar untuk melihat seluruh riwayat percakapan.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
