const BASE = "http://127.0.0.1:3100";
function fail(msg) { console.error("FAIL:", msg); process.exit(1); }
async function j(path, opts = {}) {
  const r = await fetch(BASE + path, opts);
  const txt = await r.text();
  let data = null;
  try { data = JSON.parse(txt); } catch { data = txt.slice(0, 200); }
  return { status: r.status, data };
}
const hdr = (t) => ({ "Content-Type": "application/json", Authorization: "Bearer " + t });

const login = await j("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ passcode: "verify-admin-3100" }) });
const token = login.data?.token;
if (!token) fail("login gagal status " + login.status);
console.log("login ok");

// 1) save with messy input 0819-8765-4321 -> stored 6281987654321
const save = await j("/api/admin/site-settings", { method: "PUT", headers: hdr(token), body: JSON.stringify({ settings: { site_default_whatsapp: "0819-8765 4321" } }) });
console.log("PUT site-settings", save.status, JSON.stringify(save.data));
if (save.status !== 200) fail("PUT gagal");

const boot = await j("/api/bootstrap");
const stored = boot.data?.siteSettings?.site_default_whatsapp;
console.log("bootstrap site_default_whatsapp:", stored);
if (stored !== "6281987654321") fail("normalisasi server salah: " + stored);

// 2) admin read-back
const adm = await j("/api/admin/site-settings", { headers: hdr(token) });
console.log("admin site-settings:", adm.data?.settings?.site_default_whatsapp);
if (adm.data?.settings?.site_default_whatsapp !== "6281987654321") fail("admin read-back salah");

// 3) invalid number rejected by API path (too short after normalize stays short; UI also guards)
const bad = await j("/api/admin/site-settings", { method: "PUT", headers: hdr(token), body: JSON.stringify({ settings: { site_default_whatsapp: "0812" } }) });
console.log("PUT short number (stored raw-normalized):", bad.status, JSON.stringify(bad.data).slice(0, 120));

// 4) restore valid demo target for browser test
await j("/api/admin/site-settings", { method: "PUT", headers: hdr(token), body: JSON.stringify({ settings: { site_default_whatsapp: "6281987654321" } }) });
const boot2 = await j("/api/bootstrap");
console.log("restored:", boot2.data?.siteSettings?.site_default_whatsapp);
console.log("VERIFY WA DONE");
