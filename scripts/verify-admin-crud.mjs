const BASE = "http://127.0.0.1:3100";
function fail(msg) { console.error("FAIL:", msg); process.exit(1); }
async function j(path, opts = {}) {
  const r = await fetch(BASE + path, opts);
  const txt = await r.text();
  let data = null;
  try { data = JSON.parse(txt); } catch { data = txt.slice(0, 200); }
  return { status: r.status, data, headers: r.headers };
}
function hdr(token, extra = {}) { return { "Content-Type": "application/json", Authorization: "Bearer " + token, ...extra }; }

const health = await j("/api/health");
console.log("health", health.status, JSON.stringify(health.data));
if (health.data?.ok !== true) fail("health not ok");

const bs = await j("/api/admin/bootstrap-status");
console.log("bootstrap-status", bs.status, JSON.stringify(bs.data).slice(0, 300));

let token = null;
for (const pw of ["admin123", "explorepangkep-admin", "admin-pangkep"]) {
  const tryLogin = await j("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode: pw }) });
  if (tryLogin.status === 200 && tryLogin.data?.token) { token = tryLogin.data.token; console.log("login ok with passcode (length", pw.length + ")"); break; }
}
if (!token) {
  // try claim-style login field names
  const alt = await j("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: "admin123" }) });
  console.log("alt login", alt.status, JSON.stringify(alt.data).slice(0, 200));
  if (alt.data?.token) token = alt.data.token;
}
if (!token) {
  const claim = await j("/api/admin/claim", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode: "verify-admin-3100" }) });
  console.log("claim", claim.status, JSON.stringify(claim.data).slice(0, 150));
  if (claim.data?.token) token = claim.data.token;
}
if (!token) fail("tidak bisa login admin - cek passcode env/claim");
console.log("token obtained");

// bootstrap before
const before = await j("/api/bootstrap");
const cntBefore = before.data?.umkmStores?.length ?? -1;
console.log("bootstrap umkmStores before:", cntBefore, "siteSettings keys:", Object.keys(before.data?.siteSettings || {}));

// 1. site settings roundtrip
const setRes = await j("/api/admin/site-settings", { method: "PUT", headers: hdr(token), body: JSON.stringify({ settings: { site_home_title: "VERIFY-TEST-TITLE", site_about_hero_image: "/src/assets/images/about_hero_pangkep.jpg" } }) });
console.log("PUT site-settings", setRes.status, JSON.stringify(setRes.data).slice(0, 200));
const afterSet = await j("/api/bootstrap");
console.log("bootstrap site_home_title:", afterSet.data?.siteSettings?.site_home_title);

// 2. district overrides roundtrip
const ovRes = await j("/api/admin/district-overrides", { method: "PUT", headers: hdr(token), body: JSON.stringify({ overrides: { "73.10.05": { commodities: ["VERIFY-KOMODITAS Balocci"], summary: "VERIFY summary Balocci", photo: "/src/assets/images/danau_hijau_1.jpg", photoAlt: "VERIFY alt" } } }) });
console.log("PUT district-overrides", ovRes.status, JSON.stringify(ovRes.data).slice(0, 200));
const afterOv = await j("/api/bootstrap");
console.log("bootstrap override 73.10.05:", JSON.stringify(afterOv.data?.districtOverrides?.["73.10.05"]));

// 3. story create -> visible in bootstrap -> delete
const story = await j("/api/admin/stories", { method: "POST", headers: hdr(token), body: JSON.stringify({ title: "VERIFY Ritual Test", category: "Budaya", region: "Balocci", content: "Konten verifikasi CRUD admin untuk cerita budaya Pangkep.", meaning: "Makna verifikasi.", excerpt: "Ringkasan verifikasi.", imageUrl: "/src/assets/images/danau_hijau_1.jpg", author: "Verifier", publishedAt: "2026-12-15" }) });
console.log("POST story", story.status, JSON.stringify(story.data).slice(0, 250));
const storyId = story.data?.story?.id || story.data?.id;
const bootStory = await j("/api/bootstrap");
const foundStory = (bootStory.data?.stories || []).find((s) => s.title === "VERIFY Ritual Test");
console.log("story in bootstrap:", foundStory ? "YES id=" + foundStory.id : "NO");
if (storyId) {
  const del = await j("/api/admin/stories/" + storyId, { method: "DELETE", headers: hdr(token) });
  console.log("DELETE story", del.status);
}

