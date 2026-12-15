import { readFileSync, writeFileSync } from "node:fs";

const BT = String.fromCharCode(96);

// ---------- server.ts ----------
{
  const path = "server.ts";
  let s = readFileSync(path, "utf8");
  const crlf = s.includes("\r\n");
  if (crlf) s = s.replace(/\r\n/g, "\n");
  const rep = (old, next, tag) => {
    if (!s.includes(old)) throw new Error("NOT FOUND [" + tag + "] in server.ts");
    s = s.split(old).join(next);
    console.log("ok", tag);
  };

  if (s.includes('"site_default_whatsapp"')) {
    console.log("server.ts: already patched, skip");
  } else {
  // 1) Add key to allow-list
  rep(
    '"site_home_subtitle",\n  ]);',
    '"site_home_subtitle",\n    "site_default_whatsapp",\n  ]);',
    "allowlist"
  );

  // 2) Clean/normalize the value server-side (strip spaces/dashes, 08 -> 628)
  rep(
    "    return raw.slice(0, 4000);\n  }",
    [
      '    if (key === "site_default_whatsapp") {',
      '      const digits = raw.replace(/[^\\d]/g, "");',
      '      if (!digits) return "";',
      '      if (digits.startsWith("62")) return digits.slice(0, 20);',
      '      if (digits.startsWith("0")) return ("62" + digits.slice(1)).slice(0, 20);',
      '      if (digits.startsWith("8")) return ("62" + digits).slice(0, 20);',
      "      return digits.slice(0, 20);",
      "    }",
      "    return raw.slice(0, 4000);",
      "  }",
    ].join("\n"),
    "cleaner"
  );

  // 3) Exclude the default WA number from the admin "Reset Data Awal" flow
  rep(
    'await db.execute("DELETE FROM app_settings WHERE key LIKE \'site_%\'");',
    'await db.execute("DELETE FROM app_settings WHERE key LIKE \'site_%\' AND key <> \'site_default_whatsapp\'");',
    "reset-exclude"
  );

  writeFileSync(path, crlf ? s.replace(/\n/g, "\r\n") : s);
  console.log("patched server.ts");
  }
}

// ---------- src/types.ts ----------
{
  const path = "src/types.ts";
  let s = readFileSync(path, "utf8");
  if (!s.includes("defaultWhatsapp")) {
    const crlf = s.includes("\r\n");
    if (crlf) s = s.replace(/\r\n/g, "\n");
    const old = "  homeSubtitle?: string;\n}";
    if (!s.includes(old)) throw new Error("NOT FOUND types SiteSettings");
    s = s.replace(old, "  homeSubtitle?: string;\n  defaultWhatsapp?: string;\n}");
    writeFileSync(path, crlf ? s.replace(/\n/g, "\r\n") : s);
  }
  console.log("patched src/types.ts (done)");
}

// ---------- src/lib/siteSettings.ts ----------
{
  const path = "src/lib/siteSettings.ts";
  let s = readFileSync(path, "utf8");
  if (!s.includes("site_default_whatsapp")) {
    const old = '  if (raw["site_home_subtitle"]) out.homeSubtitle = raw["site_home_subtitle"];';
    if (!s.includes(old)) throw new Error("NOT FOUND siteSettings parse");
    s = s.replace(old, old + '\n  if (raw["site_default_whatsapp"]) out.defaultWhatsapp = raw["site_default_whatsapp"];');
    writeFileSync(path, s);
  }
  console.log("patched src/lib/siteSettings.ts (done)");
}

// ---------- src/App.tsx ----------
{
  const path = "src/App.tsx";
  let s = readFileSync(path, "utf8");
  if (!s.includes("defaultWhatsapp={siteSettings.defaultWhatsapp}")) {
    const crlf = s.includes("\r\n");
    if (crlf) s = s.replace(/\r\n/g, "\n");
    const old = 'onRequireAuth={() => navigate("auth")}\n                onNotify={notify}\n              />\n            )}\n\n            {page === "assistant"';
    if (!s.includes(old)) throw new Error("NOT FOUND App PlaceDetailView render");
    s = s.replace(old, 'onRequireAuth={() => navigate("auth")}\n                onNotify={notify}\n                defaultWhatsapp={siteSettings.defaultWhatsapp}\n              />\n            )}\n\n            {page === "assistant"');
    writeFileSync(path, crlf ? s.replace(/\n/g, "\r\n") : s);
  }
  console.log("patched src/App.tsx (done)");
}

