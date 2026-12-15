import { useEffect, useMemo, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
  type PanInfo,
} from "motion/react";
import {
  ArrowLeft,
  CheckCircle2,
  Grid2X2,
  Layers,
  MapPin,
  RotateCcw,
  Sparkles,
  Star,
  ThumbsDown,
  ThumbsUp,
  Undo2,
  X,
} from "lucide-react";
import type { Place } from "../types";

const FALLBACK_CARD_IMAGE = "/src/assets/images/rammang_rammang_hero_1797221897340.jpg";

interface PreferenceMatcherModalProps {
  places: Place[];
  likedIds: number[];
  dislikedIds: number[];
  onSetFeedback: (placeId: number, status: "like" | "dislike" | "none") => void;
  onClose: () => void;
}

interface SwipeCardProps {
  place: Place;
  isTop: boolean;
  stackIndex: number;
  onSwipe: (dir: "like" | "dislike") => void;
}

const cardVariants = {
  initial: { scale: 0.94, opacity: 0, y: 18 },
  animate: (stackIndex: number) => ({
    scale: 1 - stackIndex * 0.04,
    opacity: stackIndex > 2 ? 0 : 1 - stackIndex * 0.14,
    y: stackIndex * 10,
  }),
  exit: (dir: "like" | "dislike") => ({
    x: dir === "like" ? 360 : -360,
    opacity: 0,
    rotate: dir === "like" ? 14 : -14,
    transition: { duration: 0.24, ease: [0.16, 1, 0.3, 1] as const },
  }),
};

function SwipeDeckCard({ place, isTop, stackIndex, onSwipe }: SwipeCardProps) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 0, 220], [-10, 0, 10]);
  const likeOpacity = useTransform(x, [25, 110], [0, 1]);
  const dislikeOpacity = useTransform(x, [-110, -25], [1, 0]);
  const [imgSrc, setImgSrc] = useState(place.image_url || FALLBACK_CARD_IMAGE);

  useEffect(() => {
    setImgSrc(place.image_url || FALLBACK_CARD_IMAGE);
  }, [place.image_url]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x > 95 || info.velocity.x > 450) {
      onSwipe("like");
    } else if (info.offset.x < -95 || info.velocity.x < -450) {
      onSwipe("dislike");
    }
  };

  return (
    <motion.div
      custom={stackIndex}
      variants={cardVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      style={{
        x: isTop ? x : 0,
        rotate: isTop ? rotate : 0,
        zIndex: 20 - stackIndex,
        originY: 0.8,
      }}
      transition={{ type: "spring", stiffness: 320, damping: 28 }}
      drag={isTop ? "x" : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.65}
      onDragEnd={isTop ? handleDragEnd : undefined}
      className={`absolute inset-0 flex flex-col overflow-hidden rounded-3xl border border-[#172B25]/10 bg-white shadow-xl shadow-[#064E3B]/10 ${
        isTop ? "cursor-grab active:cursor-grabbing" : "pointer-events-none"
      }`}
    >
      {/* Photo + Drag Feedback Stamp */}
      <div className="relative h-52 shrink-0 overflow-hidden bg-[#D1FAE5]/30 sm:h-60">
        <img
          src={imgSrc}
          alt={place.name}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => {
            if (imgSrc !== FALLBACK_CARD_IMAGE) setImgSrc(FALLBACK_CARD_IMAGE);
          }}
          className="h-full w-full object-cover select-none"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />

        {isTop && (
          <>
            <motion.div
              style={{ opacity: likeOpacity }}
              className="pointer-events-none absolute top-4 left-4 flex items-center gap-1.5 rounded-xl border-2 border-[#D1FAE5] bg-[#047857]/92 px-3.5 py-1.5 text-xs font-extrabold tracking-wide text-white shadow-lg"
            >
              <ThumbsUp className="h-3.5 w-3.5" />
              <span>SUKA</span>
            </motion.div>
            <motion.div
              style={{ opacity: dislikeOpacity }}
              className="pointer-events-none absolute top-4 right-4 flex items-center gap-1.5 rounded-xl border-2 border-rose-200 bg-rose-600/92 px-3.5 py-1.5 text-xs font-extrabold tracking-wide text-white shadow-lg"
            >
              <ThumbsDown className="h-3.5 w-3.5" />
              <span>LEWATI</span>
            </motion.div>
          </>
        )}

        <div className="absolute right-4 bottom-3 left-4 flex items-center justify-between text-xs font-medium text-white/95">
          <span className="flex items-center gap-1 drop-shadow">
            <MapPin className="h-3.5 w-3.5 text-[#D1FAE5]" />
            Kec. {place.region}
          </span>
          {place.avg_rating > 0 ? (
            <span className="flex items-center gap-1 font-semibold text-white drop-shadow tabular-nums">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              {place.avg_rating.toFixed(1)}
            </span>
          ) : (
            place.is_local_gem === 1 && (
              <span className="font-semibold text-[#D1FAE5] drop-shadow">Local Gem</span>
            )
          )}
        </div>
      </div>

      {/* Card Content */}
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <p className="text-xs font-semibold text-[#047857]">
            {place.category_label}
            {place.kind === "culinary"
              ? " · Kuliner Pangkep"
              : place.kind === "umkm"
                ? " · UMKM Lokal"
                : " · Wisata"}
          </p>
          <h3 className="mt-1 line-clamp-1 text-xl font-extrabold tracking-tight text-[#172B25]">
            {place.name}
          </h3>
          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#64748B]">
            {place.description || place.summary}
          </p>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-[#172B25]/6 pt-3 text-xs text-[#64748B]">
          <span className="truncate">
            {place.price_range ||
              (place.estimated_cost_idr > 0
                ? `Est. Rp${place.estimated_cost_idr.toLocaleString("id-ID")}`
                : "Informasi terbuka")}
          </span>
          <span className="shrink-0 font-medium text-[#047857]">
            Kec. {place.region}
          </span>
        </div>
      </div>
    </motion.div>
  );
}

