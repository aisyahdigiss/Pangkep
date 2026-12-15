import { useEffect, useState } from "react";
import { Mountain, Store, X } from "lucide-react";
import { LiveChatDrawer } from "./LiveChatDrawer";
import {
  countUnreadAdmin,
  fetchMySession,
  getMySessionId,
  subscribeSessions,
} from "../lib/liveChat";
import type { AppPage } from "../types";

interface DaengUdaMascotProps {
  onNavigate: (
    page: AppPage,
    opts?: {
      kind?: string;
      category?: string;
      q?: string;
      region?: string;
      localGemsOnly?: boolean;
    }
  ) => void;
}

const GREETING =
  "Tabe'! Lihat 5 pesona Pangkep di atas? Klik aku kapan saja kalau butuh petunjuk hidden gem atau UMKM lokal!";

export function DaengUdaMascot({ onNavigate }: DaengUdaMascotProps) {
  const [bubbleOpen, setBubbleOpen] = useState(true);
  const [message, setMessage] = useState(GREETING);
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadAdmin, setUnreadAdmin] = useState(0);

  useEffect(() => {
    const onAsk = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      setMessage(detail?.message || GREETING);
      setBubbleOpen(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBubbleOpen(false);
    };
    window.addEventListener("pangkephub:daeng-uda", onAsk);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pangkephub:daeng-uda", onAsk);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // Badge balasan admin yang belum dibaca pada sesi saya, sinkron dari server.
  useEffect(() => {
    let cancelled = false;
    const sync = () => {
      if (!getMySessionId()) {
        setUnreadAdmin(0);
        return;
      }
      fetchMySession()
        .then((mine) => {
          if (!cancelled) setUnreadAdmin(countUnreadAdmin(mine));
        })
        .catch(() => {
          // Polling berikutnya mencoba lagi.
        });
    };
    sync();
    const stop = subscribeSessions(sync, true);
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  const handleToggle = () => {
    setChatOpen(true);
    setUnreadAdmin(0);
    setMessage(GREETING);
  };

  const handleAction = (
    page: AppPage,
    opts?: {
      kind?: string;
      category?: string;
      q?: string;
      region?: string;
      localGemsOnly?: boolean;
    }
  ) => {
    setBubbleOpen(false);
    setMessage(GREETING);
    onNavigate(page, opts);
  };

  return (
    <>
    <div className="pointer-events-none fixed right-4 bottom-[88px] z-40 flex flex-col items-end gap-3 sm:right-6 lg:bottom-6">
      {/* Speech bubble with quick actions */}
      {bubbleOpen && (
        <div
          role="status"
          aria-live="polite"
          className="pk-bubble pk-bubble-in pointer-events-auto w-[min(308px,calc(100vw-2rem))] rounded-3xl rounded-br-lg p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FB923C] opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#F97316]" />
              </span>
              <p className="text-[10px] font-extrabold tracking-[0.16em] text-[#F97316] uppercase">
                Daeng Uda{" "}
                <span className="pk-muted font-bold tracking-[0.06em] normal-case">
                  · Pemandu Pangkep
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBubbleOpen(false)}
              aria-label="Tutup pesan Daeng Uda"
              className="pk-icon-btn -mt-1.5 -mr-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="pk-heading mt-2 text-[13px] leading-relaxed font-medium">
            {message}
          </p>

          <div className="mt-3.5 grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() =>
                handleAction("explore", {
                  kind: "destination",
                  localGemsOnly: true,
                })
              }
              className="pk-bubble-chip-ask inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3 text-xs font-bold transition-all active:scale-[0.99]"
            >
              <Mountain className="h-4 w-4 shrink-0" />
              <span>Cari Hidden Gem Karst</span>
            </button>
            <button
              type="button"
              onClick={() => handleAction("explore", { kind: "umkm" })}
              className="pk-bubble-chip-umkm inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3 text-xs font-bold transition-all active:scale-[0.99]"
            >
              <Store className="h-4 w-4 shrink-0" />
              <span>Jelajah UMKM Pangkep</span>
            </button>
          </div>
        </div>
      )}

      {/* Mascot badge: Udang Windu ber-Passapu dengan tas selempang penjelajah */}
      <button
        type="button"
        onClick={handleToggle}
        aria-label={
          unreadAdmin > 0
            ? `Buka live chat Daeng Uda, ${unreadAdmin} balasan admin baru`
            : "Buka live chat Daeng Uda"
        }
        aria-expanded={chatOpen}
        title="Daeng Uda — Live Chat Pusat Bantuan"
        className="pointer-events-auto relative h-[78px] w-[78px] rounded-full transition-transform duration-200 hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--pk-bg)]"
      >
        <span
          aria-hidden="true"
          className="pk-uda-glow uda-float absolute -inset-2.5 rounded-full"
        />
        <span className="pk-uda-badge uda-float relative flex h-full w-full items-center justify-center rounded-full p-[3px]">
          <span className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#06201B] shadow-[inset_0_2px_12px_rgba(0,0,0,0.5)]">
            <svg
              viewBox="0 0 120 120"
              aria-hidden="true"
              className="h-[68px] w-[68px] overflow-visible"
            >
              <defs>
                <radialGradient id="udaHead" cx="36%" cy="28%" r="82%">
                  <stop offset="0%" stopColor="#FFD8A8" />
                  <stop offset="38%" stopColor="#FDBA74" />
                  <stop offset="76%" stopColor="#FB923C" />
                  <stop offset="100%" stopColor="#EA580C" />
                </radialGradient>
                <linearGradient id="udaBody" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FDBA74" />
                  <stop offset="55%" stopColor="#F97316" />
                  <stop offset="100%" stopColor="#C2410C" />
                </linearGradient>
                <linearGradient id="udaPassapu" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#881337" />
                  <stop offset="50%" stopColor="#BE123C" />
                  <stop offset="100%" stopColor="#881337" />
                </linearGradient>
                <linearGradient id="udaBag" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#2DD4BF" />
                  <stop offset="100%" stopColor="#0D9488" />
                </linearGradient>
              </defs>

              {/* Antennae */}
              <path
                d="M47 39 Q 24 8, 8 24"
                fill="none"
                stroke="#FED7AA"
                strokeWidth="2.6"
                strokeLinecap="round"
                className="uda-wave-left"
                style={{ transformOrigin: "47px 39px" }}
              />
              <path
                d="M73 39 Q 96 8, 112 24"
                fill="none"
                stroke="#FED7AA"
                strokeWidth="2.6"
                strokeLinecap="round"
                className="uda-wave-right"
                style={{ transformOrigin: "73px 39px" }}
              />
              <circle cx="8" cy="24" r="2.4" fill="#FDBA74" className="uda-wave-left" style={{ transformOrigin: "47px 39px" }} />
              <circle cx="112" cy="24" r="2.4" fill="#FDBA74" className="uda-wave-right" style={{ transformOrigin: "73px 39px" }} />

              {/* Tail fan */}
              <path d="M49 94 L34 109 L58 104 L62 96 Z" fill="#EA580C" />
              <path d="M71 94 L86 109 L62 104 L58 96 Z" fill="#F97316" />
              <path d="M52 98 L40 106 M68 98 L80 106" stroke="#FED7AA" strokeWidth="1.4" strokeLinecap="round" opacity="0.6" />

              {/* Little legs */}
              <path d="M44 88 L38 94 M48 92 L44 98 M76 88 L82 94 M72 92 L76 98" stroke="#FB923C" strokeWidth="2.6" strokeLinecap="round" />

              {/* Claws */}
              <path
                d="M37 67 Q 21 59, 25 47"
                fill="none"
                stroke="#FB923C"
                strokeWidth="4.2"
                strokeLinecap="round"
                className="uda-wave-left"
                style={{ transformOrigin: "37px 67px" }}
              />
              <path
                d="M83 67 Q 99 59, 95 47"
                fill="none"
                stroke="#FB923C"
                strokeWidth="4.2"
                strokeLinecap="round"
                className="uda-wave-right"
                style={{ transformOrigin: "83px 67px" }}
              />

              {/* Body */}
              <ellipse cx="60" cy="82" rx="21" ry="15.5" fill="url(#udaBody)" />
              <path d="M41 78 Q 60 84, 79 78" fill="none" stroke="#FFEDD5" strokeWidth="1.8" opacity="0.65" />
              <path d="M43 87 Q 60 93, 77 87" fill="none" stroke="#FFEDD5" strokeWidth="1.8" opacity="0.55" />

              {/* Explorer sling strap + mini bag */}
              <path
                d="M80 62 Q 68 76, 53 86"
                fill="none"
                stroke="#0D9488"
                strokeWidth="3.4"
                strokeLinecap="round"
              />
              <path
                d="M80 62 Q 68 76, 53 86"
                fill="none"
                stroke="#99F6E4"
                strokeWidth="0.9"
                strokeLinecap="round"
                strokeDasharray="2 3"
                opacity="0.8"
              />
              <rect x="37" y="82" width="20" height="15" rx="4.5" fill="url(#udaBag)" stroke="#99F6E4" strokeWidth="1" />
              <path d="M37.5 87 Q 47 91, 56.5 87" fill="none" stroke="#0F766E" strokeWidth="1.6" opacity="0.85" />
              <circle cx="47" cy="89.5" r="1.8" fill="#FBBF24" stroke="#78350F" strokeWidth="0.6" />

              {/* Head */}
              <circle cx="60" cy="53" r="23" fill="url(#udaHead)" />
              <ellipse cx="50" cy="39" rx="7" ry="3.2" fill="#FFFFFF" opacity="0.22" transform="rotate(-24 50 39)" />

              {/* Passapu Bugis-Makassar */}
              <path d="M37 43 Q 60 33, 83 43 L 81 32.5 Q 60 22, 39 32.5 Z" fill="url(#udaPassapu)" stroke="#FACC15" strokeWidth="1.2" />
              <path d="M38 39.5 Q 60 29.5, 82 39.5" fill="none" stroke="#FDE68A" strokeWidth="1.5" opacity="0.9" />
              <path d="M41 36.4 L45 34.6 L49 35.8 L53 33.2 L57 34.4 L60 31.6 L63 34.4 L67 33.2 L71 35.8 L75 34.6 L79 36.4" fill="none" stroke="#FACC15" strokeWidth="1" opacity="0.85" />
              <polygon points="52,29.5 60,16 68,29.5" fill="#9F1239" stroke="#FACC15" strokeWidth="1.5" strokeLinejoin="round" />
              <circle cx="60" cy="24.5" r="1.6" fill="#FDE68A" />

              {/* Eyes */}
              <g className="uda-blink" style={{ transformOrigin: "60px 53px" }}>
                <circle cx="50" cy="51.5" r="6.2" fill="#FFFFFF" />
                <circle cx="51" cy="51.8" r="3.3" fill="#1E1B4B" />
                <circle cx="52.2" cy="50.2" r="1.25" fill="#FFFFFF" />
                <circle cx="70" cy="51.5" r="6.2" fill="#FFFFFF" />
                <circle cx="69" cy="51.8" r="3.3" fill="#1E1B4B" />
                <circle cx="70.2" cy="50.2" r="1.25" fill="#FFFFFF" />
              </g>

              {/* Cheeks & smile */}
              <ellipse cx="42.5" cy="58" rx="3.6" ry="2.1" fill="#FDA4AF" opacity="0.8" />
              <ellipse cx="77.5" cy="58" rx="3.6" ry="2.1" fill="#FDA4AF" opacity="0.8" />
              <path
                d="M54 59.5 Q 60 66, 66 59.5"
                fill="none"
                stroke="#7C2D12"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            </svg>
          </span>
        </span>

        <span className="absolute top-0.5 right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#06201B] bg-[#34D399]" />
        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full border border-white/15 bg-[#0B1120]/95 px-2.5 py-0.5 text-[8px] font-extrabold tracking-[0.14em] whitespace-nowrap text-white uppercase shadow-lg">
          Daeng Uda
        </span>
        {unreadAdmin > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-rose-600 px-1.5 text-[11px] font-extrabold text-white shadow-lg ring-2 ring-white"
          >
            {unreadAdmin > 9 ? "9+" : unreadAdmin}
          </span>
        )}
      </button>
    </div>

    <LiveChatDrawer
      open={chatOpen}
      onClose={() => setChatOpen(false)}
      onMarkRead={() => setUnreadAdmin(0)}
      onNavigate={(page) => onNavigate(page as AppPage)}
    />
    </>
  );
}
