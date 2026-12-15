import { readFileSync, writeFileSync } from "node:fs";

const path = "server.ts";
let s = readFileSync(path, "utf8");
const nl = s.includes("\r\n") ? "\r\n" : "\n";
let t = s.replaceAll("\r\n", "\n");

const anchor = `  app.delete("/api/admin/events/:id", requireAdmin, async (req, res) => {`;
if (!t.includes(anchor)) { console.error("anchor not found"); process.exit(1); }

const endpoints = `
  // ---------- Admin: Site settings (Hero & Banner) ----------
  const SITE_SETTING_KEYS = new Set([
    "site_home_slides",
    "site_maritime_hero_image",
    "site_about_hero_image",
    "site_home_title",
    "site_home_subtitle",
  ]);

  function cleanSettingValue(key: string, value: unknown): string {
    const raw = String(value ?? "");
    if (key === "site_home_slides") {
      try {
        const arr = JSON.parse(raw);
        if (!Array.isArray(arr)) return "[]";
        const cleaned = arr.slice(0, 8).map((it: Record<string, unknown>) => ({
          id: String(it?.id ?? "").slice(0, 60),
          image: String(it?.image ?? "").slice(0, 2000),
          alt: String(it?.alt ?? "").slice(0, 200),
          eyebrow: String(it?.eyebrow ?? "").slice(0, 120),
          title: String(it?.title ?? "").slice(0, 160),
          description: String(it?.description ?? "").slice(0, 400),
        })).filter((it) => it.image && it.title);
        return JSON.stringify(cleaned);
      } catch {
        return "[]";
      }
    }
    return raw.slice(0, 4000);
  }

  app.get("/api/admin/site-settings", requireAdmin, async (_req, res) => {
    try {
      const db = getDb();
      const rows = await db.execute(
        "SELECT key, value FROM app_settings WHERE key LIKE 'site_%'"
      );
      const settings: Record<string, string> = {};
      for (const r of rows.rows) settings[String(r.key)] = String(r.value ?? "");
      res.json({ settings });
    } catch (err) {
      logServerError("Admin site settings error:", err);
      res.status(500).json({ error: "Gagal memuat pengaturan hero & banner." });
    }
  });

  app.put("/api/admin/site-settings", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const settings = (typeof b.settings === "object" && b.settings) ? b.settings as Record<string, unknown> : {};
      const entries = Object.entries(settings).filter(([k]) => SITE_SETTING_KEYS.has(k));
      if (entries.length === 0) {
        res.status(400).json({ error: "Tidak ada pengaturan yang valid untuk disimpan." });
        return;
      }
      for (const [key, value] of entries) {
        const cleaned = cleanSettingValue(key, value);
        if ((key.endsWith("_image") || key === "site_home_slides") && cleaned && !isSafeImageUrl(cleaned.startsWith("[") ? JSON.parse(cleaned)[0]?.image : cleaned)) {
          res.status(400).json({ error: "URL gambar pada pengaturan tidak valid." });
          return;
        }
        const db = getDb();
        await db.execute({
          sql: "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
          args: [key, cleaned],
        });
      }
      res.json({ message: "Pengaturan hero & banner disimpan." });
    } catch (err) {
      logServerError("Admin save site settings error:", err);
      res.status(500).json({ error: "Gagal menyimpan pengaturan hero & banner." });
    }
  });

  // ---------- Admin: District overrides (hasil bumi & foto kecamatan) ----------
  app.get("/api/admin/district-overrides", requireAdmin, async (_req, res) => {
    try {
      const db = getDb();
      const row = await db.execute(
        "SELECT value FROM app_settings WHERE key = 'site_district_overrides'"
      );
      res.json({ overrides: row.rows[0]?.value ? JSON.parse(String(row.rows[0].value)) : {} });
    } catch (err) {
      logServerError("Admin district overrides error:", err);
      res.status(500).json({ error: "Gagal memuat data kecamatan." });
    }
  });

  app.put("/api/admin/district-overrides", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const overrides = (typeof b.overrides === "object" && b.overrides) ? b.overrides as Record<string, unknown> : {};
      const cleaned: Record<string, unknown> = {};
      for (const [code, val] of Object.entries(overrides)) {
        if (!/^73\\.10\\.\\d{2}$/.test(code)) continue;
        const o = (typeof val === "object" && val) ? val as Record<string, unknown> : {};
        const photo = String(o.photo ?? "").slice(0, 2000);
        if (photo && !isSafeImageUrl(photo)) {
          res.status(400).json({ error: "URL foto kecamatan tidak valid." });
          return;
        }
        cleaned[code] = {
          commodities: Array.isArray(o.commodities) ? (o.commodities as unknown[]).slice(0, 15).map((c) => String(c).slice(0, 120)) : [],
          summary: String(o.summary ?? "").slice(0, 300),
          photo,
          photoAlt: String(o.photoAlt ?? "").slice(0, 200),
        };
      }
      const db = getDb();
      await db.execute({
        sql: "INSERT INTO app_settings (key, value) VALUES ('site_district_overrides', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        args: [JSON.stringify(cleaned)],
      });
      res.json({ message: "Data kecamatan disimpan." });
    } catch (err) {
      logServerError("Admin save district overrides error:", err);
      res.status(500).json({ error: "Gagal menyimpan data kecamatan." });
    }
  });

  // ---------- Admin: Stories / Budaya CRUD ----------
  app.get("/api/admin/stories", requireAdmin, async (_req, res) => {
    try {
      const db = getDb();
      const rows = await db.execute("SELECT * FROM stories ORDER BY id DESC");
      res.json({ stories: rows.rows });
    } catch (err) {
      logServerError("Admin stories error:", err);
      res.status(500).json({ error: "Gagal memuat cerita budaya." });
    }
  });

  app.post("/api/admin/stories", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      if (!b.title || !b.content) {
        res.status(400).json({ error: "Judul dan isi cerita wajib diisi." });
        return;
      }
      if (b.imageUrl && !isSafeImageUrl(String(b.imageUrl))) {
        res.status(400).json({ error: "URL gambar tidak valid." });
        return;
      }
      const db = getDb();
      const slug = sanitizeSlug(String(b.title));
      const img = b.imageUrl ? String(b.imageUrl).trim() : "/src/assets/images/pangkep_geopark_heritage_1797221896664.jpg";
      await db.execute({
        sql: \`INSERT INTO stories (slug, title, category, read_time, image_url, excerpt, content, author, published_at, region, meaning)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)\`,
        args: [
          slug,
          String(b.title).trim().slice(0, 160),
          String(b.category || "Budaya Pangkep").trim().slice(0, 80),
          String(b.readTime || "4 menit baca").trim().slice(0, 40),
          img,
          String(b.excerpt || String(b.content).slice(0, 180)).trim().slice(0, 400),
          String(b.content).trim(),
          String(b.author || "Tim Editorial ExplorePangkep").trim().slice(0, 120),
          String(b.publishedAt || new Date().toISOString().slice(0, 10)).trim().slice(0, 20),
          String(b.region || "").trim().slice(0, 80),
          String(b.meaning || "").trim().slice(0, 2000),
        ],
      });
      res.status(201).json({ message: "Cerita budaya berhasil ditambahkan." });
    } catch (err) {
      logServerError("Admin create story error:", err);
      res.status(500).json({ error: "Gagal menambahkan cerita budaya." });
    }
  });

  app.put("/api/admin/stories/:id", requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const b = req.body ?? {};
      if (b.imageUrl && !isSafeImageUrl(String(b.imageUrl))) {
        res.status(400).json({ error: "URL gambar tidak valid." });
        return;
      }
      const db = getDb();
      await db.execute({
        sql: \`UPDATE stories SET
          title = COALESCE(?, title),
          category = COALESCE(?, category),
          read_time = COALESCE(?, read_time),
          image_url = COALESCE(?, image_url),
          excerpt = COALESCE(?, excerpt),
          content = COALESCE(?, content),
          author = COALESCE(?, author),
          published_at = COALESCE(?, published_at),
          region = ?,
          meaning = ?
        WHERE id = ?\`,
        args: [
          b.title ?? null,
          b.category ?? null,
          b.readTime ?? null,
          b.imageUrl ?? null,
          b.excerpt ?? null,
          b.content ?? null,
          b.author ?? null,
          b.publishedAt ?? null,
          b.region !== undefined ? String(b.region) : null,
          b.meaning !== undefined ? String(b.meaning) : null,
          id,
        ],
      });
      res.json({ message: "Cerita budaya diperbarui." });
    } catch (err) {
      logServerError("Admin update story error:", err);
      res.status(500).json({ error: "Gagal memperbarui cerita budaya." });
    }
  });

  app.delete("/api/admin/stories/:id", requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const db = getDb();
      await db.execute({ sql: "DELETE FROM stories WHERE id = ?", args: [id] });
      res.json({ message: "Cerita budaya dihapus." });
    } catch (err) {
      logServerError("Admin delete story error:", err);
      res.status(500).json({ error: "Gagal menghapus cerita budaya." });
    }
  });

  // ---------- Admin: UMKM partners full CRUD ----------
  app.post("/api/admin/umkm", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      const waRaw = String(b.whatsapp || "").replace(/\\D/g, "");
      if (!b.businessName || !waRaw) {
        res.status(400).json({ error: "Nama usaha dan nomor WhatsApp wajib diisi." });
        return;
      }
      const wa = waRaw.startsWith("0") ? "62" + waRaw.slice(1) : waRaw;
      if (b.qrisImageUrl && !isSafeImageUrl(String(b.qrisImageUrl))) {
        res.status(400).json({ error: "URL gambar QRIS tidak valid." });
        return;
      }
      const db = getDb();
      const email = \`admin-umkm-\${Date.now()}-\${Math.floor(Math.random() * 100000)}@explorepangkep.id\`;
      const ownerName = String(b.ownerName || b.businessName).trim().slice(0, 120);
      const userRes = await db.execute({
        sql: "INSERT INTO users (name, email, password_hash, role, phone) VALUES (?, ?, ?, 'umkm', ?)",
        args: [ownerName, email, hashPassword(\`admin-\${Date.now()}\`), wa],
      });
      const userId = Number(userRes.lastInsertRowid);
      await db.execute({
        sql: \`INSERT INTO umkm_profiles (user_id, owner_name, business_name, category, region, village, whatsapp, payment_method, qris_image_url, place_id, status)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved')\`,
        args: [
          userId,
          ownerName,
          String(b.businessName).trim().slice(0, 160),
          String(b.category || "Produk UMKM").trim().slice(0, 80),
          String(b.region || "Pangkajene").trim().slice(0, 80),
          b.village ? String(b.village).trim().slice(0, 120) : null,
          wa,
          b.paymentMethod === "qris" ? "qris" : "bayar_nanti",
          b.qrisImageUrl ? String(b.qrisImageUrl) : null,
          b.placeId ? Number(b.placeId) : null,
        ],
      });
      res.status(201).json({ message: "UMKM baru berhasil ditambahkan." });
    } catch (err) {
      logServerError("Admin create umkm error:", err);
      res.status(500).json({ error: "Gagal menambahkan UMKM." });
    }
  });

  app.put("/api/admin/umkm/:id", requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const b = req.body ?? {};
      if (b.qrisImageUrl && !isSafeImageUrl(String(b.qrisImageUrl))) {
        res.status(400).json({ error: "URL gambar QRIS tidak valid." });
        return;
      }
      const waRaw = b.whatsapp !== undefined ? String(b.whatsapp).replace(/\\D/g, "") : "";
      const wa = waRaw ? (waRaw.startsWith("0") ? "62" + waRaw.slice(1) : waRaw) : null;
      const db = getDb();
      await db.execute({
        sql: \`UPDATE umkm_profiles SET
          owner_name = COALESCE(?, owner_name),
          business_name = COALESCE(?, business_name),
          category = COALESCE(?, category),
          region = COALESCE(?, region),
          village = ?,
          whatsapp = COALESCE(?, whatsapp),
          payment_method = COALESCE(?, payment_method),
          qris_image_url = ?,
          status = COALESCE(?, status)
        WHERE id = ?\`,
        args: [
          b.ownerName ?? null,
          b.businessName ?? null,
          b.category ?? null,
          b.region ?? null,
          b.village !== undefined ? (b.village ? String(b.village) : null) : null,
          wa,
          b.paymentMethod ?? null,
          b.qrisImageUrl !== undefined ? (b.qrisImageUrl ? String(b.qrisImageUrl) : null) : null,
          b.status ?? null,
          id,
        ],
      });
      // Products replace (optional): array of {name, price, unit, description, imageUrl, isAvailable}
      if (Array.isArray(b.products)) {
        await db.execute({ sql: "DELETE FROM products WHERE umkm_id = ?", args: [id] });
        for (const p of b.products as Array<Record<string, unknown>>) {
          const pname = String(p?.name ?? "").trim();
          if (!pname) continue;
          const pimg = p?.imageUrl ? String(p.imageUrl) : null;
          if (pimg && !isSafeImageUrl(pimg)) continue;
          await db.execute({
            sql: "INSERT INTO products (umkm_id, name, price, unit, description, image_url, is_available) VALUES (?, ?, ?, ?, ?, ?, ?)",
            args: [
              id,
              pname.slice(0, 160),
              Number(p?.price) || 0,
              String(p?.unit || "porsi").slice(0, 40),
              p?.description ? String(p.description).slice(0, 500) : null,
              pimg,
              p?.isAvailable === false ? 0 : 1,
            ],
          });
        }
      }
      res.json({ message: "Data UMKM diperbarui." });
    } catch (err) {
      logServerError("Admin update umkm error:", err);
      res.status(500).json({ error: "Gagal memperbarui UMKM." });
    }
  });

  app.delete("/api/admin/umkm/:id", requireAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const db = getDb();
      await db.execute({ sql: "DELETE FROM umkm_profiles WHERE id = ?", args: [id] });
      res.json({ message: "UMKM dihapus." });
    } catch (err) {
      logServerError("Admin delete umkm error:", err);
      res.status(500).json({ error: "Gagal menghapus UMKM." });
    }
  });

  // ---------- Admin: Backup export & reset ----------
  app.get("/api/admin/backup", requireAdmin, async (_req, res) => {
    try {
      const db = getDb();
      const tables = ["places", "stories", "events", "umkm_profiles", "products", "ship_schedules", "categories", "app_settings"];
      const data: Record<string, unknown> = { exportedAt: new Date().toISOString(), version: 1 };
      for (const tbl of tables) {
        try {
          const rows = await db.execute(\`SELECT * FROM \${tbl}\`);
          data[tbl] = rows.rows;
        } catch {
          data[tbl] = [];
        }
      }
      res.json(data);
    } catch (err) {
      logServerError("Admin backup error:", err);
      res.status(500).json({ error: "Gagal membuat backup data." });
    }
  });

  app.post("/api/admin/reset-data", requireAdmin, async (req, res) => {
    try {
      const b = req.body ?? {};
      if (String(b.confirm ?? "") !== "RESET") {
        res.status(400).json({ error: "Konfirmasi reset tidak valid. Ketik RESET untuk melanjutkan." });
        return;
      }
      const db = getDb();
      await db.execute("DELETE FROM app_settings WHERE key LIKE 'site_%'");
      res.json({ message: "Pengaturan hero & data kecamatan dikembalikan ke bawaan. Data wisata, budaya, event, UMKM, dan jadwal kapal tetap tersimpan." });
    } catch (err) {
      logServerError("Admin reset error:", err);
      res.status(500).json({ error: "Gagal mereset data." });
    }
  });

`;