export function PreferenceMatcherModal({
  places,
  likedIds,
  dislikedIds,
  onSetFeedback,
  onClose,
}: PreferenceMatcherModalProps) {
  const [viewMode, setViewMode] = useState<"deck" | "grid">("deck");
  const [gridFilter, setGridFilter] = useState<"all" | "liked" | "disliked" | "unrated">("all");
  const [exitDirection, setExitDirection] = useState<"like" | "dislike">("like");
  const [history, setHistory] = useState<
    Array<{ placeId: number; prevStatus: "like" | "dislike" | "none" }>
  >([]);

  const unratedPlaces = useMemo(
    () => places.filter((p) => !likedIds.includes(p.id) && !dislikedIds.includes(p.id)),
    [places, likedIds, dislikedIds]
  );

  const ratedCount = likedIds.length + dislikedIds.length;
  const progressPct = places.length > 0 ? Math.round((ratedCount / places.length) * 100) : 0;

  const getStatus = (id: number): "like" | "dislike" | "none" => {
    if (likedIds.includes(id)) return "like";
    if (dislikedIds.includes(id)) return "dislike";
    return "none";
  };

  const handleDecision = (place: Place, status: "like" | "dislike") => {
    setExitDirection(status);
    setHistory((h) => [...h, { placeId: place.id, prevStatus: getStatus(place.id) }]);
    onSetFeedback(place.id, status);
  };

  const handleUndo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    onSetFeedback(last.placeId, last.prevStatus);
  };

  const handleResetAll = () => {
    for (const p of places) {
      onSetFeedback(p.id, "none");
    }
    setHistory([]);
    setGridFilter("all");
  };

  const frontPlace = unratedPlaces[0];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (viewMode !== "deck" || !frontPlace) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        handleDecision(frontPlace, "like");
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleDecision(frontPlace, "dislike");
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, frontPlace, history, likedIds, dislikedIds]);


  // Browser Back closes this modal instead of leaving the page (panel entry).
  useEffect(() => {
    window.history.pushState({ pkPanel: "preference" }, "", window.location.hash || window.location.pathname);
    const onPop = () => onClose();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const visibleGridPlaces = useMemo(() => {
    return places.filter((p) => {
      const st = getStatus(p.id);
      if (gridFilter === "liked") return st === "like";
      if (gridFilter === "disliked") return st === "dislike";
      if (gridFilter === "unrated") return st === "none";
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [places, likedIds, dislikedIds, gridFilter]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#064E3B]/45 p-3 backdrop-blur-sm sm:p-5"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#172B25]/10 bg-[#F8FAF9] shadow-2xl"
      >
        {/* Clean Header */}
        <div className="border-b border-[#172B25]/8 bg-white px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Kembali"
                onClick={onClose}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D1FAE5]/70 text-[#064E3B] transition-colors hover:bg-[#D1FAE5]"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div>
                <h2 className="text-base font-extrabold text-[#172B25]">
                  {viewMode === "deck" ? "Atur Kartu Minat" : "Kelola Preferensi"}
                </h2>
                <p className="text-xs text-[#64748B] tabular-nums">
                  {likedIds.length} Disukai · {dislikedIds.length} Dilewati · {unratedPlaces.length} Belum dinilai
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setViewMode((m) => (m === "deck" ? "grid" : "deck"))}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#172B25]/12 bg-white px-3.5 text-xs font-bold text-[#172B25] hover:bg-[#F8FAF9]"
              >
                {viewMode === "deck" ? (
                  <>
                    <Grid2X2 className="h-3.5 w-3.5 text-[#047857]" />
                    <span>Lihat Semua</span>
                  </>
                ) : (
                  <>
                    <Layers className="h-3.5 w-3.5 text-[#047857]" />
                    <span>Mode Kartu</span>
                  </>
                )}
              </button>
              <button
                type="button"
                aria-label="Tutup"
                onClick={onClose}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F8FAF9] text-[#64748B] hover:text-[#172B25]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Slim Progress Bar */}
          <div className="mt-3.5 flex items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#172B25]/8">
              <div
                className="h-full rounded-full bg-[#047857] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="font-mono-num text-[11px] font-bold text-[#047857] tabular-nums">
              {progressPct}%
            </span>
          </div>
        </div>

        {/* Body */}
        {viewMode === "deck" ? (
          <div className="flex flex-1 flex-col items-center justify-between overflow-y-auto px-5 py-5">
            {frontPlace ? (
              <>
                {/* Stacked Swipeable Deck */}
                <div className="relative h-[380px] w-full max-w-md sm:h-[405px]">
                  <AnimatePresence custom={exitDirection}>
                    {unratedPlaces
                      .slice(0, 3)
                      .reverse()
                      .map((place, revIdx, arr) => {
                        const stackIndex = arr.length - 1 - revIdx;
                        return (
                          <SwipeDeckCard
                            key={place.id}
                            place={place}
                            isTop={stackIndex === 0}
                            stackIndex={stackIndex}
                            onSwipe={(dir) => handleDecision(place, dir)}
                          />
                        );
                      })}
                  </AnimatePresence>
                </div>

                {/* Action Controls */}
                <div className="mt-6 w-full max-w-md space-y-2.5">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      aria-label="Urungkan pilihan terakhir"
                      disabled={history.length === 0}
                      onClick={handleUndo}
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#172B25]/12 bg-white text-[#64748B] shadow-2xs transition-colors hover:text-[#172B25] disabled:opacity-35"
                    >
                      <Undo2 className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDecision(frontPlace, "dislike")}
                      className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full border border-rose-200 bg-white px-4 text-sm font-bold text-rose-700 shadow-2xs transition-all hover:bg-rose-50 active:scale-[0.97]"
                    >
                      <ThumbsDown className="h-4 w-4 text-rose-600" />
                      <span>Kurang Cocok</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDecision(frontPlace, "like")}
                      className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#047857] px-4 text-sm font-bold text-white shadow-md shadow-[#047857]/20 transition-all hover:bg-[#064E3B] active:scale-[0.97]"
                    >
                      <ThumbsUp className="h-4 w-4" />
                      <span>Saya Suka</span>
                    </button>
                  </div>

                  <p className="text-center text-xs text-[#64748B]">
                    Geser kartu ke kanan (Suka) atau kiri (Lewati), atau gunakan tombol panah keyboard.
                  </p>
                </div>
              </>
            ) : (
              /* Completion State */
              <div className="my-auto max-w-md space-y-5 rounded-3xl border border-[#172B25]/8 bg-white p-8 text-center shadow-sm">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#D1FAE5] text-[#064E3B]">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <div>
                  <h3 className="text-xl font-extrabold text-[#172B25]">
                    Semua Kartu Sudah Dinilai!
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                    Anda menyukai <strong className="text-[#047857]">{likedIds.length} tempat</strong>. Bagian Rekomendasi Untukmu di Beranda kini sudah disesuaikan dengan pilihan Anda.
                  </p>
                </div>
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    className="min-h-[44px] flex-1 rounded-full border border-[#172B25]/15 bg-white px-4 text-xs font-bold text-[#172B25] hover:bg-[#F8FAF9]"
                  >
                    Ubah di Daftar Grid
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#047857] px-5 text-xs font-bold text-white hover:bg-[#064E3B]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Lihat Rekomendasi</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Tidy 2-Column Edit Grid */
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#172B25]/8 bg-white px-5 py-3">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "all", label: `Semua (${places.length})` },
                  { id: "liked", label: `Disukai (${likedIds.length})` },
                  { id: "disliked", label: `Dilewati (${dislikedIds.length})` },
                  { id: "unrated", label: `Belum (${unratedPlaces.length})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setGridFilter(f.id as typeof gridFilter)}
                    className={`min-h-[34px] rounded-full px-3 text-xs font-semibold transition-colors ${
                      gridFilter === f.id
                        ? "bg-[#064E3B] text-white"
                        : "bg-[#F8FAF9] text-[#64748B] hover:text-[#172B25]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {ratedCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#64748B] hover:text-rose-600"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {visibleGridPlaces.length === 0 ? (
                <div className="rounded-2xl border border-[#172B25]/8 bg-white p-10 text-center text-sm text-[#64748B]">
                  Tidak ada kartu dalam kategori filter ini.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {visibleGridPlaces.map((p) => {
                    const status = getStatus(p.id);
                    return (
                      <div
                        key={p.id}
                        className={`flex flex-col overflow-hidden rounded-2xl border-2 bg-white transition-all ${
                          status === "like"
                            ? "border-[#047857] shadow-sm shadow-[#047857]/10"
                            : status === "dislike"
                              ? "border-rose-300 opacity-85"
                              : "border-[#172B25]/10"
                        }`}
                      >
                        <div className="relative h-28 w-full bg-[#D1FAE5]/30">
                          <img
                            src={p.image_url || FALLBACK_CARD_IMAGE}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.src = FALLBACK_CARD_IMAGE;
                            }}
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
                          <span className="absolute bottom-2 left-3 text-[11px] font-semibold text-white/95 drop-shadow">
                            {p.category_label} · Kec. {p.region}
                          </span>
                        </div>

                        <div className="flex flex-1 flex-col justify-between p-3.5">
                          <div>
                            <h4 className="line-clamp-1 text-sm font-bold text-[#172B25]">
                              {p.name}
                            </h4>
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#64748B]">
                              {p.summary}
                            </p>
                          </div>

                          <div className="mt-3 flex items-center justify-end gap-2 border-t border-[#172B25]/6 pt-2.5">
                            <button
                              type="button"
                              aria-label={`Kurang cocok ${p.name}`}
                              onClick={() =>
                                onSetFeedback(p.id, status === "dislike" ? "none" : "dislike")
                              }
                              className={`inline-flex h-9 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors ${
                                status === "dislike"
                                  ? "border-rose-500 bg-rose-500 text-white"
                                  : "border-[#172B25]/12 text-[#64748B] hover:bg-rose-50 hover:text-rose-700"
                              }`}
                            >
                              <ThumbsDown className="h-3.5 w-3.5" />
                              <span>Lewati</span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Suka ${p.name}`}
                              onClick={() =>
                                onSetFeedback(p.id, status === "like" ? "none" : "like")
                              }
                              className={`inline-flex h-9 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors ${
                                status === "like"
                                  ? "border-[#047857] bg-[#047857] text-white"
                                  : "border-[#172B25]/12 text-[#64748B] hover:bg-[#D1FAE5]/50 hover:text-[#064E3B]"
                              }`}
                            >
                              <ThumbsUp className="h-3.5 w-3.5" />
                              <span>Suka</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[#172B25]/8 bg-white px-5 py-3">
              <span className="text-xs text-[#64748B]">
                Perubahan otomatis memperbarui rekomendasi Anda.
              </span>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-full bg-[#047857] px-5 text-xs font-bold text-white hover:bg-[#064E3B]"
              >
                Selesai
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
