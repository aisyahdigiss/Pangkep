import { useEffect, useState } from "react";
import {
  Anchor,
  Bus,
  CloudSun,
  Compass,
  Droplets,
  RefreshCw,
  Ship,
  Thermometer,
  Waves,
  Wind,
  X,
} from "lucide-react";
import { getMarineWeather, weatherLabel, windDirectionLabel, type MarineWeather } from "../lib/marineWeather";

interface MarineInfoPanelProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Static ferry/transport schedule serving Pangkep's Spermonde islands.
 * Kept in-file so the panel works fully offline; labeled as estimasi.
 */
const FERRY_SCHEDULE = [
  {
    route: "Pangkajene → Pulau Camba-Cambang",
    detail: "Via Pelabuhan Maccini Baji / Dermaga Seyrang",
    times: ["07.00", "11.00", "15.00"],
    note: "Kapal penumpang kecil, ±45 menit",
  },
  {
    route: "Pangkajene → Pulau Kapoposang",
    detail: "Via Pelabuhan Maccini Baji",
    times: ["07.30", "12.00", "16.00"],
    note: "Kapal penumpang, ±1,5 jam — terakhir bergantung cuaca",
  },
  {
    route: "Pangkajene → Pulau Panambungan",
    detail: "Via Pelabuhan Maccini Baji",
    times: ["07.00", "13.00"],
    note: "Kapal penumpang, ±1 jam",
  },
  {
    route: "Pangkajene → Kepulauan Kalmas (Kalu-Kalukuang)",
    detail: "Via Pelabuhan Maccini Baji / Paotere (Makassar)",
    times: ["06.30 (Sabtu)", "14.00 (Senin, Rabu, Jumat)"],
    note: "Kapal perintis / kayu, ±4–6 jam — jadwal dapat berubah mengikuti cuaca",
  },
  {
    route: "Pangkajene → Liukang Tangaya (Sapuka)",
    detail: "Kapal perintis dari Pelabuhan Paotere, Makassar",
    times: ["Pelayaran Mingguan — cek di pelabuhan"],
    note: "±8–10 jam, hanya saat laut bersahabat",
  },
];

const ISLAND_TIPS = [
  "Cek tinggi gelombang sebelum berangkat — hindari pelayaran saat gelombang di atas 1,5 m.",
  "Bawa uang tunai pecahan kecil; banyak pulau belum memiliki QRIS/ATM.",
  "Sinyal seluler terbatas di kepulauan terjauh; unduh peta offline sebelum berangkat.",
  "Hargai adat setempat dan jangan tinggalkan sampah plastik di pulau.",
];

