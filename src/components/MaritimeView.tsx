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
  ExternalLink,
  Info,
  LifeBuoy,
  LoaderCircle,
  MapPin,
  Phone,
  RefreshCw,
  Ship,
  ShieldAlert,
  Sun,
  Thermometer,
  TriangleAlert,
  Waves,
  WifiOff,
  Wind,
  type LucideIcon,
} from "lucide-react";
import { api } from "../api";
import type { ShipSchedule, ShipScheduleCategory } from "../types";
import {
  formatCacheTime,
  OFFLINE_BANNER_TEXT,
  readCache,
  SHIP_SCHEDULES_CACHE_KEY,
  WEATHER_CACHE_KEY,
  writeCache,
} from "../utils/offlineCache";

const WAVE_LAT = "-4.83";
const WAVE_LNG = "119.35";
const MARINE_API_URL = `https://marine-api.open-meteo.com/v1/marine?latitude=${WAVE_LAT}&longitude=${WAVE_LNG}&current=wave_height,wave_direction,wave_period&hourly=wave_height&forecast_days=1&timezone=Asia%2FMakassar`;
const WEATHER_API_URL = `https://api.open-meteo.com/v1/forecast?latitude=${WAVE_LAT}&longitude=${WAVE_LNG}&current=temperature_2m,wind_speed_10m,wind_direction_10m,weather_code&wind_speed_unit=kn&timezone=Asia%2FMakassar`;
const BMKG_MARITIM_URL =
  "https://maritim.bmkg.go.id/cuaca/perairan/perairan-pangkep";
const UPP_PERINTIS_URL = "https://uppmaccinibaji.org/jadwal-kapal-perintis/";
const UPP_PHONE_DISPLAY = "+62 887-0600-6222";
const UPP_PHONE_TEL = "tel:+6288706006222";

interface MarineResponse {
  timezone?: string;
  current?: {
    time?: string;
    wave_height?: number | null;
    wave_direction?: number | null;
    wave_period?: number | null;
  };
  hourly?: {
    time?: string[];
    wave_height?: Array<number | null>;
  };
}

interface WeatherResponse {
  current?: {
    time?: string;
    temperature_2m?: number | null;
    wind_speed_10m?: number | null;
    wind_direction_10m?: number | null;
    weather_code?: number | null;
  };
}

interface WeatherBundle {
  marine: MarineResponse;
  weather: WeatherResponse;
  fetchedAt: number;
}

type WaveSafety = {
  level: "tenang" | "sedang" | "tinggi";
  label: string;
  short: string;
  badgeClass: string;
  softClass: string;
  barClass: string;
  icon: LucideIcon;
};

function getWaveSafety(waveHeight: number): WaveSafety {
  if (waveHeight < 0.75) {
    return {
      level: "tenang",
      label: "Kondisi Tenang — Aman untuk Perahu Rakyat & Speedboat",
      short: "Kondisi Tenang",
      badgeClass: "border-emerald-600/25 bg-emerald-50 text-emerald-800",
      softClass: "border-emerald-600/20 bg-emerald-50/70 text-emerald-900",
      barClass: "bg-[#10B981]",
      icon: CircleCheck,
    };
  }
  if (waveHeight <= 1.5) {
    return {
      level: "sedang",
      label:
        "Gelombang Sedang — Waspada untuk Perahu Kecil, Gunakan Pelampung",
      short: "Gelombang Sedang",
      badgeClass: "border-amber-500/30 bg-amber-50 text-amber-900",
      softClass: "border-amber-500/25 bg-amber-50/80 text-amber-900",
      barClass: "bg-amber-400",
      icon: TriangleAlert,
    };
  }
  return {
    level: "tinggi",
    label: "Gelombang Tinggi — Tunda Penyeberangan ke Pulau Terluar",
    short: "Gelombang Tinggi",
    badgeClass: "border-red-500/30 bg-red-50 text-red-800",
    softClass: "border-red-500/25 bg-red-50/80 text-red-800",
    barClass: "bg-red-500",
    icon: ShieldAlert,
  };
}

const MONTHS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