// ---------- src/components/PlaceDetailView.tsx ----------
{
  const path = "src/components/PlaceDetailView.tsx";
  let s = readFileSync(path, "utf8");
  const crlf = s.includes("\r\n");
  if (crlf) s = s.replace(/\r\n/g, "\n");
  const rep = (oldStr, next, tag) => {
    if (!s.includes(oldStr)) throw new Error("NOT FOUND [" + tag + "] in " + path);
    s = s.split(oldStr).join(next);
    console.log("ok", tag);
  };

  // import shared helper
  rep(
    'import { compressImageFile, imageFallbackHandler } from "../lib/imageCompress";',
    'import { compressImageFile, imageFallbackHandler } from "../lib/imageCompress";\nimport { isValidWaNumber, normalizeWaNumber, resolveOrderWaTarget } from "../lib/waNumber";',
    "import"
  );

  // remove local normalizeWaNumber (now shared)
  rep(
    [
      "function normalizeWaNumber(value: string): string {",
      '  const digits = value.replace(/[^\\d]/g, "");',
      '  if (!digits) return "";',
      '  if (digits.startsWith("62")) return digits;',
      '  if (digits.startsWith("0")) return ' + BT + "62" + "$" + "{digits.slice(1)}" + BT + ";",
      '  if (digits.startsWith("8")) return ' + BT + "62" + "$" + "{digits}" + BT + ";",
      "  return digits;",
      "}",
      "",
    ].join("\n"),
    "",
    "remove-local-normalize"
  );

  // prop type + destructure
  rep(
    "  onNotify: (msg: string, type?: \"success\" | \"error\") => void;\n}",
    "  onNotify: (msg: string, type?: \"success\" | \"error\") => void;\n  defaultWhatsapp?: string;\n}",
    "prop-type"
  );
  rep(
    "  onNotify,\n}: PlaceDetailViewProps) {",
    "  onNotify,\n  defaultWhatsapp,\n}: PlaceDetailViewProps) {",
    "prop-destructure"
  );

  // checkout target: store WA first, admin default/demo fallback
  rep(
    [
      "  const openWaTarget = () => {",
      "    if (!store) return;",
      "    const target = normalizeWaNumber(store.whatsapp);",
      "    if (!/^\\d{10,}$/.test(target)) {",
      '      onNotify("Nomor WhatsApp toko tidak valid. Hubungi penjual langsung.", "error");',
      "      return;",
      "    }",
    ].join("\n"),
    [
      "  const openWaTarget = () => {",
      "    if (!store) return;",
      "    const target = resolveOrderWaTarget(store.whatsapp, defaultWhatsapp);",
      "    if (!/^62\\d{8,}$/.test(target)) {",
      '      onNotify(',
      '        "Nomor WhatsApp penjual belum terdaftar dan nomor demo admin belum diatur. Hubungi penjual langsung.",',
      '        "error"',
      "      );",
      "      return;",
      "    }",
    ].join("\n"),
    "openWaTarget"
  );

  // buyer WA validation uses shared helper (same rule)
  rep(
    "    if (!/^62\\d{8,}$/.test(waPembeli)) {",
    "    if (!isValidWaNumber(waPembeli)) {",
    "buyer-validation"
  );

  writeFileSync(path, crlf ? s.replace(/\n/g, "\r\n") : s);
  console.log("patched src/components/PlaceDetailView.tsx");
}

