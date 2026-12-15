import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Anchor,
  ArrowUpRight,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  Clock,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Compass,
  Droplets,
  ExternalLink,
  Info,
  LifeBuoy,
  MapPin,
  Phone,
  RefreshCw,
  ShieldAlert,
  Ship,
  Sun,
  Thermometer,
  TriangleAlert,
  Waves,
  WifiOff,
  Wind,
  type LucideIcon,
} from "lucide-react";
import { api } from "../api";
import type { ShipSchedule } from "../types";
import {
  formatCacheTime,
  OFFLINE_BANNER_TEXT,
  readCache,
  SHIP_SCHEDULES_CACHE_KEY,
  writeCache,
} from "../utils/offlineCache";
import {
  SEA_POINTS,
  dayPeriodLabel,
  formatWitaClock,
  getMarineWeather,
  waveSafety,
  weatherLabel,
  windDirectionLabel,
  witaNowParts,
  type MarineWeather,
  type WaveSafetyLevel,
} from "../lib/marineWeather";
import marineHeroSrc from "../assets/images/marine_hero_spermonde.jpg";
import { imageFallbackHandler } from "../lib/imageCompress";
import FALLBACK_SRC from "../assets/images/pangkep_marine_island_1797221897512.jpg";

const BMKG_MARITIM_URL = "https://maritim.bmkg.go.id/cuaca/perairan/perairan-pangkep";
const UPP_PERINTIS_URL = "https://uppmaccinibaji.org/jadwal-kapal-perintis/";
const UPP_PHONE_DISPLAY = "+62 887-0600-6222";
const UPP_PHONE_TEL = "tel:+6288706006222";

type DockFilter = "semua" | "maccini" | "sungai" | "terluar";

const DOCK_FILTERS: Array<{ id: DockFilter; label: string }> = [
  { id: "semua", label: "Semua Rute" },
  { id: "maccini", label: "Pelabuhan Maccini Baji" },
  { id: "sungai", label: "Dermaga Sungai Pangkajene" },
  { id: "terluar", label: "Pulau Terluar" },
];

function scheduleDock(s: ShipSchedule): DockFilter {
  const text = `${s.origin} ${s.destination} ${s.route_name}`.toLowerCase();
  if (s.category === "perintis") return "terluar";
  if (text.includes("terluar") || text.includes("tangaya") || text.includes("kalmas")) return "terluar";
  if (text.includes("sungai pangkajene")) return "sungai";
  return "maccini";
}

function describeWeatherCode(code: number | null | undefined): {
  label: string;
  icon: LucideIcon;
} {
  if (code === null || code === undefined) return { label: "Tidak tersedia", icon: Cloud };
  if (code === 0) return { label: "Cerah", icon: Sun };
  if (code <= 2) return { label: "Berawan sebagian", icon: CloudSun };
  if (code === 3) return { label: "Mendung", icon: Cloud };
  if (code === 45 || code === 48) return { label: "Berkabut", icon: CloudFog };
  if (code >= 51 && code <= 57) return { label: "Gerimis", icon: CloudDrizzle };
  if (code >= 61 && code <= 67) return { label: "Hujan", icon: CloudRain };
  if (code >= 71 && code <= 77) return { label: "Hujan salju", icon: CloudSnow };
  if (code >= 80 && code <= 82) return { label: "Hujan lokal", icon: CloudRain };
  if (code >= 85 && code <= 86) return { label: "Hujan salju lokal", icon: CloudSnow };
  if (code >= 95) return { label: "Badai petir", icon: CloudLightning };
  return { label: "Cuaca lokal", icon: Cloud };
}

const SCHEDULE_STATUS: Record<
  string,
  { label: string; badgeClass: string; dotClass: string }
> = {
  operasional: {
    label: "Beroperasi Normal",
    badgeClass: "border-emerald-600/25 bg-emerald-50 text-emerald-800",
    dotClass: "bg-emerald-500",
  },
  sesuai_jadwal: {
    label: "Sesuai Jadwal Voyage",
    badgeClass: "border-sky-600/25 bg-sky-50 text-sky-800",
    dotClass: "bg-sky-500",
  },
  gangguan: {
    label: "Terganggu / Ditunda",
    badgeClass: "border-amber-500/30 bg-amber-50 text-amber-900",
    dotClass: "bg-amber-500",
  },
  tidak_beroperasi: {
    label: "Tidak Beroperasi",
    badgeClass: "border-red-500/30 bg-red-50 text-red-800",
    dotClass: "bg-red-500",
  },
  info: {
    label: "Menunggu Informasi Resmi",
    badgeClass: "border-slate-300 bg-slate-50 text-slate-700",
    dotClass: "bg-slate-400",
  },
};

