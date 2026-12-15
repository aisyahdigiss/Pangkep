import { readFileSync, writeFileSync } from "node:fs";

const BT = String.fromCharCode(96);

function patch(path, reps) {
  let s = readFileSync(path, "utf8");
  const nl = s.includes("\r\n") ? "\r\n" : "\n";
  let t = s.replaceAll("\r\n", "\n").replaceAll("\r", "\n");
  for (const [o, n] of reps) {
    if (!t.includes(o)) { console.error("NOT FOUND " + path + ": " + o.slice(0, 180)); process.exit(1); }
    t = t.split(o).join(n);
  }
  writeFileSync(path, t.replaceAll("\n", nl));
  console.log("patched " + path);
}

// 1. server: POST /api/admin/umkm must insert products sent on create
patch("server.ts", [
  [
    `      const userId = Number(userRes.lastInsertRowid);
      await db.execute({
        sql: \`INSERT INTO umkm_profiles (user_id, owner_name, business_name, category, region, village, whatsapp, payment_method, qris_image_url, place_id, status)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved')\`,`,
    `      const userId = Number(userRes.lastInsertRowid);
      const profileRes = await db.execute({
        sql: \`INSERT INTO umkm_profiles (user_id, owner_name, business_name, category, region, village, whatsapp, payment_method, qris_image_url, place_id, status)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved')\`,`
  ],
  [
    `          b.placeId ? Number(b.placeId) : null,
        ],
      });
      res.status(201).json({ message: "UMKM baru berhasil ditambahkan." });`,
    `          b.placeId ? Number(b.placeId) : null,
        ],
      });
      const profileId = Number(profileRes.lastInsertRowid);
      if (Array.isArray(b.products)) {
        for (const p of b.products as Array<Record<string, unknown>>) {
          const pname = String(p?.name ?? "").trim();
          if (!pname) continue;
          const pimage = String(p?.imageUrl ?? p?.image_url ?? "").trim();
          if (pimage && !isSafeImageUrl(pimage)) continue;
          await db.execute({
            sql: "INSERT INTO products (umkm_id, name, price, unit, description, image_url, is_available) VALUES (?, ?, ?, ?, ?, ?, ?)",
            args: [
              profileId,
              pname.slice(0, 160),
              Number(p.price) || 0,
              String(p.unit || "porsi").slice(0, 40),
              String(p.description ?? "").slice(0, 1000),
              pimage || null,
              p.isAvailable === false || p.is_available === 0 ? 0 : 1,
            ],
          });
        }
      }
      res.status(201).json({ message: "UMKM baru berhasil ditambahkan.", id: profileId });`
  ],
]);

// 2. App.tsx: keep siteSettings + districtOverrides in state, pass down
patch("src/App.tsx", [
  [
    `} from "./types";`,
    `  DistrictOverrides,
  SiteSettings,
} from "./types";
import { parseSiteSettings } from "./lib/siteSettings";`
  ],
  [
    `  const [umkmStores, setUmkmStores] = useState<UmkmProfile[]>([]);`,
    `  const [umkmStores, setUmkmStores] = useState<UmkmProfile[]>([]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>({});
  const [districtOverrides, setDistrictOverrides] = useState<DistrictOverrides>({});`
  ],
  [
    `      setUmkmStores(data.umkmStores || []);`,
    `      setUmkmStores(data.umkmStores || []);
      setSiteSettings(parseSiteSettings(data.siteSettings));
      setDistrictOverrides(data.districtOverrides || {});`
  ],
  [
    `              <HomeView
                places={places}
                umkmStores={umkmStores}`,
    `              <HomeView
                places={places}
                umkmStores={umkmStores}
                siteSettings={siteSettings}`
  ],
  [
    `{page === "about-pangkep" && <AboutPangkepView onNavigate={navigate} places={places} umkmStores={umkmStores} onSelectPlace={handleSelectPlace} />}`,
    `{page === "about-pangkep" && <AboutPangkepView onNavigate={navigate} places={places} umkmStores={umkmStores} onSelectPlace={handleSelectPlace} aboutHeroImage={siteSettings.aboutHeroImage} homeTitle={siteSettings.homeTitle} homeSubtitle={siteSettings.homeSubtitle} districtOverrides={districtOverrides} />}`
  ],
  [
    `{page === "maritime" && <MaritimeView />}`,
    `{page === "maritime" && <MaritimeView heroImage={siteSettings.maritimeHeroImage} />}`
  ],
]);