// ---------- src/components/AdminCrudSections.tsx ----------
{
  const path = "src/components/AdminCrudSections.tsx";
  let s = readFileSync(path, "utf8");
  const rep = (oldStr, next, tag) => {
    if (!s.includes(oldStr)) throw new Error("NOT FOUND [" + tag + "] in " + path);
    s = s.split(oldStr).join(next);
    console.log("ok", tag);
  };

  rep(
    'import { compressImageFile, imageFallbackHandler } from "../lib/imageCompress";',
    'import { compressImageFile, imageFallbackHandler } from "../lib/imageCompress";\nimport { isValidWaNumber, normalizeWaNumber } from "../lib/waNumber";',
    "admin-import"
  );
  rep(
    "  Calendar,\n  Download,",
    "  Calendar,\n  Download,\n  MessageCircle,",
    "admin-icon"
  );

  const field = [
    "",
    "function AdminDefaultWhatsappField({",
    "  onRefreshPublicData,",
    "  onNotify,",
    "}: {",
    "  onRefreshPublicData: () => Promise<void>;",
    "  onNotify: (msg: string, type?: \"success\" | \"error\") => void;",
    "}) {",
    '  const [value, setValue] = useState("");',
    '  const [busy, setBusy] = useState(false);',
    "",
    "  useEffect(() => {",
    "    let active = true;",
    "    api",
    "      .getAdminSiteSettings()",
    "      .then((res) => {",
    "        if (active) setValue(res.settings[\"site_default_whatsapp\"] || \"\");",
    "      })",
    "      .catch(() => {",
    "        // Nilai tetap bisa diisi manual; bootstrap publik tetap jadi sumber awal.",
    "      });",
    "    return () => {",
    "      active = false;",
    "    };",
    "  }, []);",
    "",
    "  const handleSave = async () => {",
    "    const normalized = normalizeWaNumber(value);",
    "    if (normalized && !isValidWaNumber(normalized)) {",
    '      onNotify("Nomor WhatsApp Default / Demo tidak valid. Gunakan format 08xxx atau 628xxx.", "error");',
    "      return;",
    "    }",
    "    setBusy(true);",
    "    try {",
    "      await api.adminSaveSiteSettings({ site_default_whatsapp: normalized });",
    '      onNotify(',
    '        normalized',
    '          ? "Nomor WhatsApp Default / Demo tersimpan. Produk tanpa nomor penjual kini diarahkan ke nomor ini.",',
    '          : "Nomor WhatsApp Default / Demo dikosongkan.",',
    '        "success"',
    "      );",
    "      await onRefreshPublicData();",
    "    } catch (err) {",
    '      onNotify(err instanceof Error ? err.message : "Gagal menyimpan nomor WhatsApp default.", "error");',
    "    } finally {",
    "      setBusy(false);",
    "    }",
    "  };",
    "",
    "  return (",
    '    <label className="block rounded-2xl border border-[#172B25]/8 bg-white p-5">',
    '      <span className="flex items-center gap-2 text-sm font-bold text-[#172B25]">',
    '        <MessageCircle className="h-4 w-4 text-[#075B43]" /> Nomor WhatsApp Default / Demo',
    "      </span>",
    '      <span className="mt-1 block text-xs leading-relaxed text-[#64748B]">',
    "        Nomor ini dipakai otomatis saat pembeli menekan Kirim Pesanan ke WhatsApp Penjual",
    "        tetapi produk tersebut belum memiliki nomor WhatsApp asli (data bawaan/seed).",
    "        Isi dengan nomor WhatsApp pribadi Admin, format 628xxxxxxxxxx (08 juga diterima,",
    "        spasi dan strip dihapus otomatis). Hapus isinya lalu Simpan untuk menonaktifkan.",
    "      </span>",
    '      <input',
    '        type="tel"',
    "        value={value}",
    "        onChange={(e) => setValue(e.target.value)}",
    "        onBlur={() => setValue(normalizeWaNumber(value))}",
    '        placeholder="628xxxxxxxxxx"',
    "        className={inputCls}",
    "      />",
    '      {value.trim() && (',
    '        <span className="mt-1 block text-[11px] text-[#64748B]">',
    "          Tersimpan sebagai {normalizeWaNumber(value) || \"-\"} · tujuan wa.me/{normalizeWaNumber(value) || \"...\"}",
        "      </span>",
    "      )}",
    '      <button',
    '        type="button"',
    "        disabled={busy}",
    "        onClick={() => void handleSave()}",
    '        className="mt-3 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#064E3B] px-4 text-xs font-bold text-white hover:bg-[#047857] disabled:opacity-60"',
    "      >",
    '        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />}',
    "        Simpan Nomor Default",
    "      </button>",
    "    </label>",
    "  );",
    "}",
    "",
  ].join("\n");

  rep(
    "export function AdminDataTools({",
    field + "\nexport function AdminDataTools({",
    "admin-field-component"
  );

  // busy union + save handler inside AdminDataTools
  rep(
    'const [busy, setBusy] = useState<"export" | "reset" | null>(null);',
    'const [busy, setBusy] = useState<"export" | "reset" | "wa" | null>(null);',
    "admin-busy-type"
  );

  // render field above the two tool cards (grid has 2 cols; span full width)
  rep(
    '    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">',
    '    <div className="space-y-4">\n      <AdminDefaultWhatsappField onRefreshPublicData={onRefreshPublicData} onNotify={onNotify} />\n      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">',
    "admin-field-render-open"
  );
  // close the extra wrapper: the tools grid ends right before the component's closing tags
  rep(
    "      </div>\n    </div>\n  );\n}\n\nexport { Modal as AdminModal",
    "      </div>\n      </div>\n    </div>\n  );\n}\n\nexport { Modal as AdminModal",
    "admin-field-render-close"
  );

  writeFileSync(path, s);
  console.log("patched src/components/AdminCrudSections.tsx");
}

console.log("ALL OK");
