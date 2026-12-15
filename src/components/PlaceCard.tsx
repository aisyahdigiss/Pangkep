import { useState } from "react";
import { Compass, Heart, MapPin, Star } from "lucide-react";
import type { Place } from "../types";

function formatLikeCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(".0", "")} rb`;
  return String(n);
}

interface PlaceCardProps {
  place: Place;
  isFavorite: boolean;
  onToggleFavorite: (placeId: number) => void;
  onSelect: (place: Place) => void;
  compact?: boolean;
  variant?: "grid" | "portrait" | "list";
}

export function PlaceCard({
  place,
  isFavorite,
  onToggleFavorite,
  onSelect,
  compact = false,
  variant = "grid",
}: PlaceCardProps) {
  const [imgError, setImgError] = useState(false);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect(place);
    }
  };

  if (variant === "portrait") {
    return (
      <article
        onClick={() => onSelect(place)}
        role="button"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        className="group relative flex h-[300px] w-[225px] shrink-0 cursor-pointer overflow-hidden rounded-3xl bg-[#075B43] shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg sm:h-[340px] sm:w-auto"
      >
        {!imgError ? (
          <img
            src={place.image_url}
            alt={place.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-[#075B43] p-4 text-center text-white">
            <Compass className="mb-2 h-8 w-8 text-[#D1FAE5]" />
            <span className="text-xs font-semibold">{place.name}</span>
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />

        <button
          type="button"
          aria-label={isFavorite ? `Hapus ${place.name} dari favorit` : `Simpan ${place.name} ke favorit`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(place.id);
          }}
          className="absolute top-3.5 right-3.5 flex h-9 items-center justify-center gap-1 rounded-full bg-white/95 pr-2.5 pl-2.5 text-[#172B25] shadow-sm backdrop-blur-sm transition-transform duration-150 hover:scale-105"
        >
          <Heart
            className={`h-4 w-4 ${isFavorite ? "fill-rose-500 text-rose-500" : ""}`}
          />
          <span className="text-[11px] font-extrabold tabular-nums" aria-label={`${place.like_count ?? 0} kali disukai`}>
            {formatLikeCount(place.like_count ?? 0)}
          </span>
        </button>

        <div className="absolute right-4 bottom-4 left-4 text-white">
          <p className="truncate text-[11px] font-medium text-[#D1FAE5]">
            {place.category_label}
          </p>
          <h3 className="mt-0.5 line-clamp-1 text-base font-bold tracking-tight text-white">
            {place.name}
          </h3>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
            <span className="flex min-w-0 items-center gap-1 text-white/85">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#D1FAE5]" />
              <span className="truncate">Kec. {place.region}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1 rounded-lg bg-white px-2 py-0.5 text-[11px] font-bold text-[#172B25] shadow-xs tabular-nums">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              {place.avg_rating > 0 ? place.avg_rating.toFixed(1) : "Baru"}
            </span>
          </div>
        </div>
      </article>
    );
  }

  if (variant === "list") {
    return (
      <article
        onClick={() => onSelect(place)}
        role="button"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        className="group flex cursor-pointer items-center gap-4 rounded-2xl border border-[#172B25]/8 bg-white p-3 transition-colors duration-150 hover:border-[#075B43]/30"
      >
        <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-[#EAF4EF]">
          {!imgError ? (
            <img
              src={place.image_url}
              alt={place.name}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[#EAF4EF]">
              <Compass className="h-5 w-5 text-[#075B43]" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-medium text-[#075B43]">
            {place.category_label}
          </p>

          <h3 className="mt-0.5 line-clamp-1 text-sm font-bold text-[#172B25] group-hover:text-[#075B43]">
            {place.name}
          </h3>

          <div className="mt-1 flex items-center gap-2 text-xs text-[#64748B]">
            <span className="flex items-center gap-1 font-semibold text-[#172B25] tabular-nums">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              {place.avg_rating > 0 ? place.avg_rating.toFixed(1) : "Baru"}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">Kec. {place.region}</span>
          </div>
        </div>

        <button
          type="button"
          aria-label={isFavorite ? `Hapus ${place.name} dari favorit` : `Simpan ${place.name} ke favorit`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(place.id);
          }}
          className="flex h-9 shrink-0 items-center justify-center gap-1 rounded-full px-2 text-[#64748B] transition-colors hover:bg-[#EAF4EF] hover:text-rose-600"
        >
          <Heart
            className={`h-4 w-4 ${isFavorite ? "fill-rose-500 text-rose-500" : ""}`}
          />
          <span className="text-[11px] font-bold tabular-nums" aria-label={`${place.like_count ?? 0} kali disukai`}>
            {formatLikeCount(place.like_count ?? 0)}
          </span>
        </button>
      </article>
    );
  }

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#172B25]/8 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div
        onClick={() => onSelect(place)}
        role="button"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        className={`relative w-full cursor-pointer overflow-hidden bg-[#EAF4EF] ${
          compact ? "aspect-[16/10]" : "aspect-[4/3]"
        }`}
      >
        {!imgError ? (
          <img
            src={place.image_url}
            alt={place.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-[#EAF4EF] p-4 text-center">
            <Compass className="mb-2 h-7 w-7 text-[#075B43]" />
            <span className="text-xs font-medium text-[#075B43]">{place.name}</span>
          </div>
        )}
      </div>

      <button
        type="button"
        aria-label={isFavorite ? `Hapus ${place.name} dari favorit` : `Simpan ${place.name} ke favorit`}
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite(place.id);
        }}
        className={`absolute top-3 right-3 flex h-9 items-center justify-center gap-1 rounded-full bg-white/90 pr-2.5 pl-2 text-[#172B25] backdrop-blur-sm transition-transform duration-150 hover:scale-105 ${
          isFavorite ? "shadow-md" : "shadow-sm"
        }`}
      >
        <Heart className={`h-4 w-4 ${isFavorite ? "fill-rose-500 text-rose-500" : ""}`} />
        <span className="text-[11px] font-extrabold tabular-nums" aria-label={`${place.like_count ?? 0} kali disukai`}>
          {formatLikeCount(place.like_count ?? 0)}
        </span>
      </button>

      <div
        onClick={() => onSelect(place)}
        role="button"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        className="flex flex-1 cursor-pointer flex-col justify-between p-4"
      >
        <div>
          <p className="truncate text-xs font-medium text-[#075B43]">
            {place.category_label}
          </p>

          <h3 className="mt-1 line-clamp-1 text-base font-bold tracking-tight text-[#172B25] group-hover:text-[#075B43]">
            {place.name}
          </h3>

          {!compact && (
            <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[#64748B]">
              {place.summary}
            </p>
          )}
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[#172B25]/6 pt-3 text-xs text-[#64748B]">
          <span className="flex min-w-0 items-center gap-1 truncate">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#075B43]" />
            <span className="truncate">Kec. {place.region}</span>
          </span>

          <span className="flex shrink-0 items-center gap-1 font-semibold text-[#172B25] tabular-nums">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            {place.avg_rating > 0 ? place.avg_rating.toFixed(1) : "Baru"}
          </span>
        </div>
      </div>
    </article>
  );
}