t = t.replace(anchor, endpoints + anchor);

// Events: support start/end/time fields in POST+PUT
const evPostOld = `      await db.execute({
        sql: \`INSERT INTO events (slug, title, category, event_date, location, region, image_url, description, is_demo)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)\`,
        args: [
          slug,
          String(b.title).trim().slice(0, 140),
          String(b.category || "Festival & Budaya").trim(),
          String(b.eventDate).trim(),
          String(b.location).trim(),
          String(b.region || "Pangkajene").trim(),
          img,
          String(b.description || "").trim(),
          b.isDemo === false ? 0 : 1,
        ],
      });`;
const evPostNew = `      await db.execute({
        sql: \`INSERT INTO events (slug, title, category, event_date, start_date, end_date, event_time, location, region, image_url, description, is_demo)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)\`,
        args: [
          slug,
          String(b.title).trim().slice(0, 140),
          String(b.category || "Festival & Budaya").trim(),
          String(b.eventDate || b.startDate || "").trim(),
          b.startDate ? String(b.startDate).trim().slice(0, 20) : null,
          b.endDate ? String(b.endDate).trim().slice(0, 20) : null,
          b.eventTime ? String(b.eventTime).trim().slice(0, 60) : null,
          String(b.location).trim(),
          String(b.region || "Pangkajene").trim(),
          img,
          String(b.description || "").trim(),
          b.isDemo === false ? 0 : 1,
        ],
      });`;
