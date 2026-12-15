import { useEffect, useRef, useState } from "react";
import { Mountain, Sparkles, Store, X } from "lucide-react";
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
  "Tabe'! Selamat datang di Pangkep. Klik aku kalau butuh petunjuk hidden gem, UMKM lokal, atau teman ngobrol soal rencana perjalanan.";

export function DaengUdaMascot({ onNavigate }: DaengUdaMascotProps) {
  const [bubbleOpen, setBubbleOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [message, setMessage] = useState(GREETING);
  const autoDismissRef = useRef<number | null>(null);

  const clearAutoDismiss = () => {
    if (autoDismissRef.current !== null) {
      window.clearTimeout(autoDismissRef.current);
      autoDismissRef.current = null;
    }
  };

  const closeBubble = () => {
    clearAutoDismiss();
    setBubbleOpen(false);
    setMenuOpen(false);
  };

  const showMenu = () => {
    clearAutoDismiss();
    setMessage("Mau Daeng Uda antar ke mana hari ini?");
    setBubbleOpen(true);
    setMenuOpen(true);
  };

  const showGreeting = () => {
    clearAutoDismiss();
    setMessage(GREETING);
    setBubbleOpen(true);
    setMenuOpen(false);
    autoDismissRef.current = window.setTimeout(() => {
      setBubbleOpen(false);
    }, 6500);
  };

  useEffect(() => {
    showGreeting();
    return clearAutoDismiss;
  }, []);

  useEffect(() => {
    if (!bubbleOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeBubble();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bubbleOpen]);

  const handleToggle = () => {
    if (bubbleOpen && menuOpen) {
      closeBubble();
    } else {
      showMenu();
    }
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
    closeBubble();
    onNavigate(page, opts);
  };

  return (
    <div className="fixed right-4 bottom-[84px] z-40 flex flex-col items-end gap-2.5 sm:right-6 lg:bottom-6">
      {/* Bubble */}
      {bubbleOpen && (
        <div
          role="status"
          aria-live="polite"
          className="w-[min(272px,calc(100vw-2rem))] rounded-2xl rounded-br-none border border-[#075B43]/18 bg-white/95 p-3.5 text-xs leading-relaxed text-[#172B25] shadow-[0_18px_44px_-20px_rgba(7,91,67,0.55)] backdrop-blur-md"
        >
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-bold text-[#C2410C]">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-orange-500 opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-orange-500" />
              </span>
              Daeng Uda • Pemandu Pangkep
            </span>
            <button
              type="button"
              onClick={closeBubble}
              aria-label="Tutup pesan Daeng Uda"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#64748B] transition-colors hover:bg-[#EAF4EF] hover:text-[#075B43]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p>{message}</p>

          {menuOpen && (
            <div className="mt-3 flex flex-col gap-1.5 border-t border-[#172B25]/8 pt-2.5">
              <button
                type="button"
                onClick={() =>
                  handleAction("explore", {
                    kind: "destination",
                    localGemsOnly: true,
                  })
                }
                className="flex min-h-[38px] w-full items-center gap-2 rounded-xl bg-[#EAF4EF] px-2.5 py-1.5 text-left text-xs font-semibold text-[#075B43] transition-colors hover:bg-[#D1FAE5]"
              >
                <Mountain className="h-3.5 w-3.5 shrink-0" />
                Cari Hidden Gem Karst
              </button>
              <button
                type="button"
                onClick={() => handleAction("explore", { kind: "umkm" })}
                className="flex min-h-[38px] w-full items-center gap-2 rounded-xl bg-[#FFF7ED] px-2.5 py-1.5 text-left text-xs font-semibold text-[#C2410C] transition-colors hover:bg-[#FFEDD5]"
              >
                <Store className="h-3.5 w-3.5 shrink-0" />
                Jelajah UMKM Pangkep
              </button>
              <button
                type="button"
                onClick={() => handleAction("assistant")}
                className="flex min-h-[38px] w-full items-center gap-2 rounded-xl bg-[#F5F5F0] px-2.5 py-1.5 text-left text-xs font-semibold text-[#172B25] transition-colors hover:bg-[#EAF4EF] hover:text-[#075B43]"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                Tanya Asisten Perjalanan
              </button>
            </div>
          )}
        </div>
      )}

      {/* Mascot Button: Udang Windu ber-Passapu */}
      <button
        type="button"
        onClick={handleToggle}
        aria-label={
          bubbleOpen && menuOpen
            ? "Tutup menu Daeng Uda"
            : "Buka panduan Daeng Uda"
        }
        aria-expanded={bubbleOpen && menuOpen}
        title="Daeng Uda — Pemandu Pangkep"
        className="uda-float group relative h-[72px] w-[72px] rounded-full bg-gradient-to-tr from-orange-500 via-amber-400 to-teal-500 p-[3px] shadow-[0_14px_30px_-10px_rgba(234,88,12,0.65)] transition-transform hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#075B43] focus-visible:ring-offset-2"
      >
        <span className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#0B3B2E]">
          <svg
            viewBox="0 0 120 120"
            aria-hidden="true"
            className="h-[62px] w-[62px] overflow-visible"
          >
            <defs>
              <linearGradient id="udaPrawnGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FB923C" />
                <stop offset="50%" stopColor="#F97316" />
                <stop offset="100%" stopColor="#EA580C" />
              </linearGradient>
              <linearGradient id="udaPassapuGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#881337" />
                <stop offset="50%" stopColor="#BE123C" />
                <stop offset="100%" stopColor="#881337" />
              </linearGradient>
            </defs>

            {/* Antennae */}
            <path
              d="M45 38 Q 20 10, 8 25"
              fill="none"
              stroke="#FDBA74"
              strokeWidth="3"
              strokeLinecap="round"
              className="uda-wave-left"
              style={{ transformOrigin: "45px 38px" }}
            />
            <path
              d="M75 38 Q 100 10, 112 25"
              fill="none"
              stroke="#FDBA74"
              strokeWidth="3"
              strokeLinecap="round"
              className="uda-wave-right"
              style={{ transformOrigin: "75px 38px" }}
            />

            {/* Tail */}
            <path d="M48 92 L 36 108 L 60 102 L 84 108 L 72 92 Z" fill="#EA580C" />

            {/* Body */}
            <ellipse cx="60" cy="78" rx="22" ry="16" fill="url(#udaPrawnGrad)" />
            <path d="M40 74 Q 60 80, 80 74" fill="none" stroke="#FED7AA" strokeWidth="2" opacity="0.7" />
            <path d="M42 83 Q 60 89, 78 83" fill="none" stroke="#FED7AA" strokeWidth="2" opacity="0.7" />

            {/* Head */}
            <circle cx="60" cy="52" r="24" fill="url(#udaPrawnGrad)" />

            {/* Passapu Bugis-Makassar */}
            <path d="M35 42 Q 60 32, 85 42 L 83 33 Q 60 23, 37 33 Z" fill="url(#udaPassapuGrad)" />
            <path d="M36 39 Q 60 29, 84 39" fill="none" stroke="#FACC15" strokeWidth="1.8" />
            <polygon points="52,29 60,17 68,29" fill="#9F1239" stroke="#FACC15" strokeWidth="1.5" />

            {/* Eyes */}
            <g className="uda-blink" style={{ transformOrigin: "60px 52px" }}>
              <circle cx="50" cy="51" r="6" fill="#FFFFFF" />
              <circle cx="51" cy="51" r="3.2" fill="#0F172A" />
              <circle cx="52" cy="49.5" r="1.2" fill="#FFFFFF" />
              <circle cx="70" cy="51" r="6" fill="#FFFFFF" />
              <circle cx="69" cy="51" r="3.2" fill="#0F172A" />
              <circle cx="70" cy="49.5" r="1.2" fill="#FFFFFF" />
            </g>

            {/* Cheeks & smile */}
            <ellipse cx="43" cy="57" rx="3.5" ry="2" fill="#FDA4AF" opacity="0.75" />
            <ellipse cx="77" cy="57" rx="3.5" ry="2" fill="#FDA4AF" opacity="0.75" />
            <path
              d="M54 59 Q 60 65, 66 59"
              fill="none"
              stroke="#7C2D12"
              strokeWidth="2.5"
              strokeLinecap="round"
            />

            {/* Claws */}
            <path
              d="M36 68 Q 22 60, 26 50"
              fill="none"
              stroke="#FB923C"
              strokeWidth="4"
              strokeLinecap="round"
              className="uda-wave-left"
              style={{ transformOrigin: "36px 68px" }}
            />
            <path
              d="M84 68 Q 98 60, 94 50"
              fill="none"
              stroke="#FB923C"
              strokeWidth="4"
              strokeLinecap="round"
              className="uda-wave-right"
              style={{ transformOrigin: "84px 68px" }}
            />
          </svg>

          <span className="absolute inset-x-0 bottom-0 bg-[#075B43]/95 py-0.5 text-center text-[8px] font-extrabold tracking-wider text-white uppercase">
            Daeng Uda
          </span>
        </span>
        <span className="absolute top-0.5 right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-400" />
      </button>
    </div>
  );
}