// 3. HomeView: use getHomeSlides(siteSettings); Home > slideIndex guard
patch("src/components/HomeView.tsx", [
  [
    `import type { AppPage, Place, UmkmProfile } from "../types";
import { totalUmkmCount } from "../lib/umkmCounts";`,
    `import type { AppPage, Place, SiteSettings, UmkmProfile } from "../types";
import { totalUmkmCount } from "../lib/umkmCounts";
import { getHomeSlides } from "../lib/siteSettings";`
  ],
  [
    `  umkmStores?: UmkmProfile[];`,
    `  umkmStores?: UmkmProfile[];
  siteSettings?: SiteSettings | null;`
  ],
  [
    `export function HomeView({ places, umkmStores = [], onSelectPlace, onNavigate }: HomeViewProps) {`,
    `export function HomeView({ places, umkmStores = [], siteSettings, onSelectPlace, onNavigate }: HomeViewProps) {
  const SLIDES = getHomeSlides(siteSettings);`
  ],
]);

// 4. MaritimeView: prop heroImage overrides static import
patch("src/components/MaritimeView.tsx", [
  [
    `export function MaritimeView() {`,
    `export function MaritimeView({ heroImage }: { heroImage?: string } = {}) {
  const heroSrc = heroImage?.trim() ? heroImage : marineHeroSrc;`
  ],
  [
    `          src={marineHeroSrc}`,
    `          src={heroSrc}`
  ],
]);