if (!t.includes(evPostOld)) { console.error("event post not found"); process.exit(1); }
t = t.replace(evPostOld, evPostNew);

const evPutOld = `        args: [
          b.title ?? null,
          b.category ?? null,
          b.eventDate ?? null,
          b.location ?? null,`;
const evPutNew = `        args: [
          b.title ?? null,
          b.category ?? null,
          b.eventDate ?? null,
          b.startDate !== undefined ? (b.startDate ? String(b.startDate) : null) : null,
          b.endDate !== undefined ? (b.endDate ? String(b.endDate) : null) : null,
          b.eventTime !== undefined ? (b.eventTime ? String(b.eventTime) : null) : null,
          b.location ?? null,`;
if (!t.includes(evPutOld)) { console.error("event put args not found"); process.exit(1); }
t = t.replace(evPutOld, evPutNew);

const evPutSqlOld = `        sql: \`UPDATE events SET
          title = COALESCE(?, title),
          category = COALESCE(?, category),
          event_date = COALESCE(?, event_date),
          location = COALESCE(?, location),`;
const evPutSqlNew = `        sql: \`UPDATE events SET
          title = COALESCE(?, title),
          category = COALESCE(?, category),
          event_date = COALESCE(?, event_date),
          start_date = ?,
          end_date = ?,
          event_time = ?,
          location = COALESCE(?, location),`;