function getScheduleStatus(status: string) {
  return (
    SCHEDULE_STATUS[status] ?? {
      label: status || "Status belum tersedia",
      badgeClass: "border-slate-300 bg-slate-50 text-slate-700",
      dotClass: "bg-slate-400",
    }
  );
}

/** Parse jam berangkat "08.00 WITA" / "07.00 – 16.00 WITA" / teks bebas. */
function parseDepartureWindow(value: string): { startMin: number; endMin: number } | null {
  const matches = value.match(/(\d{1,2})[.:](\d{2})/g);
  if (!matches || matches.length === 0) return null;
  const toMin = (s: string) => {
    const [h, m] = s.split(/[:.]/).map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
  };
  const startMin = toMin(matches[0]);
  const endMin = matches.length > 1 ? toMin(matches[1]) : startMin;
  return { startMin, endMin: Math.max(endMin, startMin) };
}

interface DepartureInfo {
  label: string;
  tone: "soon" | "operating" | "done" | "info";
}

/**
 * Status keberangkatan otomatis dari jam WITA sekarang vs jam berangkat.
 * - Sebelum jendela berangkat: "Berangkat dalam X jam Y menit"
 * - Di dalam jendela: "Sedang Beroperasi Hari Ini"
 * - Lewat jendela: "Selesai Hari Ini • Beroperasi Besok Pukul HH.MM WITA"
 */
function departureInfo(
  schedule: ShipSchedule,
  nowParts: { hour: number; minute: number }
): DepartureInfo {
  if (schedule.status === "tidak_beroperasi") {
    return { label: "Tidak beroperasi hari ini", tone: "done" };
  }
  const win = parseDepartureWindow(schedule.departure_time || "");
  if (!win) return { label: "Ikuti jadwal voyage resmi", tone: "info" };

  const nowMin = nowParts.hour * 60 + nowParts.minute;
  const fmt = (min: number) =>
    `${String(Math.floor(min / 60)).padStart(2, "0")}.${String(min % 60).padStart(2, "0")}`;

  if (nowMin < win.startMin) {
    const diff = win.startMin - nowMin;
    const jam = Math.floor(diff / 60);
    const menit = diff % 60;
    return {
      label: `Berangkat dalam ${jam} jam ${menit} menit (pukul ${fmt(win.startMin)} WITA)`,
      tone: "soon",
    };
  }
  if (nowMin <= win.endMin) {
    return { label: "Sedang Beroperasi Hari Ini", tone: "operating" };
  }
  return {
    label: `Selesai Hari Ini • Beroperasi Besok Pukul ${fmt(win.startMin)} WITA`,
    tone: "done",
  };
}

function departureBadgeClass(tone: DepartureInfo["tone"]): string {
  switch (tone) {
    case "soon":
      return "border-sky-600/25 bg-sky-50 text-sky-800";
    case "operating":
      return "border-emerald-600/30 bg-emerald-600 text-white";
    case "done":
      return "border-slate-300 bg-slate-100 text-slate-700";
    default:
      return "border-amber-500/30 bg-amber-50 text-amber-900";
  }
}

const SAFETY_STYLES: Record<
  WaveSafetyLevel,
  { badge: string; soft: string; icon: LucideIcon; chip: string; dot: string }
> = {
  aman: {
    badge: "border-emerald-600/25 bg-emerald-50 text-emerald-800",
    soft: "border-emerald-600/20 bg-emerald-50/70 text-emerald-900",
    icon: CircleCheck,
    chip: "bg-emerald-600 text-white",
    dot: "bg-emerald-400",
  },
  waspada: {
    badge: "border-amber-500/30 bg-amber-50 text-amber-900",
    soft: "border-amber-500/25 bg-amber-50/80 text-amber-900",
    icon: TriangleAlert,
    chip: "bg-amber-500 text-white",
    dot: "bg-amber-400",
  },
  tinggi: {
    badge: "border-red-500/30 bg-red-50 text-red-800",
    soft: "border-red-500/25 bg-red-50/80 text-red-800",
    icon: ShieldAlert,
    chip: "bg-red-600 text-white",
    dot: "bg-red-400",
  },
};