export function MarineInfoPanel({ open, onClose }: MarineInfoPanelProps) {
  const [weather, setWeather] = useState<MarineWeather | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    getMarineWeather().then((w) => {
      if (cancelled) return;
      setWeather(w);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open, reloadKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    let pushed = false;
    try {
      window.history.pushState({ pkPanel: "marine" }, "", window.location.hash || "#about-pangkep");
      pushed = true;
    } catch {
      pushed = false;
    }
    const onPop = () => onClose();
    if (pushed) window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (pushed) window.removeEventListener("popstate", onPop);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const waveText =
    weather?.waveHeightM != null
      ? `${weather.waveHeightM.toFixed(1)} m`
      : "Tenang — data gelombang belum tersedia di titik ini";
  const waveAdvice =
    weather?.waveHeightM == null
      ? "Konfirmasi kondisi laut ke nakhoda sebelum berangkat."
      : weather.waveHeightM >= 2
        ? "Gelombang tinggi — tunda pelayaran ke pulau jauh."
        : weather.waveHeightM >= 1.25
          ? "Laut agak bergelombang — berhati-hatilah di perjalanan."
          : "Laut relatif tenang, aman untuk pelayaran pulau dekat.";

  return (
    <div
      className="fixed inset-0 z-[65] bg-[#0B1120]/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Cuaca laut dan jadwal kapal Pangkep"
      onClick={onClose}
    >
      <div
        className="pk-sheet-up fixed inset-x-0 bottom-0 z-[70] flex max-h-[88dvh] flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:inset-y-0 sm:right-0 sm:left-auto sm:h-full sm:max-h-none sm:w-[min(460px,94vw)] sm:rounded-t-none sm:rounded-l-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2 h-1.5 w-12 rounded-full bg-[#172B25]/15 sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 sm:px-6 sm:pt-6">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.08em] text-sky-700 uppercase">
              <Anchor className="h-3.5 w-3.5 shrink-0" />
              Cuaca Laut &amp; Jadwal Kapal
            </p>
            <h3 className="mt-1 text-xl leading-tight font-extrabold text-[#172B25]">
              Perairan Pangkep — Spermonde
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
              Titik pantau {-4.83}, {119.35} (perairan Maccini Baji). Data cuaca dari Open-Meteo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup cuaca laut dan jadwal kapal"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FAFAFC] text-[#334155] ring-1 ring-[#172B25]/10 transition-colors hover:bg-sky-50 hover:text-sky-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
          <div className="space-y-4">
            {/* Cuaca laut */}
            <section aria-label="Cuaca laut terkini" className="rounded-3xl border border-sky-100 bg-gradient-to-br from-sky-50 to-white p-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="flex items-center gap-2 text-sm font-extrabold text-[#172B25]">
                  <Waves className="h-4 w-4 text-sky-700" />
                  Cuaca &amp; Laut Saat Ini
                </h4>
                <button
                  type="button"
                  onClick={() => setReloadKey((k) => k + 1)}
                  aria-label="Muat ulang cuaca"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-sky-700 ring-1 ring-sky-100 transition-colors hover:bg-sky-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                </button>
              </div>

              {loading && !weather ? (
                <p className="py-6 text-center text-sm text-[#64748B]">Memuat cuaca laut…</p>
              ) : weather ? (
                <>
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl bg-white p-3 ring-1 ring-sky-100">
                      <p className="flex items-center gap-1 text-[10px] font-bold tracking-wide text-sky-700 uppercase">
                        <Waves className="h-3 w-3" /> Tinggi Gelombang
                      </p>
                      <p className="mt-1 text-lg font-extrabold text-[#172B25] tabular-nums">{waveText}</p>
                      {weather.wavePeriodS != null && (
                        <p className="text-[11px] text-[#64748B] tabular-nums">Periode {weather.wavePeriodS.toFixed(1)} dtk</p>
                      )}
                    </div>
                    <div className="rounded-2xl bg-white p-3 ring-1 ring-sky-100">
                      <p className="flex items-center gap-1 text-[10px] font-bold tracking-wide text-sky-700 uppercase">
                        <Wind className="h-3 w-3" /> Angin
                      </p>
                      <p className="mt-1 text-lg font-extrabold text-[#172B25] tabular-nums">
                        {weather.windSpeedKmh != null ? `${Math.round(weather.windSpeedKmh)} km/jam` : "-"}
                      </p>
                      <p className="flex items-center gap-1 text-[11px] text-[#64748B]">
                        dari {windDirectionLabel(weather.windDirectionDeg)}
                        <Compass className="h-3 w-3 shrink-0" />
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white p-3 ring-1 ring-sky-100">
                      <p className="flex items-center gap-1 text-[10px] font-bold tracking-wide text-sky-700 uppercase">
                        <Thermometer className="h-3 w-3" /> Suhu
                      </p>
                      <p className="mt-1 text-lg font-extrabold text-[#172B25] tabular-nums">
                        {weather.temperatureC != null ? `${Math.round(weather.temperatureC)}°C` : "-"}
                      </p>
                      <p className="flex items-center gap-1 text-[11px] text-[#64748B]">
                        <CloudSun className="h-3 w-3 shrink-0" />
                        {weatherLabel(weather.weatherCode)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white p-3 ring-1 ring-sky-100">
                      <p className="flex items-center gap-1 text-[10px] font-bold tracking-wide text-sky-700 uppercase">
                        <Droplets className="h-3 w-3" /> Arah Gelombang
                      </p>
                      <p className="mt-1 text-lg font-extrabold text-[#172B25] tabular-nums">
                        {weather.waveDirectionDeg != null ? `${Math.round(weather.waveDirectionDeg)}°` : "-"}
                      </p>
                      <p className="text-[11px] text-[#64748B]">menuju/pembentuk dari {windDirectionLabel(weather.waveDirectionDeg)}</p>
                    </div>
                  </div>
                  <p className="mt-3 rounded-xl bg-sky-700/10 px-3 py-2 text-[11px] leading-relaxed font-semibold text-sky-900">
                    {waveAdvice}
                  </p>
                  <p className="mt-2 text-[11px] text-[#64748B]">
                    {weather.fromCache ? "Menampilkan data terakhir yang tersimpan (sedang offline / jaringan lambat). " : ""}
                    Terakhir diperbarui {weather.fetchedAtWita} WITA.
                  </p>
                </>
              ) : (
                <p className="py-6 text-center text-sm text-[#64748B]">
                  Data cuaca belum tersedia. Periksa koneksi lalu coba lagi.
                </p>
              )}
            </section>

            {/* Jadwal kapal */}
            <section aria-label="Jadwal kapal pulau" className="space-y-3">
              <h4 className="flex items-center gap-2 text-sm font-extrabold text-[#172B25]">
                <Ship className="h-4 w-4 text-[#075B43]" />
                Jadwal Kapal ke Pulau (Estimasi)
              </h4>
              <ul className="space-y-2.5">
                {FERRY_SCHEDULE.map((f) => (
                  <li key={f.route} className="rounded-2xl border border-[#172B25]/8 bg-[#FAFAFC] p-3.5">
                    <p className="text-sm font-extrabold text-[#172B25]">{f.route}</p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">{f.detail}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {f.times.map((t) => (
                        <span key={t} className="rounded-full bg-[#EAF4EF] px-2.5 py-1 text-[11px] font-bold text-[#075B43] tabular-nums">
                          {t}
                        </span>
                      ))}
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#64748B]">{f.note}</p>
                  </li>
                ))}
              </ul>
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] leading-relaxed font-semibold text-amber-800 ring-1 ring-amber-600/15">
                Jadwal bersifat estimasi dan dapat berubah mengikuti kondisi cuaca serta arus laut. Selalu konfirmasi
                ke pengelola pelabuhan / nakhoda sebelum berangkat.
              </p>
            </section>

            {/* Tips */}
            <section aria-label="Tips perjalanan pulau" className="rounded-3xl border border-[#172B25]/8 bg-white p-4">
              <h4 className="flex items-center gap-2 text-sm font-extrabold text-[#172B25]">
                <Bus className="h-4 w-4 text-[#075B43]" />
                Tips Berangkat ke Pulau
              </h4>
              <ul className="mt-2 space-y-1.5">
                {ISLAND_TIPS.map((tip) => (
                  <li key={tip} className="flex gap-2 text-[12px] leading-relaxed text-[#475569]">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#059669]" aria-hidden="true" />
                    {tip}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>

        <div className="border-t border-[#172B25]/8 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] w-full rounded-xl bg-[#172B25] text-sm font-bold text-white hover:bg-[#075B43]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
