import { readFileSync, writeFileSync } from "node:fs";

const path = "src/components/AdminDashboardView.tsx";
let s = readFileSync(path, "utf8");
const nl = s.includes("\r\n") ? "\r\n" : "\n";
let t = s.replaceAll("\r\n", "\n");

function rep(oldStr, newStr, label) {
  if (!t.includes(oldStr)) { console.error("NOT FOUND: " + label + "\n" + oldStr.slice(0, 200)); process.exit(1); }
  t = t.replace(oldStr, newStr);
  console.log("ok: " + label);
}

// 1. Imports
rep(
  `import type {
  Category,
  Contribution,
  Place,
  RegionalEvent,
  Review,
  ShipSchedule,
  ShipScheduleInput,
} from "../types";`,
  `import type {
  Category,
  Contribution,
  Place,
  RegionalEvent,
  Review,
  ShipSchedule,
  ShipScheduleInput,
} from "../types";
import {
  AdminBudayaSection,
  AdminDataTools,
  AdminDistrictsSection,
  AdminEventsSection,
  AdminHeroSection,
  AdminUmkmSection,
} from "./AdminCrudSections";`,
  "imports"
);

// 2. Tab type
rep(
  `  const [tab, setTab] = useState<
    "overview" | "places" | "events" | "contributions" | "reviews" | "users" | "schedules"
  >("overview");`,
  `  const [tab, setTab] = useState<
    | "overview"
    | "hero"
    | "places"
    | "budaya"
    | "events"
    | "umkm"
    | "schedules"
    | "districts"
    | "contributions"
    | "reviews"
    | "users"
  >("overview");`,
  "tab type"
);

// 3. Place extra fields state
rep(
  `  const [formPopular, setFormPopular] = useState(false);
  const [formLocalGem, setFormLocalGem] = useState(false);`,
  `  const [formPopular, setFormPopular] = useState(false);
  const [formLocalGem, setFormLocalGem] = useState(false);
  const [formTips, setFormTips] = useState("");
  const [formAccessibility, setFormAccessibility] = useState("");
  const [formMenuText, setFormMenuText] = useState("");
  const [formContact, setFormContact] = useState("");
  const [formPriceRange, setFormPriceRange] = useState("");
  const [formEstimatedCost, setFormEstimatedCost] = useState("");
  const [placeFilter, setPlaceFilter] = useState<"all" | "destination" | "culinary" | "umkm">("all");`,
  "place extra state"
);

// 4. openCreateModal resets new fields
rep(
  `    setFormPopular(false);
    setFormLocalGem(false);
  };`,
  `    setFormPopular(false);
    setFormLocalGem(false);
    setFormTips("");
    setFormAccessibility("");
    setFormMenuText("");
    setFormContact("");
    setFormPriceRange("");
    setFormEstimatedCost("");
  };`,
  "create reset"
);

// 5. openEditModal fills new fields
rep(
  `    setFormPopular(Boolean(p.is_popular));
    setFormLocalGem(Boolean(p.is_local_gem));
  };`,
  `    setFormPopular(Boolean(p.is_popular));
    setFormLocalGem(Boolean(p.is_local_gem));
    setFormTips(p.tips ?? "");
    setFormAccessibility(p.accessibility ?? "");
    setFormContact(p.contact_info ?? "");
    setFormPriceRange(p.price_range ?? "");
    setFormEstimatedCost(p.estimated_cost_idr ? String(p.estimated_cost_idr) : "");
    try {
      const menu = JSON.parse(p.menu_or_products_json || "[]") as string[];
      setFormMenuText(Array.isArray(menu) ? menu.join("\\n") : "");
    } catch {
      setFormMenuText("");
    }
  };`,
  "edit fill"
);

// 6. handleSavePlace sends new fields
rep(
  `          imageUrl: formImageUrl || undefined,
          isPopular: formPopular,
          isLocalGem: formLocalGem,
          isDemo: false,
        });`,
  `          imageUrl: formImageUrl || undefined,
          isPopular: formPopular,
          isLocalGem: formLocalGem,
          isDemo: false,
          tips: formTips || undefined,
          accessibility: formAccessibility || undefined,
          contactInfo: formContact || undefined,
          priceRange: formPriceRange || undefined,
          estimatedCostIdr: formEstimatedCost ? Number(formEstimatedCost) : undefined,
          menuOrProducts: formMenuText.split("\\n").map((x) => x.trim()).filter(Boolean),
        });`,
  "create payload"
);

