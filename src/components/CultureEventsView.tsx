import { useMemo, useState } from "react";
import {
  Calendar,
  Compass,
  Landmark,
  MapPin,
  Sparkles,
  X,
} from "lucide-react";
import type { AppPage, Place, RegionalEvent, Story } from "../types";
import { eventStatusLabel } from "./AdminCrudSections";
import { PlaceCard } from "./PlaceCard";

function formatEventDate(ev: RegionalEvent): string {
  const fmt = (raw?: string) => {
    if (!raw) return "";
    const d = new Date(raw + (raw.length === 10 ? "T00:00:00" : ""));
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  };
  const start = fmt(ev.start_date || ev.event_date);
  const end = fmt(ev.end_date);
  if (start && end && end !== start) return start + " \u2013 " + end;
  return start || ev.event_date || "Jadwal menyusul";
}

interface CultureEventsViewProps {
  events: RegionalEvent[];
  stories: Story[];
  places: Place[];
  favoriteIds: number[];
  onToggleFavorite: (placeId: number) => void;
  onSelectPlace: (place: Place) => void;
  onNavigate: (
    page: AppPage,
    opts?: {
      kind?: string;
      category?: string;
      region?: string;
      q?: string;
      localGemsOnly?: boolean;
    }
  ) => void;
}

const HERITAGE_PILLARS = [
  {
    title: "Warisan Prasejarah Leang Karst",
    region: "Balocci & Tondong Tallasa",
    desc: "Gua-gua prasejarah di gugusan karst Maros–Pangkep menyimpan jejak seni cadas serta tradisi menjaga keseimbangan lembah dan mata air.",
  },
  {
    title: "Kearifan Bahari Kepulauan Spermonde",
    region: "Liukang Tupabbiring & Liukang Tangaya",
    desc: "Masyarakat kepulauan Pangkep menjaga ekosistem terumbu karang, tradisi melaut ramah lingkungan, dan silaturahmi pesisir.",
  },
  {
    title: "Tradisi Kuliner & Kerajinan Lokal",
    region: "Pangkajene, Labakkang & Minasa Te'ne",
    desc: "Warisan cita rasa Sop Saudara, kue Dange berbahan sagu-kelapa, serta anyaman bambu dan tenun lokal menopang ekonomi warga.",
  },
];