export function MaritimeView({ heroImage }: { heroImage?: string } = {}) {
  const heroSrc = heroImage?.trim() ? heroImage : marineHeroSrc;
  const [pointId, setPointId] = useState<string>("panambungan");
  const [weather, setWeather] = useState<MarineWeather | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [clockText, setClockText] = useState(() => formatWitaClock());
  const [clockParts, setClockParts] = useState(() => witaNowParts());

  const [schedules, setSchedules] = useState<ShipSchedule[]>([]);
  const [schedulesLoading, setSchedulesLoading] = useState(true);
  const [schedulesError, setSchedulesError] = useState<string | null>(null);
  const [schedulesFromCache, setSchedulesFromCache] = useState(false);
  const [schedulesSavedAt, setSchedulesSavedAt] = useState<number | null>(null);
  const [dockFilter, setDockFilter] = useState<DockFilter>("semua");

  // Jam WITA berdetak setiap detik.
  useEffect(() => {
    const tick = () => {
      setClockText(formatWitaClock());
      setClockParts(witaNowParts());
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const loadWeather = useCallback(
    async (id: string, forceRefresh = false) => {
      setWeatherLoading(true);
      setWeatherError(null);
      const data = await getMarineWeather(id, { forceRefresh });
      if (data) {
        setWeather(data);
        setWeatherError(null);
      } else {
        setWeatherError(
          "Cuaca laut real-time belum dapat dimuat. Periksa koneksi internet Anda lalu coba lagi."
        );
      }
      setWeatherLoading(false);
    },
    []
  );

  useEffect(() => {
    void loadWeather(pointId);
  }, [pointId, loadWeather]);

  const loadSchedules = useCallback(async () => {
    setSchedulesLoading(true);
    setSchedulesError(null);
    try {
      const res = await api.getShipSchedules();
      setSchedules(Array.isArray(res.schedules) ? res.schedules : []);
      setSchedulesFromCache(false);
      setSchedulesSavedAt(Date.now());
    } catch {
      const cached = readCache<ShipSchedule[]>(SHIP_SCHEDULES_CACHE_KEY);
      if (cached && Array.isArray(cached.data)) {
        setSchedules(cached.data);
        setSchedulesFromCache(true);
        setSchedulesSavedAt(cached.savedAt);
      } else {
        setSchedulesError(
          "Jadwal kapal kepulauan belum dapat dimuat. Periksa koneksi internet lalu coba lagi."
        );
      }
    } finally {
      setSchedulesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSchedules();
  }, [loadSchedules]);

  const safety = weather ? waveSafety(weather.waveHeightM) : null;
  const safetyStyle = safety ? SAFETY_STYLES[safety.level] : null;
  const SafetyIcon = safetyStyle?.icon ?? CircleCheck;
  const weatherInfo = describeWeatherCode(weather?.weatherCode);

  const hourly = useMemo(() => weather?.hourly ?? [], [weather]);

  const chartMaxWave = useMemo(() => {
    const values = hourly.map((p) => p.waveM).filter((v): v is number => v !== null);
    if (weather?.waveHeightM != null) values.push(weather.waveHeightM);
    return Math.max(0.3, ...values);
  }, [hourly, weather?.waveHeightM]);

  const tempValues = useMemo(
    () => hourly.map((p) => p.tempC).filter((v): v is number => v !== null),
    [hourly]
  );
  const tempMin = tempValues.length ? Math.min(...tempValues) : null;
  const tempMax = tempValues.length ? Math.max(...tempValues) : null;

  const periodSummary = useMemo(() => {
    const groups = new Map<string, { waves: number[]; temps: number[] }>();
    for (const p of hourly) {
      const name = dayPeriodLabel(p.hour);
      const g = groups.get(name) ?? { waves: [], temps: [] };
      if (p.waveM !== null) g.waves.push(p.waveM);
      if (p.tempC !== null) g.temps.push(p.tempC);
      groups.set(name, g);
    }
    const order = ["Pagi", "Siang", "Sore", "Malam"] as const;
    return order
      .map((name) => {
        const g = groups.get(name);
        if (!g || (g.waves.length === 0 && g.temps.length === 0)) return null;
        const maxWave = g.waves.length ? Math.max(...g.waves) : null;
        const avgTemp = g.temps.length
          ? g.temps.reduce((a, b) => a + b, 0) / g.temps.length
          : null;
        return { name, maxWave, avgTemp };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [hourly]);

  const filteredSchedules = useMemo(
    () =>
      dockFilter === "semua"
        ? schedules
        : schedules.filter((s) => scheduleDock(s) === dockFilter),
    [schedules, dockFilter]
  );

  const activePoint = SEA_POINTS.find((p) => p.id === pointId) ?? SEA_POINTS[1];

  return (
    <div className="space-y-8 pb-12">
      {/* Hero Kepulauan + Live HUD */}
      <section
        className="relative overflow-hidden rounded-[28px] shadow-[0_28px_60px_-36px_rgba(7,91,67,0.85)]"
        aria-labelledby="maritime-weather-heading"
      >
        <img
          src={heroSrc}
          alt="Panorama udara gugusan pulau tropis pasir putih Kepulauan Spermonde Pangkep saat cahaya keemasan"
          className="absolute inset-0 h-full w-full object-cover"
          onError={imageFallbackHandler(FALLBACK_SRC)}
        />
        <div
          className="absolute inset-0 bg-gradient-to-b from-[#0B1120]/55 via-[#0B1120]/25 to-[#075B43]/75"
          aria-hidden="true"
        />
        <div className="relative p-5 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/90 px-3 py-1 text-[11px] font-extrabold tracking-wide text-white shadow-lg ring-1 ring-white/30">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
              </span>
              LIVE • Perairan Pangkep &amp; Spermonde
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-white ring-1 ring-white/25 backdrop-blur-md">
              <Clock className="h-3.5 w-3.5" />
              <span className="tabular-nums">{clockText} WITA</span>
            </span>
          </div>

          <h1
            id="maritime-weather-heading"
            className="mt-4 max-w-2xl text-2xl leading-tight font-extrabold tracking-tight text-white drop-shadow-sm sm:text-3xl lg:text-[34px]"
          >
            Live Cuaca Laut &amp; Jadwal Kapal Kepulauan Pangkep
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/90 sm:text-[15px]">
            Pantau gelombang, angin, dan suhu perairan secara real-time, lalu cek jadwal
            resmi penyeberangan dari UPP Kelas II Maccini Baji &amp; Dishub Pangkep.
          </p>

          {/* Pemilih titik perairan */}
          <div className="mt-5" role="group" aria-label="Pilih titik perairan">
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-white/85 uppercase">
              <MapPin className="h-3.5 w-3.5" /> Titik Perairan Aktif
            </p>
            <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
              {SEA_POINTS.map((point) => {
                const active = point.id === pointId;
                return (
                  <button
                    key={point.id}
                    type="button"
                    onClick={() => setPointId(point.id)}
                    aria-pressed={active}
                    className={`min-h-[40px] shrink-0 rounded-full px-4 text-xs font-bold whitespace-nowrap backdrop-blur-md transition-colors ${
                      active
                        ? "bg-emerald-500 text-white shadow-lg ring-1 ring-white/40"
                        : "bg-white/15 text-white ring-1 ring-white/30 hover:bg-white/25"
                    }`}
                  >
                    {point.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] font-medium text-white/80">
              {activePoint.label} — {activePoint.note} ({activePoint.lat}, {activePoint.lng})
            </p>
          </div>

          {/* Live HUD transparan */}
          <div className="mt-5 rounded-[24px] bg-[#0B1120]/45 p-4 ring-1 ring-white/20 backdrop-blur-md sm:p-5">
            {weatherLoading && !weather ? (
              <p className="py-6 text-center text-sm font-semibold text-white/85">
                Mengambil data cuaca laut real-time…
              </p>
            ) : weatherError && !weather ? (
              <div className="py-4 text-center">
                <p className="text-sm font-bold text-white">{weatherError}</p>
                <button
                  type="button"
                  onClick={() => void loadWeather(pointId, true)}
                  className="mt-3 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-500 px-5 text-xs font-bold text-white hover:bg-emerald-600"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Coba Lagi
                </button>
              </div>
            ) : weather ? (
              <>
                <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-5">
                  <HudStat
                    icon={Thermometer}
                    label="Suhu"
                    value={
                      weather.temperatureC !== null ? `${weather.temperatureC.toFixed(1)}°C` : "-"
                    }
                    sub={weatherLabel(weather.weatherCode)}
                    subIcon={weatherInfo.icon}
                  />
                  <HudStat
                    icon={Waves}
                    label="Tinggi Gelombang"
                    value={
                      weather.waveHeightM !== null ? `${weather.waveHeightM.toFixed(2)} m` : "-"
                    }
                    sub={
                      weather.wavePeriodS !== null
                        ? `Periode ${weather.wavePeriodS.toFixed(1)} dtk`
                        : "Data gelombang per jam tersedia di bawah"
                    }
                  />
                  <HudStat
                    icon={Wind}
                    label="Kecepatan Angin"
                    value={
                      weather.windSpeedKn !== null ? `${weather.windSpeedKn.toFixed(1)} kn` : "-"
                    }
                    sub={`dari ${windDirectionLabel(weather.windDirectionDeg)}`}
                    subIcon={Compass}
                  />
                  <HudStat
                    icon={Droplets}
                    label="Arah Gelombang"
                    value={
                      weather.waveDirectionDeg !== null
                        ? `${Math.round(weather.waveDirectionDeg)}°`
                        : "-"
                    }
                    sub={`dari ${windDirectionLabel(weather.waveDirectionDeg)}`}
                    subIcon={Compass}
                  />
                  <div className="col-span-2 lg:col-span-1">
                    <p className="flex items-center gap-1 text-[10px] font-bold tracking-wide text-white/70 uppercase">
                      <LifeBuoy className="h-3 w-3" /> Keselamatan Pelayaran
                    </p>
                    {safety && safetyStyle ? (
                      <>
                        <p className="mt-1.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold ${safetyStyle.chip}`}
                          >
                            <span className={`h-2 w-2 rounded-full ${safetyStyle.dot}`} />
                            {safety.label}
                          </span>
                        </p>
                        <p className="mt-1.5 text-[11px] font-medium text-white/80">
                          {safety.advice}
                        </p>
                      </>
                    ) : (
                      <p className="mt-1.5 text-sm font-bold text-white">Data belum tersedia</p>
                    )}
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] font-medium text-white/75">
                  <span>
                    {weather.fromCache
                      ? "Menampilkan data terakhir yang tersimpan (offline). "
                      : "Data real-time Open-Meteo. "}
                    Terakhir diperbarui {weather.fetchedAtWita} WITA · {weather.pointLabel}.
                  </span>
                  <button
                    type="button"
                    onClick={() => void loadWeather(pointId, true)}
                    disabled={weatherLoading}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white/15 px-3.5 text-[11px] font-bold text-white ring-1 ring-white/30 transition-colors hover:bg-white/25 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${weatherLoading ? "animate-spin" : ""}`} />
                    Refresh Live
                  </button>
                  <a
                    href={BMKG_MARITIM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-white/15 px-3.5 text-[11px] font-bold text-white ring-1 ring-white/30 transition-colors hover:bg-white/25"
                  >
                    BMKG Maritim Perairan Pangkep <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </section>

      {/* Grafik per jam + ringkasan */}
      <section aria-labelledby="prakiraan-jam-heading" className="space-y-4">
        <div>
          <span className="text-xs font-bold tracking-wide text-[#059669]">
            Prakiraan Hari Ini · {weather?.pointLabel ?? activePoint.label}
          </span>
          <h2
            id="prakiraan-jam-heading"
            className="mt-1 text-xl font-extrabold tracking-tight text-[#172B25] sm:text-2xl"
          >
            Gelombang &amp; Suhu per Jam (WITA)
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-[#64748B]">
            Geser grafik untuk melihat Pagi, Siang, dan Sore. Warna batang mengikuti
            batas keselamatan: hijau &lt; 0,75 m, kuning 0,75–1,5 m, merah &gt; 1,5 m.
          </p>
        </div>

        <div className="rounded-[26px] border border-[#172B25]/8 bg-white p-5 sm:p-6">
          {weatherLoading && !weather ? (
            <div className="h-40 animate-pulse rounded-2xl bg-[#FAFAFC]" />
          ) : hourly.length === 0 ? (
            <p className="rounded-2xl bg-[#FAFAFC] p-4 text-center text-xs text-[#64748B]">
              Data prakiraan per jam belum tersedia untuk titik ini. Coba Refresh Live.
            </p>
          ) : (
            <>
              <div className="flex items-center gap-2 overflow-x-auto pb-2" aria-label="Grafik gelombang per jam">
                <div className="flex h-36 min-w-[640px] items-end gap-1 sm:min-w-full">
                  {hourly.map((point) => {
                    const isCurrent = weather ? point.hour === clockParts.hour : false;
                    const barClass =
                      point.waveM === null
                        ? "bg-slate-200"
                        : point.waveM >= 1.5
                          ? "bg-red-400"
                          : point.waveM >= 0.75
                            ? "bg-amber-400"
                            : "bg-[#34D399] hover:bg-[#10B981]";
                    return (
                      <div
                        key={point.time}
                        className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                        title={`${point.label} WITA (${dayPeriodLabel(point.hour)}) — gelombang ${
                          point.waveM !== null ? `${point.waveM.toFixed(2)} m` : "-"
                        }, suhu ${point.tempC !== null ? `${point.tempC.toFixed(1)}°C` : "-"}`}
                      >
                        <div
                          className={`w-full rounded-t-md transition-all ${isCurrent ? "ring-2 ring-[#075B43] ring-offset-1" : ""} ${barClass}`}
                          style={{
                            height: `${point.waveM !== null ? Math.max(6, (point.waveM / chartMaxWave) * 100) : 6}%`,
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="flex min-w-[640px] gap-1 sm:min-w-full">
                {hourly.map((point) => (
                  <span
                    key={point.time}
                    className="min-w-0 flex-1 text-center font-mono text-[8px] font-semibold text-[#94A3B8] sm:text-[9px]"
                  >
                    {point.hour % 3 === 0 ? String(point.hour).padStart(2, "0") : ""}
                  </span>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[10px] font-semibold text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#34D399]" /> &lt; 0,75 m · Aman
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> 0,75–1,5 m · Waspada
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-red-400" /> &gt; 1,5 m · Tunda
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-3 rounded-sm ring-2 ring-[#075B43]" /> Jam ini (
                  {String(clockParts.hour).padStart(2, "0")}.00 WITA)
                </span>
                <span className="ml-auto tabular-nums">
                  Gelombang maks. {chartMaxWave.toFixed(2)} m
                  {tempMin !== null && tempMax !== null
                    ? ` · Suhu ${tempMin.toFixed(1)}–${tempMax.toFixed(1)}°C`
                    : ""}
                </span>
              </div>

              {periodSummary.length > 0 && (
                <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                  {periodSummary.map((p) => (
                    <div
                      key={p.name}
                      className="rounded-2xl border border-[#172B25]/8 bg-[#FAFAFC] p-3.5"
                    >
                      <p className="text-[11px] font-extrabold tracking-wide text-[#075B43] uppercase">
                        {p.name}
                      </p>
                      <p className="mt-1 text-sm font-extrabold text-[#172B25] tabular-nums">
                        {p.maxWave !== null ? `Gel. maks. ${p.maxWave.toFixed(2)} m` : "Gel. -"}
                      </p>
                      <p className="text-[11px] font-medium text-[#64748B] tabular-nums">
                        {p.avgTemp !== null ? `Rata-rata suhu ${p.avgTemp.toFixed(1)}°C` : "Suhu -"}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {safety && safetyStyle && weather && (
            <div
              className={`mt-4 flex items-start gap-2.5 rounded-2xl border p-3.5 ${safetyStyle.badge}`}
              role="status"
            >
              <SafetyIcon className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="text-xs font-extrabold sm:text-sm">
                  {safety.label} — {weather.pointLabel}
                </p>
                <p className="mt-0.5 text-[11px] font-medium opacity-85">
                  {safety.advice} Selalu gunakan pelampung dan cek BMKG Maritim sebelum
                  menyeberang ke pulau terluar.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Jadwal Kapal */}
      <section className="space-y-4" aria-labelledby="jadwal-kapal-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="text-xs font-bold tracking-wide text-[#059669]">
              Data Resmi Pelabuhan &amp; Penyeberangan
            </span>
            <h2
              id="jadwal-kapal-heading"
              className="mt-1 text-xl font-extrabold tracking-tight text-[#172B25] sm:text-2xl"
            >
              Jadwal Kapal Kepulauan Pangkep
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-[#64748B]">
              Status berangkat dihitung otomatis dari jam WITA sekarang (
              <span className="tabular-nums">{clockText} WITA</span>). Admin dapat
              mengedit jadwal dari Dashboard Admin.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void loadSchedules();
            }}
            disabled={schedulesLoading}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#075B43]/20 bg-white px-4 text-xs font-bold text-[#075B43] transition-colors hover:bg-[#EAF4EF] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${schedulesLoading ? "animate-spin" : ""}`} />
            {schedulesLoading ? "Memuat..." : "Perbarui Jadwal"}
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter dermaga">
          {DOCK_FILTERS.map((f) => {
            const active = dockFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setDockFilter(f.id)}
                aria-pressed={active}
                className={`min-h-[40px] shrink-0 rounded-full px-4 text-xs font-bold whitespace-nowrap transition-colors ${
                  active
                    ? "bg-[#075B43] text-white shadow-md"
                    : "border border-[#075B43]/20 bg-white text-[#075B43] hover:bg-[#EAF4EF]"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {schedulesFromCache && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/25 bg-amber-50 px-4 py-2.5 text-[11px] font-bold text-amber-900"
          >
            <span className="inline-flex items-center gap-1.5">
              <WifiOff className="h-4 w-4 shrink-0" />
              {OFFLINE_BANNER_TEXT}
            </span>
            <span className="font-semibold text-amber-800">
              Disimpan: {formatCacheTime(schedulesSavedAt)}
            </span>
          </div>
        )}

        {schedulesLoading && schedules.length === 0 ? (
          <div className="grid gap-4 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-56 animate-pulse rounded-[26px] bg-white" />
            ))}
          </div>
        ) : schedulesError && schedules.length === 0 ? (
          <div className="rounded-[26px] border border-red-200 bg-white p-8 text-center">
            <CircleAlert className="mx-auto h-8 w-8 text-red-600" />
            <p className="mt-3 text-sm font-bold text-[#172B25]">
              Jadwal kapal belum dapat dimuat
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#64748B]">
              {schedulesError}
            </p>
            <button
              type="button"
              onClick={() => {
                void loadSchedules();
              }}
              className="mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#075B43] px-5 text-xs font-bold text-white hover:bg-[#047857]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Coba Lagi
            </button>
          </div>
        ) : filteredSchedules.length === 0 ? (
          <div className="rounded-[26px] border border-dashed border-[#172B25]/15 bg-white p-8 text-center">
            <Ship className="mx-auto h-8 w-8 text-[#94A3B8]" />
            <p className="mt-3 text-sm font-bold text-[#172B25]">Tidak ada rute pada filter ini</p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#64748B]">
              Pilih “Semua Rute” atau filter dermaga lain untuk melihat jadwal kapal.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-3">
            {filteredSchedules.map((item) => {
              const status = getScheduleStatus(item.status);
              const dep = departureInfo(item, clockParts);
              return (
                <article
                  key={item.id}
                  className="flex flex-col rounded-[26px] border border-[#172B25]/8 bg-white p-5 shadow-[0_22px_46px_-36px_rgba(7,91,67,0.55)] sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EAF4EF] text-[#075B43]">
                      <Ship className="h-5 w-5" />
                    </span>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold ${status.badgeClass}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${status.dotClass}`} />
                      {status.label}
                    </span>
                  </div>

                  <h3 className="mt-3 text-base leading-snug font-extrabold text-[#172B25]">
                    {item.route_name}
                  </h3>
                  {item.vessel && (
                    <p className="mt-1 text-[11px] font-semibold text-[#64748B]">{item.vessel}</p>
                  )}

                  <p
                    className={`mt-3 inline-flex items-center gap-1.5 self-start rounded-full border px-3 py-1.5 text-[11px] font-extrabold ${departureBadgeClass(dep.tone)}`}
                    role="status"
                  >
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    {dep.label}
                  </p>

                  <div className="mt-3 grid grid-cols-1 gap-2 text-[11px] sm:grid-cols-2">
                    <div className="rounded-xl bg-[#FAFAFC] px-3 py-2 ring-1 ring-[#172B25]/6">
                      <p className="flex items-center gap-1 text-[10px] font-bold tracking-wide text-[#64748B] uppercase">
                        <Clock className="h-3 w-3 text-[#059669]" />
                        Keberangkatan
                      </p>
                      <p className="mt-1 font-extrabold text-[#172B25]">
                        {item.departure_time || "-"}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#FAFAFC] px-3 py-2 ring-1 ring-[#172B25]/6">
                      <p className="flex items-center gap-1 text-[10px] font-bold tracking-wide text-[#64748B] uppercase">
                        <CalendarDays className="h-3 w-3 text-[#059669]" />
                        Kepulangan
                      </p>
                      <p className="mt-1 font-extrabold text-[#172B25]">
                        {item.return_time || "-"}
                      </p>
                    </div>
                    {item.duration && (
                      <div className="rounded-xl bg-[#FAFAFC] px-3 py-2 ring-1 ring-[#172B25]/6">
                        <p className="text-[10px] font-bold tracking-wide text-[#64748B] uppercase">
                          Estimasi Tempuh
                        </p>
                        <p className="mt-1 font-extrabold text-[#172B25]">{item.duration}</p>
                      </div>
                    )}
                    {item.operating_days && (
                      <div className="rounded-xl bg-[#FAFAFC] px-3 py-2 ring-1 ring-[#172B25]/6">
                        <p className="text-[10px] font-bold tracking-wide text-[#64748B] uppercase">
                          Hari Operasi
                        </p>
                        <p className="mt-1 font-extrabold text-[#172B25]">{item.operating_days}</p>
                      </div>
                    )}
                  </div>

                  {(item.origin || item.destination) && (
                    <p className="mt-2.5 text-[11px] leading-relaxed text-[#475569]">
                      {item.origin && (
                        <>
                          <span className="font-bold">Asal:</span> {item.origin}
                        </>
                      )}
                      {item.origin && item.destination ? " · " : ""}
                      {item.destination && (
                        <>
                          <span className="font-bold">Tujuan:</span> {item.destination}
                        </>
                      )}
                    </p>
                  )}

                  {item.status_note && (
                    <p className="mt-2 rounded-xl bg-[#FAFAFC] px-3 py-2 text-[11px] leading-relaxed text-[#64748B] ring-1 ring-[#172B25]/6">
                      {item.status_note}
                    </p>
                  )}

                  {item.category === "perintis" && (
                    <div className="mt-4 space-y-2.5 rounded-2xl border border-[#075B43]/12 bg-[#EAF4EF]/70 p-4">
                      <p className="text-[11px] leading-relaxed font-semibold text-[#075B43]">
                        Jadwal voyage KM Sabuk Nusantara dapat berubah sesuai kondisi laut.
                        Cek halaman resmi UPP Kelas II Maccini Baji atau hubungi kontak petugas.
                      </p>
                      <a
                        href={UPP_PERINTIS_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#075B43] px-4 text-xs font-bold text-white transition-colors hover:bg-[#047857]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Jadwal Kapal Perintis UPP Maccini Baji
                      </a>
                      <a
                        href={UPP_PHONE_TEL}
                        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#075B43]/20 bg-white px-4 text-xs font-bold text-[#075B43] transition-colors hover:bg-[#EAF4EF]"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        {UPP_PHONE_DISPLAY}
                      </a>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-[#64748B]">
          <Info className="h-3.5 w-3.5 text-[#059669]" />
          <span>
            Sumber jadwal: UPP Kelas II Maccini Baji &amp; Dinas Perhubungan Kabupaten
            Pangkep. Jam berangkat dapat berubah sesuai cuaca. Terakhir diperbarui:{" "}
            {formatCacheTime(schedulesSavedAt)}.
          </span>
        </p>

        <a
          href={BMKG_MARITIM_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[52px] items-center justify-between gap-3 rounded-[24px] border border-[#075B43]/15 bg-gradient-to-r from-[#075B43] via-[#047857] to-[#059669] px-5 py-3.5 text-white shadow-[0_20px_40px_-28px_rgba(7,91,67,0.85)] transition-transform hover:-translate-y-0.5"
        >
          <span className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20">
              <ExternalLink className="h-4 w-4" />
            </span>
            <span>
              <span className="block text-xs font-extrabold">Portal Resmi BMKG Maritim</span>
              <span className="block text-[11px] font-medium text-[#EAF4EF]/85">
                Cuaca Perairan Pangkep — selalu cek sebelum menyeberang
              </span>
            </span>
          </span>
          <ArrowUpRight className="h-4 w-4 shrink-0" />
        </a>
      </section>
    </div>
  );
}

function HudStat({
  icon: Icon,
  label,
  value,
  sub,
  subIcon: SubIcon,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  sub: string;
  subIcon?: LucideIcon;
}) {
  return (
    <div>
      <p className="flex items-center gap-1 text-[10px] font-bold tracking-wide text-white/70 uppercase">
        <Icon className="h-3 w-3" /> {label}
      </p>
      <p className="mt-1 text-xl font-extrabold text-white tabular-nums sm:text-2xl">{value}</p>
      <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-white/80">
        {SubIcon && <SubIcon className="h-3 w-3 shrink-0" />}
        <span className="line-clamp-2">{sub}</span>
      </p>
    </div>
  );
}