// 5. AboutPangkepView: hero override + district overrides merged into profiles
patch("src/components/AboutPangkepView.tsx", [
  [
    `import type { AppPage, Place, UmkmProfile } from "../types";`,
    `import type { AppPage, DistrictOverrides, Place, UmkmProfile } from "../types";`
  ],
  [
    `function mergeDistricts(apiDistricts: WilayahDistrictRaw[]): District[] {
  const officialNameByCode = new Map(apiDistricts.map((d) => [d.code, d.name]));
  const merged: District[] = DISTRICT_PROFILES.map(({ fallbackName, ...profile }) => ({
    ...profile,
    name: officialNameByCode.get(profile.code) ?? fallbackName,
  }));`,
    `function applyDistrictOverrides(list: District[], overrides?: DistrictOverrides): District[] {
  if (!overrides || Object.keys(overrides).length === 0) return list;
  return list.map((d) => {
    const o = overrides[d.code];
    if (!o) return d;
    return {
      ...d,
      commodities: o.commodities && o.commodities.length > 0 ? o.commodities : d.commodities,
      summary: o.summary?.trim() ? o.summary : d.summary,
      photo: o.photo?.trim() ? o.photo : d.photo,
      photoAlt: o.photoAlt?.trim() ? o.photoAlt : d.photoAlt,
    };
  });
}

function mergeDistricts(apiDistricts: WilayahDistrictRaw[]): District[] {
  const officialNameByCode = new Map(apiDistricts.map((d) => [d.code, d.name]));
  const merged: District[] = DISTRICT_PROFILES.map(({ fallbackName, ...profile }) => ({
    ...profile,
    name: officialNameByCode.get(profile.code) ?? fallbackName,
  }));`
  ],
  [
    `export function AboutPangkepView({
  onNavigate,
  places = [],
  umkmStores = [],
  onSelectPlace,
}: {
  onNavigate: (page: AppPage, opts?: AboutPangkepFilter) => void;
  places?: Place[];
  umkmStores?: UmkmProfile[];
  /** Buka detail wisata/UMKM dari panel kecamatan; App meneruskan handler-nya. */
  onSelectPlace?: (place: Place) => void;
}) {`,
    `export function AboutPangkepView({
  onNavigate,
  places = [],
  umkmStores = [],
  onSelectPlace,
  aboutHeroImage,
  homeTitle,
  homeSubtitle,
  districtOverrides,
}: {
  onNavigate: (page: AppPage, opts?: AboutPangkepFilter) => void;
  places?: Place[];
  umkmStores?: UmkmProfile[];
  /** Buka detail wisata/UMKM dari panel kecamatan; App meneruskan handler-nya. */
  onSelectPlace?: (place: Place) => void;
  aboutHeroImage?: string;
  homeTitle?: string;
  homeSubtitle?: string;
  districtOverrides?: DistrictOverrides;
}) {
  const heroSrc = aboutHeroImage?.trim() ? aboutHeroImage : aboutHeroSrc;`
  ],
  [
    `  const loadDistricts = useCallback(async () => {
    setDistrictSource("loading");
    try {
      const res = await api.getWilayahDistricts();
      if (!Array.isArray(res.data) || res.data.length === 0) {
        throw new Error("Data kecamatan resmi kosong.");
      }
      setDistricts(mergeDistricts(res.data));
      setDistrictUpdatedAt(res.meta?.updated_at ?? null);
      setDistrictSource("live");
    } catch {
      setDistricts(FALLBACK_DISTRICTS);
      setDistrictSource("fallback");
    }
  }, []);`,
    `  const loadDistricts = useCallback(async () => {
    setDistrictSource("loading");
    try {
      const res = await api.getWilayahDistricts();
      if (!Array.isArray(res.data) || res.data.length === 0) {
        throw new Error("Data kecamatan resmi kosong.");
      }
      setDistricts(applyDistrictOverrides(mergeDistricts(res.data), districtOverrides));
      setDistrictUpdatedAt(res.meta?.updated_at ?? null);
      setDistrictSource("live");
    } catch {
      setDistricts(applyDistrictOverrides(FALLBACK_DISTRICTS, districtOverrides));
      setDistrictSource("fallback");
    }
  }, [districtOverrides]);

  // Perubahan override dari Admin langsung menimpa tampilan tanpa reload panjang.
  useEffect(() => {
    setDistricts((prev) =>
      applyDistrictOverrides(
        prev.map((d) => {
          const base = FALLBACK_DISTRICTS.find((f) => f.code === d.code);
          return base ? { ...d, ...base, name: d.name } : d;
        }),
        districtOverrides
      )
    );
  }, [districtOverrides]);`
  ],
  [
    `          src={aboutHeroSrc}`,
    `          src={heroSrc}`
  ],
]);

// 6. CultureEventsView: badge status otomatis dari tanggal, + jam, + makna cerita
patch("src/components/CultureEventsView.tsx", [
  [
    `import type { AppPage, Place, RegionalEvent, Story } from "../types";
import { PlaceCard } from "./PlaceCard";`,
    `import type { AppPage, Place, RegionalEvent, Story } from "../types";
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
  if (start && end && end !== start) return start + " \\u2013 " + end;
  return start || ev.event_date || "Jadwal menyusul";
}`
  ],
  [
    `                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#075B43]">
                      <span>{ev.category}</span>
                    </div>`,
    `                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#075B43]">
                      <span>{ev.category}</span>
                      {(() => {
                        const st = eventStatusLabel(ev);
                        return (
                          <span className={\`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold \${st.cls}\`}>
                            {st.label}
                          </span>
                        );
                      })()}
                    </div>`
  ],
  [
    `                      <span>{ev.event_date}</span>`,
    `                      <span>
                        {formatEventDate(ev)}
                        {ev.event_time ? \` \\u00b7 \${ev.event_time}\` : ""}
                      </span>`
  ],
  [
    `            <p className="mt-6 text-base leading-relaxed text-[#172B25]">
              {activeStory.content}
            </p>`,
    `            <p className="mt-6 text-base leading-relaxed text-[#172B25]">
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
            ) : null}`
  ],
]);