export function CultureEventsView({
  events,
  stories,
  places,
  favoriteIds,
  onToggleFavorite,
  onSelectPlace,
  onNavigate,
}: CultureEventsViewProps) {
  const [eventCat, setEventCat] = useState<string>("all");
  const [activeStory, setActiveStory] = useState<Story | null>(null);

  const eventCategories = useMemo(
    () => ["all", ...Array.from(new Set(events.map((e) => e.category)))],
    [events]
  );

  const filteredEvents = useMemo(
    () =>
      eventCat === "all"
        ? events
        : events.filter((e) => e.category === eventCat),
    [events, eventCat]
  );

  const hiddenGems = useMemo(
    () => places.filter((p) => p.is_local_gem === 1).slice(0, 4),
    [places]
  );

  return (
    <div className="space-y-12 pb-12">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-[#075B43] p-7 text-white md:p-10">
        <div className="max-w-3xl">
          <span className="text-xs font-semibold tracking-wide text-[#EAF4EF]">
            Budaya, Sejarah &amp; Agenda Pangkep
          </span>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight md:text-4xl">
            Budaya, Event &amp; Hidden Gems Pangkep
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#EAF4EF]/90 md:text-base">
            Mengenal sejarah geopark karst, kearifan lokal masyarakat kepulauan Spermonde, agenda festival daerah, dan permata tersembunyi Kabupaten Pangkep.
          </p>
        </div>
      </section>

      {/* Events & Festivals Section */}
      <section className="space-y-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <span className="text-xs font-semibold text-[#075B43]">
              Agenda Pariwisata &amp; Festival
            </span>
            <h2 className="mt-0.5 text-2xl font-extrabold tracking-tight text-[#172B25]">
              Events &amp; Festivals
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              Jadwal kegiatan seni, budaya bahari, kuliner, dan festival lokal Kabupaten Pangkep.
            </p>
          </div>

          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            {eventCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setEventCat(cat)}
                className={`min-h-[38px] shrink-0 rounded-full px-4 text-xs font-bold whitespace-nowrap transition-colors ${
                  eventCat === cat
                    ? "bg-[#075B43] text-white"
                    : "border border-[#172B25]/10 bg-white text-[#64748B] hover:text-[#172B25]"
                }`}
              >
                {cat === "all" ? "Semua Agenda" : cat}
              </button>
            ))}
          </div>
        </div>

        {filteredEvents.length === 0 ? (
          <div className="rounded-3xl border border-[#172B25]/8 bg-white p-10 text-center text-sm text-[#64748B]">
            Belum ada event pada kategori ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {filteredEvents.map((ev) => (
              <article
                key={ev.id}
                className="flex flex-col overflow-hidden rounded-3xl border border-[#172B25]/8 bg-white transition-shadow hover:shadow-md sm:flex-row"
              >
                <div className="aspect-[16/10] w-full shrink-0 overflow-hidden bg-[#EAF4EF] sm:aspect-auto sm:w-44">
                  <img
                    src={ev.image_url}
                    alt={ev.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src =
                        "/src/assets/images/pangkep_geopark_heritage_1797221896664.jpg";
                    }}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#075B43]">
                      <span>{ev.category}</span>
                      {(() => {
                        const st = eventStatusLabel(ev);
                        return (
                          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${st.cls}`}>
                            {st.label}
                          </span>
                        );
                      })()}
                    </div>
                    <h3 className="mt-1 text-base font-extrabold text-[#172B25]">
                      {ev.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-[#64748B]">
                      {ev.description}
                    </p>
                  </div>

                  <div className="mt-4 space-y-1 border-t border-[#172B25]/6 pt-3 text-xs text-[#64748B]">
                    <p className="flex items-center gap-1.5 font-semibold text-[#172B25]">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-[#075B43]" />
                      <span>
                        {formatEventDate(ev)}
                        {ev.event_time ? ` \u00b7 ${ev.event_time}` : ""}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#075B43]" />
                      <span>
                        {ev.location} · Kec. {ev.region}
                      </span>
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Culture & Heritage */}
      <section className="space-y-5 rounded-3xl border border-[#172B25]/8 bg-white p-6 md:p-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="text-xs font-semibold text-[#075B43]">
              Culture &amp; Heritage
            </span>
            <h2 className="mt-0.5 text-2xl font-extrabold tracking-tight text-[#172B25]">
              Budaya, Sejarah &amp; Kearifan Lokal
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("explore", { category: "wisata-budaya" })}
            className="inline-flex items-center gap-1.5 self-start text-xs font-bold text-[#075B43] hover:underline sm:self-auto"
          >
            <Landmark className="h-4 w-4" />
            <span>Jelajahi Situs Budaya →</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {HERITAGE_PILLARS.map((item) => (
            <div
              key={item.title}
              className="rounded-2xl bg-[#EAF4EF]/65 p-5"
            >
              <p className="text-xs font-bold text-[#075B43]">{item.region}</p>
              <h3 className="mt-1 text-base font-extrabold text-[#172B25]">
                {item.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
                {item.desc}
              </p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-5 pt-2 md:grid-cols-3">
          {stories.map((story) => (
            <article
              key={story.id}
              onClick={() => setActiveStory(story)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setActiveStory(story);
                }
              }}
              className="group cursor-pointer overflow-hidden rounded-2xl border border-[#172B25]/8 bg-[#F5F5F0]/60 transition-all hover:-translate-y-0.5 hover:bg-white hover:shadow-md"
            >
              <div className="aspect-[16/10] w-full overflow-hidden bg-[#EAF4EF]">
                <img
                  src={story.image_url}
                  alt={story.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-4">
                <div className="flex items-center gap-2 text-xs text-[#64748B]">
                  <span className="font-semibold text-[#075B43]">{story.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{story.read_time}</span>
                </div>
                <h3 className="mt-1.5 text-sm font-extrabold text-[#172B25] group-hover:text-[#075B43]">
                  {story.title}
                </h3>
                <p className="mt-1.5 line-clamp-2 text-xs text-[#64748B]">
                  {story.excerpt}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Hidden Gems Pangkep */}
      <section className="space-y-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#075B43]">
              <Sparkles className="h-3.5 w-3.5" />
              Hidden Gems Pangkep
            </span>
            <h2 className="mt-0.5 text-2xl font-extrabold tracking-tight text-[#172B25]">
              Destinasi &amp; UMKM Tersembunyi
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              Rekomendasi tempat otentik yang masih jarang diketahui wisatawan luar daerah.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("explore", { localGemsOnly: true })}
            className="inline-flex items-center gap-1.5 self-start text-xs font-bold text-[#075B43] hover:underline sm:self-auto"
          >
            <Compass className="h-4 w-4" />
            <span>Semua Hidden Gems →</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {hiddenGems.map((place) => (
            <PlaceCard
              key={place.id}
              place={place}
              isFavorite={favoriteIds.includes(place.id)}
              onToggleFavorite={onToggleFavorite}
              onSelect={onSelectPlace}
            />
          ))}
        </div>
      </section>

      {/* Story Reader Modal */}
      {activeStory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => setActiveStory(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl md:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="text-xs font-semibold text-[#075B43]">
                {activeStory.category} · {activeStory.read_time}
              </div>
              <button
                type="button"
                aria-label="Tutup artikel"
                onClick={() => setActiveStory(null)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-[#F5F5F0] text-[#172B25] hover:bg-[#EAF4EF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <h2 className="mt-2 text-2xl font-extrabold text-[#172B25]">
              {activeStory.title}
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              {activeStory.author} · {activeStory.published_at}
            </p>
            <div className="mt-5 overflow-hidden rounded-2xl">
              <img
                src={activeStory.image_url}
                alt={activeStory.title}
                referrerPolicy="no-referrer"
                className="aspect-[16/9] w-full object-cover"
              />
            </div>
            <p className="mt-6 text-base leading-relaxed text-[#172B25]">
              {activeStory.content}
            </p>
            {activeStory.meaning ? (
              <div className="mt-6 rounded-2xl bg-[#EAF4EF] p-5">
                <p className="text-xs font-bold tracking-wide text-[#075B43]">MAKNA & FILOSOFI</p>
                <p className="mt-2 text-sm leading-relaxed text-[#172B25]">{activeStory.meaning}</p>
              </div>
            ) : null}
            {activeStory.region ? (
              <p className="mt-4 text-xs font-semibold text-[#64748B]">Kecamatan asal: Kec. {activeStory.region}</p>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