// 4. event create future -> badge logic data present -> delete
const ev = await j("/api/admin/events", { method: "POST", headers: hdr(token), body: JSON.stringify({ title: "VERIFY Festival Test", category: "Festival Bahari", startDate: "2027-01-10", endDate: "2027-01-12", eventTime: "08.00 WITA", eventDate: "2027-01-10", location: "Alun-Alun Pangkajene", region: "Pangkajene", description: "Event verifikasi.", imageUrl: "/src/assets/images/danau_hijau_1.jpg", isDemo: false }) });
console.log("POST event", ev.status, JSON.stringify(ev.data).slice(0, 250));
const evId = ev.data?.event?.id || ev.data?.id;
const bootEv = await j("/api/bootstrap");
const foundEv = (bootEv.data?.events || []).find((e) => e.title === "VERIFY Festival Test");
console.log("event in bootstrap:", foundEv ? JSON.stringify({ start_date: foundEv.start_date, end_date: foundEv.end_date, event_time: foundEv.event_time }) : "NO");
if (evId) {
  const del = await j("/api/admin/events/" + evId, { method: "DELETE", headers: hdr(token) });
  console.log("DELETE event", del.status);
}

// 5. UMKM create with product -> bootstrap count +1 -> store detail has product -> delete -> count back
const um = await j("/api/admin/umkm", { method: "POST", headers: hdr(token), body: JSON.stringify({ businessName: "VERIFY UMKM Test Balocci", ownerName: "Verifier", whatsapp: "081234567890", category: "Kuliner", region: "Balocci", village: "Balocci", paymentMethod: "bayar_nanti", products: [{ name: "VERIFY Produk Satu", price: 15000, unit: "porsi", description: "Produk verifikasi", isAvailable: true }] }) });
console.log("POST umkm", um.status, JSON.stringify(um.data).slice(0, 250));
const umId = um.data?.id || um.data?.store?.id || um.data?.umkm?.id;
const bootUm = await j("/api/bootstrap");
const cntAfter = bootUm.data?.umkmStores?.length ?? -1;
console.log("umkmStores after create:", cntAfter, "(before:", cntBefore + ")");
// find by name if id unknown
const foundUm = (bootUm.data?.umkmStores || []).find((s) => s.business_name === "VERIFY UMKM Test Balocci");
const realId = umId || foundUm?.id;
console.log("umkm found:", foundUm ? "YES id=" + foundUm.id : "NO", "realId:", realId);
if (realId) {
  const detail = await j("/api/umkm/" + realId);
  console.log("GET /api/umkm/:id", detail.status, "products:", JSON.stringify(detail.data?.store?.products || []).slice(0, 300));
  const del = await j("/api/admin/umkm/" + realId, { method: "DELETE", headers: hdr(token) });
  console.log("DELETE umkm", del.status, JSON.stringify(del.data).slice(0, 150));
  const bootDel = await j("/api/bootstrap");
  console.log("umkmStores after delete:", bootDel.data?.umkmStores?.length);
}

// 6. backup export (headers + parseable)
const bk = await fetch(BASE + "/api/admin/backup", { headers: hdr(token) });
const bkTxt = await bk.text();
let bkJson = null; try { bkJson = JSON.parse(bkTxt); } catch {}
console.log("GET backup", bk.status, "content-type:", bk.headers.get("content-type"), "keys:", bkJson ? Object.keys(bkJson).join(",") : bkTxt.slice(0, 120));

// 7. reset site_% only (confirm RESET)
const rst = await j("/api/admin/reset-data", { method: "POST", headers: hdr(token), body: JSON.stringify({ confirm: "RESET" }) });
console.log("POST reset", rst.status, JSON.stringify(rst.data).slice(0, 250));
const bootReset = await j("/api/bootstrap");
console.log("after reset site_home_title:", bootReset.data?.siteSettings?.site_home_title, "| overrides:", JSON.stringify(bootReset.data?.districtOverrides));
console.log("after reset places:", bootReset.data?.places?.length, "events:", bootReset.data?.events?.length, "stories:", bootReset.data?.stories?.length);

console.log("VERIFY DONE");