rep(
  `          imageUrl: formImageUrl || undefined,
          isPopular: formPopular,
          isLocalGem: formLocalGem,
        });`,
  `          imageUrl: formImageUrl || undefined,
          isPopular: formPopular,
          isLocalGem: formLocalGem,
          tips: formTips,
          accessibility: formAccessibility,
          contactInfo: formContact,
          priceRange: formPriceRange,
          estimatedCostIdr: formEstimatedCost ? Number(formEstimatedCost) : undefined,
          menuOrProducts: formMenuText.split("\\n").map((x) => x.trim()).filter(Boolean),
        });`,
  "update payload"
);

// 7. Tabs bar: horizontal scroll + new tabs
rep(
  `      {/* Admin Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#172B25]/8 pb-3">`,
  `      {/* Admin Tabs */}
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto border-b border-[#172B25]/8 px-1 pb-3">`,
  "tabs scroll class"
);

rep(
  `          { id: "places", label: "Kelola Destinasi, Kuliner & UMKM" },
          {
            id: "events",
            label: \`Kelola Event & Festival (\${overview?.stats.eventsCount ?? 0})\`,
          },
          { id: "schedules", label: "Kelola Jadwal Kapal" },
          { id: "users", label: "Pengguna & Kategori" },`,
  `          { id: "hero", label: "Hero & Banner Utama" },
          { id: "places", label: "Wisata & Hidden Gems" },
          { id: "budaya", label: "Budaya & Cerita Rakyat" },
          {
            id: "events",
            label: \`Events & Agenda (\${overview?.stats.eventsCount ?? 0})\`,
          },
          { id: "umkm", label: "Direktori UMKM & Produk" },
          { id: "schedules", label: "Jadwal Kapal & Dermaga" },
          { id: "districts", label: "Kecamatan / Hasil Bumi" },
          { id: "users", label: "Pengguna & Kategori" },`,
  "tabs list"
);

rep(
  `            className={\`min-h-[40px] rounded-xl px-4 text-xs font-bold transition-colors \${`,
  `            className={\`min-h-[40px] shrink-0 whitespace-nowrap rounded-xl px-4 text-xs font-bold transition-colors \${`,
  "tab button style"
);

// 8. Insert new tab contents before places tab check.
// Find the anchor of places tab rendering.
const placesAnchor = `          {tab === "places" && (`;
if (!t.includes(placesAnchor)) { console.error("places anchor not found"); process.exit(1); }
const newSections = `          {tab === "hero" && (
            <AdminHeroSection onRefreshPublicData={onRefreshPublicData} onNotify={onNotify} />
          )}

          {tab === "budaya" && (
            <AdminBudayaSection onRefreshPublicData={onRefreshPublicData} onNotify={onNotify} />
          )}

          {tab === "umkm" && (
            <AdminUmkmSection onRefreshPublicData={onRefreshPublicData} onNotify={onNotify} />
          )}

          {tab === "districts" && (
            <AdminDistrictsSection onRefreshPublicData={onRefreshPublicData} onNotify={onNotify} />
          )}

`;
t = t.replace(placesAnchor, newSections + placesAnchor);
console.log("ok: new sections inserted");

// 9. Overview: add data tools at end of overview block.
// Anchor: the Top Places closing div before </div>\n          )}\n\n          {tab === "contributions"
const overviewAnchor = `          {tab === "contributions" && (`;
if (!t.includes(overviewAnchor)) { console.error("overview anchor not found"); process.exit(1); }
// Insert backup/reset into overview before contributions tab block starts is wrong place;
// instead append inside overview: find the closing of overview section.
// Simpler: add a standalone tools block rendered when tab === overview by inserting before contributions check with its own condition.
t = t.replace(
  overviewAnchor,
  `          {tab === "overview" && (
            <AdminDataTools onRefreshPublicData={onRefreshPublicData} onNotify={onNotify} />
          )}

` + overviewAnchor
);
console.log("ok: data tools in overview");

