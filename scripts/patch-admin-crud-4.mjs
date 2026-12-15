import { readFileSync, writeFileSync } from "node:fs";

const BT = String.fromCharCode(96);

function patch(path, reps) {
  let s = readFileSync(path, "utf8");
  const nl = s.includes("\r\n") ? "\r\n" : "\n";
  let t = s.replaceAll("\r\n", "\n");
  for (const [o, n] of reps) {
    if (!t.includes(o)) { console.error("NOT FOUND " + path + ": " + o.slice(0, 160)); process.exit(1); }
    t = t.replace(o, n);
  }
  writeFileSync(path, t.replaceAll("\n", nl));
  console.log("patched " + path);
}

const oldPartners = [
  "  getAdminUmkmPartners: () =>",
  "    apiFetch<{",
  "      partners: Array<UmkmProfile & { owner_email: string; product_count: number }>;",
  "    }>(\"/api/admin/umkm\"),",
].join("\n");

const newPartners = [
  "  getAdminUmkmPartners: () =>",
  "    apiFetch<{",
  "      partners: Array<UmkmProfile & { owner_email: string; product_count: number }>;",
  "    }>(\"/api/admin/umkm\", { useAdminToken: true }),",
  "",
  "  getUmkmStore: (id: number) =>",
  "    apiFetch<{ store: UmkmStore | null }>(" + BT + "/api/umkm/${id}" + BT + "),",
].join("\n");

patch("src/api.ts", [[oldPartners, newPartners]]);

const mineAnchor = "  app.get(\"/api/umkm/mine\", requireAuth, async (req: AuthedRequest, res) => {";
const detailEndpoint = [
  "  app.get(\"/api/umkm/:id\", async (req, res) => {",
  "    try {",
  "      const id = Number(req.params.id);",
  "      const db = getDb();",
  "      const found = await db.execute({",
  "        sql: \"SELECT * FROM umkm_profiles WHERE id = ?\",",
  "        args: [id],",
  "      });",
  "      const profile = mapUmkmProfile(found.rows[0] as Record<string, unknown> | undefined);",
  "      if (!profile) {",
  "        res.status(404).json({ error: \"Toko UMKM tidak ditemukan.\" });",
  "        return;",
  "      }",
  "      const products = await getProductsForStore(id);",
  "      res.json({ store: { ...profile, products } });",
  "    } catch (err) {",
  "      logServerError(\"UMKM detail error:\", err);",
  "      res.status(500).json({ error: \"Gagal memuat detail toko UMKM.\" });",
  "    }",
  "  });",
  "",
  mineAnchor,
].join("\n");

patch("server.ts", [[mineAnchor, detailEndpoint]]);

console.log("ok");
