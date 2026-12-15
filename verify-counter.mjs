const base = "http://127.0.0.1:3100";
function summarize(places, label) {
  const culinary = places.filter((p) => p.kind === "culinary" || p.kind === "umkm");
  const extra = culinary.filter((p) => p.is_demo !== 1);
  console.log(label, "places", places.length, "culinary/umkm", culinary.length, "extra(real)", extra.length, "=> counter", 135 + extra.length);
  for (const p of extra) console.log("  extra:", p.id, p.name, "|", p.region, "| is_demo", p.is_demo);
  return { places, extra, total: 135 + extra.length };
}
async function getPlaces() {
  const res = await fetch(base + "/api/places");
  const j = await res.json();
  return j.places || j;
}
async function login(email, password) {
  const res = await fetch(base + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  const j = await res.json();
  return j.token || j.accessToken || (j.user && j.sessionToken) || null;
}
let places = await getPlaces();
const before = summarize(places, "SEBELUM");
const token = await login("admin@explorepangkep.id", "admin123");
console.log("admin token?", token ? "ADA" : "TIDAK ADA");
// Cari endpoint admin create place secara defensif dari source server
const src = await Bun.file("server.ts").text();
const hits = [...src.matchAll(/app\.(post|put|delete|patch)\("([^"]*(?:admin|places)[^"]*)"/gi)].map((m) => m[1].toUpperCase() + " " + m[2]);
console.log("admin/place routes:", [...new Set(hits)].slice(0, 30).join(" | "));
if (token) {
  console.log("token_len", token.length);
}