if (!t.includes(evPutSqlOld)) { console.error("event put sql not found"); process.exit(1); }
t = t.replace(evPutSqlOld, evPutSqlNew);

// Places PUT: allow tips/accessibility/menu/products extras
const placePutOld = `          price_range = ?,
          estimated_cost_idr = COALESCE(?, estimated_cost_idr),
          image_url = COALESCE(?, image_url),`;
const placePutNew = `          price_range = ?,
          estimated_cost_idr = COALESCE(?, estimated_cost_idr),
          tips = ?,
          accessibility = ?,
          menu_or_products_json = COALESCE(?, menu_or_products_json),
          contact_info = ?,
          image_url = COALESCE(?, image_url),`;
if (!t.includes(placePutOld)) { console.error("place put not found"); process.exit(1); }
t = t.replace(placePutOld, placePutNew);

const placePutArgsOld = `          b.estimatedCostIdr !== undefined ? Number(b.estimatedCostIdr) : null,
          b.imageUrl ?? null,`;
const placePutArgsNew = `          b.estimatedCostIdr !== undefined ? Number(b.estimatedCostIdr) : null,
          b.tips !== undefined ? (b.tips ? String(b.tips) : null) : null,
          b.accessibility !== undefined ? (b.accessibility ? String(b.accessibility) : null) : null,
          b.menuOrProducts !== undefined ? JSON.stringify(Array.isArray(b.menuOrProducts) ? b.menuOrProducts : []) : null,
          b.contactInfo !== undefined ? (b.contactInfo ? String(b.contactInfo) : null) : null,
          b.imageUrl ?? null,`;
if (!t.includes(placePutArgsOld)) { console.error("place put args not found"); process.exit(1); }
t = t.replace(placePutArgsOld, placePutArgsNew);

writeFileSync(path, t.replaceAll("\n", nl));
console.log("patched server.ts endpoints");