// 10. Replace events tab content with AdminEventsSection.
// The old events block starts with:           {tab === "events" && (
// and ends right before           {tab === "schedules" && (
const evStart = t.indexOf(`          {tab === "events" && (`);
const evEnd = t.indexOf(`          {tab === "schedules" && (`);
if (evStart === -1 || evEnd === -1 || evEnd <= evStart) { console.error("events block bounds not found", evStart, evEnd); process.exit(1); }
const evReplacement = `          {tab === "events" && (
            <AdminEventsSection events={overview.events} onRefreshPublicData={onRefreshPublicData} onNotify={onNotify} />
          )}\n`;
t = t.slice(0, evStart) + evReplacement + t.slice(evEnd);
console.log("ok: events section replaced");

// 11. Places tab: add filter chips header before table
rep(
  `          {tab === "places" && (
            <div className="overflow-x-auto rounded-2xl border border-[#172B25]/8 bg-white">`,
  `          {tab === "places" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                  {[
                    { id: "all" as const, label: "Semua" },
                    { id: "destination" as const, label: "Wisata & Hidden Gems" },
                    { id: "culinary" as const, label: "Kuliner" },
                    { id: "umkm" as const, label: "UMKM (Place)" },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPlaceFilter(f.id)}
                      className={\`min-h-[38px] shrink-0 whitespace-nowrap rounded-full border px-3.5 text-xs font-bold \${placeFilter === f.id ? "border-[#075B43] bg-[#075B43] text-white" : "border-[#172B25]/10 bg-white text-[#64748B]"}\`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#075B43] px-4 text-xs font-bold text-white hover:bg-[#054533]"
                >
                  <Plus className="h-4 w-4" /> Tambah Wisata / Tempat
                </button>
              </div>
            <div className="overflow-x-auto rounded-2xl border border-[#172B25]/8 bg-white">`,
  "places header"
);

// Filter places in map: replace overview.places.map with filtered
rep(
  `                  {overview.places.map((p) => (`,
  `                  {overview.places.filter((p) => placeFilter === "all" || p.kind === placeFilter).map((p) => (`,
  "places filter map"
);

// Close the extra div for places tab: the old places block ends with:
//               </table>\n            </div>\n          )}\n          {tab === "events" -> now replaced.
// After events replacement, the places closing is followed by events section.
// Find: "              </table>\n            </div>\n          )}\n          {tab === \"events\""
rep(
  `              </table>
            </div>
          )}
          {tab === "events" && (`,
  `              </table>
            </div>
            </div>
          )}
          {tab === "events" && (`,
  "places close div"
);

// 12. Delete confirmations for places and schedules
rep(
  `                            onClick={async () => {
                              await api.adminDeletePlace(p.id);`,
  `                            onClick={async () => {
                              if (!window.confirm(\`Hapus tempat "\${p.name}"? Tindakan ini tidak bisa dibatalkan.\`)) return;
                              await api.adminDeletePlace(p.id);`,
  "place delete confirm"
);

rep(
  `  const handleDeleteSchedule = async (item: ShipSchedule) => {
    try {`,
  `  const handleDeleteSchedule = async (item: ShipSchedule) => {
    if (!window.confirm(\`Hapus jadwal kapal "\${item.route_name}"? Tindakan ini tidak bisa dibatalkan.\`)) return;
    try {`,
  "schedule delete confirm"
);

// 13. Schedule save refresh public data too
rep(
  `      closeScheduleModal();
      await loadSchedules();`,
  `      closeScheduleModal();
      await loadSchedules();
      await onRefreshPublicData();`,
  "schedule refresh public"
);

rep(
  `      await api.adminDeleteShipSchedule(item.id);
      onNotify("Jadwal kapal dihapus.", "success");
      await loadSchedules();`,
  `      await api.adminDeleteShipSchedule(item.id);
      onNotify("Jadwal kapal dihapus.", "success");
      await loadSchedules();
      await onRefreshPublicData();`,
  "schedule delete refresh public"
);

writeFileSync(path, t.replaceAll("\n", nl));
console.log("patched AdminDashboardView done");