function formatWita(iso: string | null | undefined): string {
  if (!iso) return "-";
  const [datePart, timePart = ""] = String(iso).split("T");
  const [y, m, d] = datePart.split("-").map(Number);
  const [hh = "00", mm = "00"] = timePart.split(":");
  if (!y || !m || !d) return String(iso);
  return `${d} ${MONTHS_ID[m - 1] ?? m} ${y}, ${hh}.${mm} WITA`;
}

function compassLabel(deg: number | null | undefined): string {
  if (deg === null || deg === undefined || Number.isNaN(Number(deg))) return "-";
  const dirs = [
    "Utara",
    "Timur Laut",
    "Timur",
    "Tenggara",
    "Selatan",
    "Barat Daya",
    "Barat",
    "Barat Laut",
  ];
  const idx = Math.round((((Number(deg) % 360) + 360) % 360) / 45) % 8;
  return `${dirs[idx]} (${Math.round(Number(deg))}°)`;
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

const SCHEDULE_GROUPS: Array<{
  id: ShipScheduleCategory;
  order: string;
  title: string;
  location: string;
  description: string;
  icon: LucideIcon;
  accentClass: string;
}> = [
  {
    id: "pemkab",
    order: "Kategori 1",
    title: "Kapal Transportasi Antar Pulau Pemkab Pangkep",
    location: "Pelabuhan Maccini Baji, Labakkang",
    description:
      "Kapal transportasi milik Pemerintah Kabupaten Pangkep untuk warga dan wisatawan antar pulau.",
    icon: Ship,
    accentClass: "bg-[#EAF4EF] text-[#075B43]",
  },
  {
    id: "wisata",
    order: "Kategori 2",
    title: "Perahu Motor Wisata & Warga",
    location: "Dermaga Sungai Pangkajene & Maccini Baji",
    description:
      "Perahu motor harian menuju pulau-pulau dekat Pangkajene dan Maccini Baji.",
    icon: Anchor,
    accentClass: "bg-sky-50 text-sky-700",
  },
  {
    id: "perintis",
    order: "Kategori 3",
    title: "Kapal Perintis / KM Sabuk Nusantara",
    location: "UPP Maccini Baji → Kec. Liukang Tangaya & Kalmas",
    description:
      "Melayani Pulau Sabalana, Sapuka, Doang-Doangang Caddi, Kalukalukuang, dan Kapoposang Bali.",
    icon: Waves,
    accentClass: "bg-amber-50 text-amber-800",
  },
];

function getScheduleStatus(status: string) {
  return (
    SCHEDULE_STATUS[status] ?? {
      label: status || "Status belum tersedia",
      badgeClass: "border-slate-300 bg-slate-50 text-slate-700",
      dotClass: "bg-slate-400",
    }
  );
}

export function MaritimeView() {
  // ---- Cuaca Laut Real-Time (Open-Meteo) ----
  const [weather, setWeather] = useState<WeatherBundle | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [weatherFromCache, setWeatherFromCache] = useState(false);
  const [weatherSavedAt, setWeatherSavedAt] = useState<number | null>(null);

  const loadWeather = useCallback(async () => {
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const [marineRes, weatherRes] = await Promise.all([
        fetch(MARINE_API_URL, { cache: "no-store" }),
        fetch(WEATHER_API_URL, { cache: "no-store" }),
      ]);
      if (!marineRes.ok || !weatherRes.ok) {
        throw new Error(`Open-Meteo membalas status ${marineRes.status}/${weatherRes.status}`);
      }
      const [marine, weatherData] = (await Promise.all([
        marineRes.json(),
        weatherRes.json(),
      ])) as [MarineResponse, WeatherResponse];
      if (
        !marine ||
        !marine.current ||
        typeof marine.current.wave_height !== "number" ||
        !weatherData ||
        !weatherData.current
      ) {
        throw new Error("Format respons cuaca laut tidak lengkap.");
      }
      const bundle: WeatherBundle = {
        marine,
        weather: weatherData,
        fetchedAt: Date.now(),
      };
      const savedAt = writeCache(WEATHER_CACHE_KEY, bundle);
      setWeather(bundle);
      setWeatherFromCache(false);
      setWeatherSavedAt(savedAt);
    } catch {
      const cached = readCache<WeatherBundle>(WEATHER_CACHE_KEY);
      if (cached && cached.data?.marine?.current) {
        setWeather(cached.data);
        setWeatherFromCache(true);
        setWeatherSavedAt(cached.savedAt);
        setWeatherError(null);
      } else {
        setWeatherError(
          "Cuaca laut real-time belum dapat dimuat. Periksa koneksi internet Anda lalu coba lagi."
        );
      }
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  useEffect(() => {
    const cached = readCache<WeatherBundle>(WEATHER_CACHE_KEY);
    if (cached && cached.data?.marine?.current) {
      setWeather(cached.data);
      setWeatherFromCache(true);
      setWeatherSavedAt(cached.savedAt);
    }
    void loadWeather();
  }, [loadWeather]);

  // ---- Jadwal Kapal Kepulauan (UPP Maccini Baji & Dishub Pangkep) ----
  const [schedules, setSchedules] = useState<ShipSchedule[]>([]);
  const [schedulesLoading, setSchedulesLoading] = useState(true);
  const [schedulesError, setSchedulesError] = useState<string | null>(null);
  const [schedulesFromCache, setSchedulesFromCache] = useState(false);
  const [schedulesSavedAt, setSchedulesSavedAt] = useState<number | null>(null);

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

  const marineCurrent = weather?.marine?.current;
  const weatherCurrent = weather?.weather?.current;
  const waveHeight =
    typeof marineCurrent?.wave_height === "number" ? marineCurrent.wave_height : null;
  const safety = useMemo(
    () => (waveHeight !== null ? getWaveSafety(waveHeight) : null),
    [waveHeight]
  );

  const weatherInfo = describeWeatherCode(weatherCurrent?.weather_code);

  const chartPoints = useMemo(() => {
    const hourly = weather?.marine?.hourly;
    if (!hourly || !Array.isArray(hourly.time) || !Array.isArray(hourly.wave_height)) {
      return [];
    }
    const today = String(marineCurrent?.time ?? "").slice(0, 10);
    return hourly.time
      .map((time, index) => {
        const value = hourly.wave_height?.[index];
        return {
          time,
          hour: time.slice(11, 13),
          label: time.slice(11, 16),
          value: typeof value === "number" ? value : null,
        };
      })
      .filter(
        (point): point is { time: string; hour: string; label: string; value: number } =>
          point.value !== null && (!today || point.time.slice(0, 10) === today)
      );
  }, [weather, marineCurrent?.time]);

  const chartMax = useMemo(() => {
    const values = chartPoints.map((p) => p.value);
    if (typeof waveHeight === "number") values.push(waveHeight);
    return Math.max(0.3, ...values);
  }, [chartPoints, waveHeight]);

  const currentHour = String(marineCurrent?.time ?? "").slice(11, 13);

  return (
    <div className="space-y-8 pb-12">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-[28px] border border-transparent bg-gradient-to-br from-[#075B43] via-[#047857] to-[#059669] p-6 text-white shadow-[0_28px_60px_-36px_rgba(7,91,67,0.85)] sm:p-8">
        <div className="pointer-events-none absolute -top-16 -right-10 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-[#FDBA74]/20 blur-2xl" />
        <span className="relative inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-bold tracking-wide text-[#EAF4EF] ring-1 ring-white/20">
          <Waves className="h-3.5 w-3.5" />
          Info Pelayaran &amp; Cuaca Laut
        </span>
        <h1 className="relative mt-4 text-2xl leading-tight font-extrabold tracking-tight sm:text-3xl lg:text-[34px]">
          Live Cuaca Laut &amp; Jadwal Kapal Kepulauan Pangkep
        </h1>
        <p className="relative mt-3 max-w-2xl text-sm leading-relaxed text-[#EAF4EF]/90 sm:text-[15px]">
          Pantau tinggi gelombang, angin, dan suhu perairan Pangkep secara real-time
          dari Open-Meteo, lalu cek jadwal resmi penyeberangan kepulauan dari UPP
          Kelas II Maccini Baji &amp; Dinas Perhubungan Pangkep.
        </p>
        <p className="relative mt-3 inline-flex flex-wrap items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-[#EAF4EF] ring-1 ring-white/15">
          <MapPin className="h-3.5 w-3.5" />
          Koordinat Perairan Pangkep: {WAVE_LAT}, {WAVE_LNG} · Zona WITA (Asia/Makassar)
        </p>
      </section>

      {/* 1. Cuaca Laut Real-Time */}
      <section className="space-y-4" aria-labelledby="cuaca-laut-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="text-xs font-bold tracking-wide text-[#059669]">
              Data Real-Time Open-Meteo
            </span>
            <h2
              id="cuaca-laut-heading"
              className="mt-1 text-xl font-extrabold tracking-tight text-[#172B25] sm:text-2xl"
            >
              Kondisi Laut Perairan Pangkep Saat Ini
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-[#64748B]">
              Angka di bawah diambil langsung dari Marine API &amp; Weather API Open-Meteo,
              bukan data dummy.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void loadWeather();
            }}
            disabled={weatherLoading}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#075B43]/20 bg-white px-4 text-xs font-bold text-[#075B43] transition-colors hover:bg-[#EAF4EF] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${weatherLoading ? "animate-spin" : ""}`} />
            {weatherLoading ? "Memuat..." : "Perbarui Cuaca"}
          </button>
        </div>

        {weatherFromCache && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/25 bg-amber-50 px-4 py-2.5 text-[11px] font-bold text-amber-900"
          >
            <span className="inline-flex items-center gap-1.5">
              <WifiOff className="h-4 w-4 shrink-0" />
              {OFFLINE_BANNER_TEXT}
            </span>
            <span className="font-semibold text-amber-800">
              Disimpan: {formatCacheTime(weatherSavedAt)}
            </span>
          </div>
        )}

        {weatherLoading && !weather ? (
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="h-72 animate-pulse rounded-[26px] bg-white lg:col-span-7" />
            <div className="grid gap-4 lg:col-span-5">
              <div className="h-32 animate-pulse rounded-[26px] bg-white" />
              <div className="h-32 animate-pulse rounded-[26px] bg-white" />
            </div>
          </div>
        ) : weatherError && !weather ? (
          <div className="rounded-[26px] border border-red-200 bg-white p-8 text-center">
            <CircleAlert className="mx-auto h-8 w-8 text-red-600" />
            <p className="mt-3 text-sm font-bold text-[#172B25]">
              Cuaca laut real-time belum dapat dimuat
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#64748B]">
              {weatherError}
            </p>
            <button
              type="button"
              onClick={() => {
                void loadWeather();
              }}
              className="mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#075B43] px-5 text-xs font-bold text-white hover:bg-[#047857]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Coba Lagi
            </button>
          </div>
        ) : weather && marineCurrent && weatherCurrent && safety ? (
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Kolom kiri: gelombang + grafik */}
            <div className="space-y-4 lg:col-span-7">
              <div className="relative overflow-hidden rounded-[26px] border border-[#075B43]/12 bg-white p-5 shadow-[0_26px_54px_-38px_rgba(7,91,67,0.65)] sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#059669] uppercase">
                      <Waves className="h-4 w-4" />
                      Tinggi Gelombang Saat Ini
                    </p>
                    <p className="mt-2 text-5xl leading-none font-extrabold text-[#075B43] sm:text-6xl">
                      {waveHeight !== null ? waveHeight.toFixed(2) : "-"}
                      <span className="ml-1 text-2xl font-bold text-[#047857] sm:text-3xl">
                        m
                      </span>
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#075B43]/15 bg-[#EAF4EF] px-3 py-1.5 text-[10px] font-bold text-[#075B43]">
                    <Clock className="h-3.5 w-3.5" />
                    {formatWita(marineCurrent.time)}
                  </span>
                </div>

                <div
                  className={`mt-4 flex items-start gap-2.5 rounded-2xl border p-3.5 ${safety.badgeClass}`}
                  role="status"
                >
                  <safety.icon className="mt-0.5 h-5 w-5 shrink-0" />
                  <div>
                    <p className="text-xs font-extrabold sm:text-sm">{safety.label}</p>
                    <p className="mt-0.5 text-[11px] font-medium opacity-80">
                      Status otomatis berdasarkan tinggi gelombang {waveHeight?.toFixed(2)} m
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-semibold text-[#475569]">
                  <span className="rounded-full bg-[#FAFAFC] px-3 py-1.5 ring-1 ring-[#172B25]/8">
                    Periode gelombang:{" "}
                    {typeof marineCurrent.wave_period === "number"
                      ? `${marineCurrent.wave_period.toFixed(1)} detik`
                      : "-"}
                  </span>
                  <span className="rounded-full bg-[#FAFAFC] px-3 py-1.5 ring-1 ring-[#172B25]/8">
                    Arah gelombang: {compassLabel(marineCurrent.wave_direction)}
                  </span>
                </div>
              </div>

              {/* Grafik mini prakiraan per jam */}
              <div className="rounded-[26px] border border-[#172B25]/8 bg-white p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#172B25]">
                      Prakiraan Tinggi Gelombang per Jam Hari Ini
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      Sumber: hourly.wave_height Open-Meteo Marine API · satuan meter · WITA
                    </p>
                  </div>
                  <span className="rounded-full bg-[#EAF4EF] px-2.5 py-1 text-[10px] font-bold text-[#075B43]">
                    Maks. {chartMax.toFixed(2)} m
                  </span>
                </div>

                {chartPoints.length === 0 ? (
                  <p className="mt-4 rounded-2xl bg-[#FAFAFC] p-4 text-center text-xs text-[#64748B]">
                    Data prakiraan per jam belum tersedia dari respons API.
                  </p>
                ) : (
                  <>
                    <div className="mt-5 flex h-32 items-end gap-[2px] sm:gap-1">
                      {chartPoints.map((point) => {
                        const isCurrent = point.hour === currentHour;
                        return (
                          <div
                            key={point.time}
                            className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                            title={`${point.label} WITA — ${point.value.toFixed(2)} m`}
                          >
                            <div
                              className={`w-full rounded-t-md transition-all ${
                                isCurrent
                                  ? "bg-[#075B43]"
                                  : point.value >= 1.5
                                    ? "bg-red-400"
                                    : point.value >= 0.75
                                      ? "bg-amber-400"
                                      : "bg-[#6EE7B7] group-hover:bg-[#34D399]"
                              }`}
                              style={{
                                height: `${Math.max(6, (point.value / chartMax) * 100)}%`,
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-1.5 flex gap-[2px] sm:gap-1">
                      {chartPoints.map((point) => (
                        <span
                          key={point.time}
                          className="min-w-0 flex-1 text-center font-mono text-[8px] font-semibold text-[#94A3B8] sm:text-[9px]"
                        >
                          {Number(point.hour) % 3 === 0 ? point.hour : ""}
                        </span>
                      ))}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[10px] font-semibold text-[#64748B]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-[#6EE7B7]" /> &lt; 0,75 m
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> 0,75–1,5 m
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-red-400" /> &gt; 1,5 m
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-3 rounded-sm bg-[#075B43]" /> Jam ini
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Kolom kanan: angin, suhu, status, BMKG */}
            <div className="space-y-4 lg:col-span-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-[24px] border border-[#172B25]/8 bg-white p-4 sm:p-5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#EAF4EF] text-[#075B43]">
                    <Wind className="h-4.5 w-4.5" />
                  </span>
                  <p className="mt-3 text-[11px] font-bold tracking-wide text-[#64748B] uppercase">
                    Kecepatan Angin
                  </p>
                  <p className="mt-1 text-3xl leading-none font-extrabold text-[#075B43]">
                    {typeof weatherCurrent.wind_speed_10m === "number"
                      ? weatherCurrent.wind_speed_10m.toFixed(1)
                      : "-"}
                    <span className="ml-1 text-sm font-bold text-[#047857]">kn</span>
                  </p>
                  <p className="mt-1.5 text-[11px] leading-snug font-medium text-[#64748B]">
                    Arah: {compassLabel(weatherCurrent.wind_direction_10m)}
                  </p>
                </div>

                <div className="rounded-[24px] border border-[#172B25]/8 bg-white p-4 sm:p-5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
                    <Thermometer className="h-4.5 w-4.5" />
                  </span>
                  <p className="mt-3 text-[11px] font-bold tracking-wide text-[#64748B] uppercase">
                    Suhu Udara / Perairan
                  </p>
                  <p className="mt-1 text-3xl leading-none font-extrabold text-[#075B43]">
                    {typeof weatherCurrent.temperature_2m === "number"
                      ? weatherCurrent.temperature_2m.toFixed(1)
                      : "-"}
                    <span className="ml-1 text-sm font-bold text-[#047857]">°C</span>
                  </p>
                  <p className="mt-1.5 flex items-center gap-1.5 text-[11px] leading-snug font-medium text-[#64748B]">
                    <weatherInfo.icon className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
                    {weatherInfo.label}
                  </p>
                </div>
              </div>

              <div className="rounded-[24px] border border-[#172B25]/8 bg-white p-5">
                <div className="flex items-start gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                      safety.level === "tenang"
                        ? "bg-emerald-50 text-emerald-700"
                        : safety.level === "sedang"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-red-50 text-red-700"
                    }`}
                  >
                    <safety.icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold tracking-wide text-[#64748B] uppercase">
                      Status Keselamatan Pelayaran
                    </p>
                    <p className="mt-1 text-sm leading-snug font-extrabold text-[#172B25]">
                      {safety.label}
                    </p>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#64748B]">
                      Acuan aman: &lt; 0,75 m tenang · 0,75–1,5 m waspada · &gt; 1,5 m tunda
                      penyeberangan.
                    </p>
                  </div>
                </div>

                <div className={`mt-4 rounded-2xl border p-3 text-[11px] leading-relaxed font-medium ${safety.softClass}`}>
                  <p className="flex items-center gap-1.5 font-bold">
                    <LifeBuoy className="h-3.5 w-3.5 shrink-0" />
                    Keselamatan di laut
                  </p>
                  <p className="mt-1">
                    Selalu gunakan pelampung, ikuti arahan petugas dermaga, dan cek prakiraan
                    BMKG sebelum menyeberang ke pulau terluar.
                  </p>
                </div>

                <p className="mt-4 flex items-start gap-1.5 text-[11px] leading-relaxed font-medium text-[#64748B]">
                  <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" />
                  <span>
                    Waktu pembaruan terakhir data cuaca:{" "}
                    <strong className="font-bold text-[#172B25]">
                      {formatWita(weatherCurrent.time || marineCurrent.time)}
                    </strong>
                  </span>
                </p>
                <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-relaxed text-[#94A3B8]">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Sumber: Open-Meteo Marine API &amp; Open-Meteo Weather API untuk titik
                  perairan {WAVE_LAT}, {WAVE_LNG}.
                </p>
              </div>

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
                    <span className="block text-xs font-extrabold">
                      Portal Resmi BMKG Maritim
                    </span>
                    <span className="block text-[11px] font-medium text-[#EAF4EF]/85">
                      Cuaca Perairan Pangkep
                    </span>
                  </span>
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0" />
              </a>
            </div>
          </div>
        ) : null}
      </section>

      {/* 2. Jadwal Kapal Kepulauan */}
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
              Rute resmi berdasarkan data UPP Kelas II Maccini Baji &amp; Dinas Perhubungan
              Pangkep. Admin dapat memperbarui jam dan status operasional di Dashboard Admin.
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
        ) : (
          <div className="grid gap-4 lg:grid-cols-3">
            {SCHEDULE_GROUPS.map((group) => {
              const GroupIcon = group.icon;
              const items = schedules.filter((s) => s.category === group.id);
              return (
                <article
                  key={group.id}
                  className="flex flex-col rounded-[26px] border border-[#172B25]/8 bg-white p-5 shadow-[0_22px_46px_-36px_rgba(7,91,67,0.55)] sm:p-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${group.accentClass}`}>
                      <GroupIcon className="h-5 w-5" />
                    </span>
                    <span className="rounded-full bg-[#172B25]/5 px-2.5 py-1 text-[10px] font-bold tracking-wide text-[#64748B] uppercase">
                      {group.order}
                    </span>
                  </div>
                  <h3 className="mt-3 text-base leading-snug font-extrabold text-[#172B25]">
                    {group.title}
                  </h3>
                  <p className="mt-1 flex items-start gap-1.5 text-[11px] leading-snug font-semibold text-[#075B43]">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {group.location}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
                    {group.description}
                  </p>

                  <div className="mt-4 space-y-3">
                    {items.length === 0 ? (
                      <p className="rounded-2xl border border-dashed border-[#172B25]/15 bg-[#FAFAFC] p-4 text-center text-[11px] font-medium text-[#64748B]">
                        Belum ada jadwal yang tercatat untuk kategori ini.
                      </p>
                    ) : (
                      items.map((item) => {
                        const status = getScheduleStatus(item.status);
                        return (
                          <div
                            key={item.id}
                            className="rounded-2xl border border-[#172B25]/8 bg-[#FAFAFC] p-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <p className="text-[13px] leading-snug font-extrabold text-[#172B25]">
                                {item.route_name}
                              </p>
                              <span
                                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold ${status.badgeClass}`}
                              >
                                <span className={`h-1.5 w-1.5 rounded-full ${status.dotClass}`} />
                                {status.label}
                              </span>
                            </div>

                            {item.vessel &&
                              item.vessel !== group.title &&
                              !item.route_name
                                .toLowerCase()
                                .includes(item.vessel.toLowerCase()) && (
                                <p className="mt-1 text-[11px] font-semibold text-[#64748B]">
                                  {item.vessel}
                                </p>
                              )}

                            <div className="mt-3 grid grid-cols-1 gap-2 text-[11px] sm:grid-cols-2">
                              <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-[#172B25]/6">
                                <p className="flex items-center gap-1 text-[10px] font-bold tracking-wide text-[#64748B] uppercase">
                                  <Clock className="h-3 w-3 text-[#059669]" />
                                  Keberangkatan
                                </p>
                                <p className="mt-1 font-extrabold text-[#172B25]">
                                  {item.departure_time || "-"}
                                </p>
                              </div>
                              <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-[#172B25]/6">
                                <p className="flex items-center gap-1 text-[10px] font-bold tracking-wide text-[#64748B] uppercase">
                                  <CalendarDays className="h-3 w-3 text-[#059669]" />
                                  Kepulangan
                                </p>
                                <p className="mt-1 font-extrabold text-[#172B25]">
                                  {item.return_time || "-"}
                                </p>
                              </div>
                              {item.duration && (
                                <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-[#172B25]/6">
                                  <p className="text-[10px] font-bold tracking-wide text-[#64748B] uppercase">
                                    Estimasi Tempuh
                                  </p>
                                  <p className="mt-1 font-extrabold text-[#172B25]">
                                    {item.duration}
                                  </p>
                                </div>
                              )}
                              {item.operating_days && (
                                <div className="rounded-xl bg-white px-3 py-2 ring-1 ring-[#172B25]/6">
                                  <p className="text-[10px] font-bold tracking-wide text-[#64748B] uppercase">
                                    Hari Operasi
                                  </p>
                                  <p className="mt-1 font-extrabold text-[#172B25]">
                                    {item.operating_days}
                                  </p>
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
                                    <span className="font-bold">Tujuan:</span>{" "}
                                    {item.destination}
                                  </>
                                )}
                              </p>
                            )}

                            {item.status_note && (
                              <p className="mt-2 rounded-xl bg-white px-3 py-2 text-[11px] leading-relaxed text-[#64748B] ring-1 ring-[#172B25]/6">
                                {item.status_note}
                              </p>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  {group.id === "perintis" && (
                    <div className="mt-4 space-y-2.5 rounded-2xl border border-[#075B43]/12 bg-[#EAF4EF]/70 p-4">
                      <p className="text-[11px] leading-relaxed font-semibold text-[#075B43]">
                        Jadwal voyage KM Sabuk Nusantara dapat berubah sesuai kondisi laut.
                        Cek halaman resmi UPP Kelas II Maccini Baji atau hubungi kontak
                        petugas.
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
          Sumber jadwal: UPP Kelas II Maccini Baji &amp; Dinas Perhubungan Kabupaten Pangkep.
          Jam keberangkatan dapat berubah sesuai cuaca dan kondisi operasional. Terakhir
          diperbarui: {formatCacheTime(schedulesSavedAt)}.
        </p>
      </section>
    </div>
  );
}