// 7. AdminDashboardView: add form fields for place (tips, accessibility, menu, kontak, range harga, estimasi)
patch("src/components/AdminDashboardView.tsx", [
  [
    `              <label className="flex items-center gap-2 text-xs font-semibold text-[#172B25]">
                <input
                  type="checkbox"
                  checked={formPopular}
                  onChange={(e) => setFormPopular(e.target.checked)}
                />
                Tandai sebagai Destinasi Populer
              </label>`,
    `              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">Tingkat Akses / Aksesibilitas</label>
                <input
                  type="text"
                  value={formAccessibility}
                  onChange={(e) => setFormAccessibility(e.target.value)}
                  placeholder="mis. 20 menit jalan kaki, medan terjal, perlu sandal gunung"
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">Tips Perjalanan / Tips Pengunjung</label>
                <textarea
                  rows={3}
                  value={formTips}
                  onChange={(e) => setFormTips(e.target.value)}
                  placeholder="mis. Bawa sandal gunung anti-selip, uang tunai pecahan kecil, pakaian ganti & dry bag, sunblock, air minum, power bank"
                  className="mt-1 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] p-3 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">Menu / Produk & Harga (satu per baris, untuk kuliner/UMKM)</label>
                <textarea
                  rows={3}
                  value={formMenuText}
                  onChange={(e) => setFormMenuText(e.target.value)}
                  placeholder={"Sop Saudara \\u2014 Rp25.000\\nBandeng tanpa duri \\u2014 Rp45.000"}
                  className="mt-1 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] p-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Info Kontak / WhatsApp</label>
                <input
                  type="text"
                  value={formContact}
                  onChange={(e) => setFormContact(e.target.value)}
                  placeholder="mis. 0812-xxxx-xxxx"
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Kisaran Harga</label>
                <input
                  type="text"
                  value={formPriceRange}
                  onChange={(e) => setFormPriceRange(e.target.value)}
                  placeholder="mis. Rp10.000 \\u2013 Rp50.000"
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172B25]">Estimasi Biaya Kunjungan (Rp)</label>
                <input
                  type="number"
                  min="0"
                  value={formEstimatedCost}
                  onChange={(e) => setFormEstimatedCost(e.target.value)}
                  placeholder="mis. 50000"
                  className="mt-1 h-10 w-full rounded-xl border border-[#172B25]/12 bg-[#F8FAF9] px-3 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-[#172B25]">
                <input
                  type="checkbox"
                  checked={formPopular}
                  onChange={(e) => setFormPopular(e.target.checked)}
                />
                Tandai sebagai Destinasi Populer
              </label>`
  ],
  [
    `              <div>
                <label className="text-xs font-bold text-[#172B25]">Kecamatan *</label>
                <input
                  type="text"`,
    `              <div>
                <label className="text-xs font-bold text-[#172B25]">Kecamatan *</label>
                <input
                  list="admin-district-options"
                  type="text"`
  ],
]);

// add datalist for districts right after Kecamatan input closing: insert before Alamat label block
patch("src/components/AdminDashboardView.tsx", [
  [
    `              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">Alamat</label>`,
    `              <datalist id="admin-district-options">
                {["Liukang Tangaya","Liukang Kalmas","Liukang Tupabbiring","Pangkajene","Balocci","Bungoro","Labakkang","Ma'rang","Segeri","Minasate'ne","Mandalle","Tondong Tallasa","Liukang Tupabbiring Utara"].map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>

              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[#172B25]">Alamat</label>`
  ],
]);

console.log("ALL OK");
console.log("BT unused guard:", BT.length);
