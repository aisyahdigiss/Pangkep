import { readFileSync, writeFileSync } from "node:fs";

function patch(path, replacements) {
  let s = readFileSync(path, "utf8");
  const nl = s.includes("\r\n") ? "\r\n" : "\n";
  let t = s.replaceAll("\r\n", "\n");
  for (const [oldStr, newStr] of replacements) {
    if (!t.includes(oldStr)) {
      console.error("NOT FOUND in " + path + ":\n" + oldStr.slice(0, 200));
      process.exit(1);
    }
    t = t.replace(oldStr, newStr);
  }
  writeFileSync(path, t.replaceAll("\n", nl));
  console.log("patched " + path);
}

// ---------- server/db.ts: migrations for events + stories ----------
patch("server/db.ts", [
  [
    `  // UMKM village / payment columns (idempotent migrations)`,
    `  // Event date range + time + story region (admin CRUD, idempotent)
  for (const [table, col, def] of [
    ["events", "start_date", "TEXT"],
    ["events", "end_date", "TEXT"],
    ["events", "event_time", "TEXT"],
    ["stories", "region", "TEXT"],
    ["stories", "meaning", "TEXT"],
  ] as const) {
    try {
      await db.execute(\`ALTER TABLE \${table} ADD COLUMN \${col} \${def}\`);
    } catch {
      // Column already exists
    }
  }

  // UMKM village / payment columns (idempotent migrations)`,
  ],
]);

// ---------- server.ts ----------
const bootstrapOld = `      res.json({
        dbMode: isUsingRemoteTurso() ? "turso" : "local",
        categories: categoriesRes.rows,
        places,
        stories: storiesRes.rows,
        events: eventsRes.rows.map((r) => mapEventRow(r as Record<string, unknown>)),
        regions,
        umkmStores,
      });`;
const bootstrapNew = `      const siteSettingsRes = await db.execute(
        "SELECT key, value FROM app_settings WHERE key LIKE 'site_%'"
      );
      const siteSettings: Record<string, string> = {};
      for (const r of siteSettingsRes.rows) {
        siteSettings[String(r.key)] = String(r.value ?? "");
      }
      const districtOverridesRes = await db.execute(
        "SELECT value FROM app_settings WHERE key = 'site_district_overrides'"
      ).catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      res.json({
        dbMode: isUsingRemoteTurso() ? "turso" : "local",
        categories: categoriesRes.rows,
        places,
        stories: storiesRes.rows,
        events: eventsRes.rows.map((r) => mapEventRow(r as Record<string, unknown>)),
        regions,
        umkmStores,
        siteSettings,
        districtOverrides: districtOverridesRes.rows[0]?.value
          ? JSON.parse(String(districtOverridesRes.rows[0].value))
          : {},
      });`;

const mapEventOld = `    event_date: String(row.event_date ?? ""),`;
const mapEventNew = `    event_date: String(row.event_date ?? ""),
    start_date: String(row.start_date ?? ""),
    end_date: String(row.end_date ?? ""),
    event_time: String(row.event_time ?? ""),`;

patch("server.ts", [
  [mapEventOld, mapEventNew],
  [bootstrapOld, bootstrapNew],
]);

console.log("ok");
