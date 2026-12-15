const BASE = "http://127.0.0.1:3100";
function fail(msg) { console.error("FAIL:", msg); process.exit(1); }

// 1) Admin token via passcode claim on this fresh server copy
let adminToken = null;
async function adminAuth() {
  const login = await fetch(BASE + "/api/admin/login", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ passcode: "verify-admin-3100" }),
  });
  const lj = await login.json().catch(() => ({}));
  if (lj.token) return lj.token;
  const claim = await fetch(BASE + "/api/admin/claim", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ passcode: "verify-admin-3100" }),
  });
  const cj = await claim.json().catch(() => ({}));
  if (cj.token) return cj.token;
  fail("admin auth failed: " + JSON.stringify({ lj, cj }));
}
adminToken = await adminAuth();
const AH = { "Content-Type": "application/json", Authorization: "Bearer " + adminToken };
console.log("admin token ok");

// 2) Server rejects too-short default number
let r = await fetch(BASE + "/api/admin/site-settings", {
  method: "PUT", headers: AH,
  body: JSON.stringify({ settings: { site_default_whatsapp: "0812" } }),
});
let j = await r.json().catch(() => ({}));
console.log("short default ->", r.status, j.error || j.message);
if (r.status !== 400) fail("short default must be 400");

// 3) Server rejects too-long default number (16 digits after normalize)
r = await fetch(BASE + "/api/admin/site-settings", {
  method: "PUT", headers: AH,
  body: JSON.stringify({ settings: { site_default_whatsapp: "62812345678901234" } }),
});
j = await r.json().catch(() => ({}));
console.log("long default ->", r.status, j.error || j.message);
if (r.status !== 400) fail("long default must be 400");

// 4) Server rejects bad admin-umkm create WA
r = await fetch(BASE + "/api/admin/umkm", {
  method: "POST", headers: AH,
  body: JSON.stringify({ businessName: "Toko Uji WA", ownerName: "Uji", whatsapp: "0813", region: "Pangkajene" }),
});
j = await r.json().catch(() => ({}));
console.log("short admin umkm ->", r.status, j.error || j.message);
if (r.status !== 400) fail("short admin umkm must be 400");

// 5) Valid default saves + appears in public bootstrap
r = await fetch(BASE + "/api/admin/site-settings", {
  method: "PUT", headers: AH,
  body: JSON.stringify({ settings: { site_default_whatsapp: "0819-8765 4321" } }),
});
j = await r.json().catch(() => ({}));
console.log("valid default ->", r.status, j.message);
if (r.status !== 200) fail("valid default must be 200");
let boot = await (await fetch(BASE + "/api/bootstrap")).json();
console.log("bootstrap default =", boot.siteSettings?.site_default_whatsapp);
if (boot.siteSettings?.site_default_whatsapp !== "6281987654321") fail("bootstrap default mismatch");

// 6) Valid admin-umkm create works, then update with bad WA rejected, cleanup
r = await fetch(BASE + "/api/admin/umkm", {
  method: "POST", headers: AH,
  body: JSON.stringify({ businessName: "Toko Uji WA Valid", ownerName: "Uji", whatsapp: "0812-3456-7890", region: "Pangkajene" }),
});
j = await r.json().catch(() => ({}));
console.log("valid admin umkm ->", r.status, JSON.stringify(j).slice(0, 200));
if (r.status !== 200 && r.status !== 201) fail("valid admin umkm must succeed");
const profileId = j.profile?.id ?? j.store?.id ?? j.id;
if (profileId) {
  const ru = await fetch(BASE + "/api/admin/umkm/" + profileId, {
    method: "PUT", headers: AH,
    body: JSON.stringify({ whatsapp: "085" }),
  });
  const ju = await ru.json().catch(() => ({}));
  console.log("bad update ->", ru.status, ju.error || ju.message);
  if (ru.status !== 400) fail("bad update must be 400");
  const rd = await fetch(BASE + "/api/admin/umkm/" + profileId, { method: "DELETE", headers: AH });
  console.log("cleanup delete ->", rd.status);
}

// 7) Clear default back to empty (leave DB clean)
r = await fetch(BASE + "/api/admin/site-settings", {
  method: "PUT", headers: AH,
  body: JSON.stringify({ settings: { site_default_whatsapp: "" } }),
});
console.log("clear default ->", r.status);
console.log("ALL WA SERVER CHECKS PASSED");
