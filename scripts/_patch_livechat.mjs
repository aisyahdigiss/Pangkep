import { readFileSync, writeFileSync } from "node:fs";

function patch(path, pairs) {
  const raw = readFileSync(path, "utf8");
  const hadCRLF = raw.includes("\r\n");
  let s = raw.replace(/\r\n/g, "\n");
  for (const [oldStr, newStr, count = 1] of pairs) {
    const occurrences = s.split(oldStr).length - 1;
    if (occurrences !== count) {
      throw new Error(`${path}: expected ${count}, got ${occurrences} for anchor: ${oldStr.slice(0, 100)}`);
    }
    s = s.split(oldStr).join(newStr);
  }
  if (hadCRLF) s = s.replace(/\n/g, "\r\n");
  writeFileSync(path, s);
  console.log("patched", path);
}

// ---------- DaengUdaMascot: badge + drawer, tanpa tombol melayang baru ----------
patch("src/components/DaengUdaMascot.tsx", [
  [
    'import { Mountain, Store, X } from "lucide-react";',
    'import { Mountain, Store, X } from "lucide-react";\nimport { LiveChatDrawer } from "./LiveChatDrawer";\nimport {\n  countUnreadAdmin,\n  getMySessionId,\n  readSessions,\n  subscribeSessions,\n} from "../lib/liveChat";',
  ],
  [
    "export function DaengUdaMascot({ onNavigate }: DaengUdaMascotProps) {\n  const [bubbleOpen, setBubbleOpen] = useState(true);\n  const [message, setMessage] = useState(GREETING);",
    "export function DaengUdaMascot({ onNavigate }: DaengUdaMascotProps) {\n  const [bubbleOpen, setBubbleOpen] = useState(true);\n  const [message, setMessage] = useState(GREETING);\n  const [chatOpen, setChatOpen] = useState(false);\n  const [unreadAdmin, setUnreadAdmin] = useState(0);",
  ],
  [
    "  const handleToggle = () => {\n    setMessage(GREETING);\n    setBubbleOpen((prev) => !prev);\n  };",
    [
      "  // Badge balasan admin yang belum dibaca pada sesi saya, sinkron real-time.",
      "  useEffect(() => {",
      "    const sync = () => {",
      "      const mineId = getMySessionId();",
      "      const mine = mineId ? readSessions().find((s) => s.id === mineId) : undefined;",
      "      setUnreadAdmin(chatOpen ? 0 : countUnreadAdmin(mine));",
      "    };",
      "    sync();",
      "    const stop = subscribeSessions(sync);",
      "    return stop;",
      "  }, [chatOpen]);",
      "",
      "  const handleToggle = () => {",
      "    setChatOpen(true);",
      "    setUnreadAdmin(0);",
      "    setMessage(GREETING);",
      "  };",
    ].join("\n"),
  ],
  [
    'onClick={() => setBubbleOpen(false)}\n              aria-label="Tutup pesan Daeng Uda"',
    'onClick={() => setBubbleOpen(false)}\n              aria-label="Tutup pesan Daeng Uda"',
  ],
  [
    'aria-label={\n          bubbleOpen ? "Tutup panduan Daeng Uda" : "Buka panduan Daeng Uda"\n        }\n        aria-expanded={bubbleOpen}',
    'aria-label={\n          unreadAdmin > 0\n            ? `Buka live chat Daeng Uda, ${unreadAdmin} balasan admin baru`\n            : "Buka live chat Daeng Uda"\n        }\n        aria-expanded={chatOpen}',
  ],
  [
    'title="Daeng Uda — Pemandu Pangkep"',
    'title="Daeng Uda — Live Chat Pusat Bantuan"',
  ],
]);

// Sisipkan badge merah + drawer tepat sebelum penutup tombol maskot.
// Anchor: penutup </button> terakhir sebelum </div> terluar — pakai pola unik ikon bawah.
patch("src/components/DaengUdaMascot.tsx", [
  [
    '  return (\n    <div className="pointer-events-none fixed right-4 bottom-[88px] z-40 flex flex-col items-end gap-3 sm:right-6 lg:bottom-6">',
    '  return (\n    <>\n    <div className="pointer-events-none fixed right-4 bottom-[88px] z-40 flex flex-col items-end gap-3 sm:right-6 lg:bottom-6">',
  ],
]);

// ---------- AdminDashboardView: tab Live Chat & Rekap + badge counter ----------
patch("src/components/AdminDashboardView.tsx", [
  [
    'import {\n  AdminBudayaSection,',
    'import { AdminLiveChatSection } from "./AdminLiveChatSection";\nimport { readSessions, subscribeSessions } from "../lib/liveChat";\nimport {\n  AdminBudayaSection,',
  ],
  [
    '    | "users"\n  >("overview");',
    '    | "users"\n    | "livechat"\n  >("overview");\n  const [liveChatPending, setLiveChatPending] = useState(0);',
  ],
  [
    "  // ----------",
  ].slice(0, 0).concat([
    [
      "  useEffect(() => {",
      "    const syncChatBadge = () => {",
      "      setLiveChatPending(readSessions().filter((s) => s.status === \"pending\").length);",
      "    };",
      "    syncChatBadge();",
      "    const stopChat = subscribeSessions(syncChatBadge);",
      "    return stopChat;",
      "  }, []);",
      "",
    ].join("\n"),
  ])[0] === undefined
    ? ["__never__", "__never__"]
    : [
        "export function AdminDashboardView({",
        [
          "  useEffect(() => {",
          "    const syncChatBadge = () => {",
          "      setLiveChatPending(readSessions().filter((s) => s.status === \"pending\").length);",
          "    };",
          "    syncChatBadge();",
          "    const stopChat = subscribeSessions(syncChatBadge);",
          "    return stopChat;",
          "  }, []);",
          "",
          "export function AdminDashboardView({",
        ].join("\n"),
      ],
  [
    '          { id: "users", label: "Pengguna & Kategori" },',
    '          { id: "users", label: "Pengguna & Kategori" },\n          {\n            id: "livechat",\n            label: `Live Chat & Rekap${liveChatPending > 0 ? ` (${liveChatPending})` : ""}`,\n          },',
  ],
  [
    '          {tab === "hero" && (\n            <AdminHeroSection onRefreshPublicData={onRefreshPublicData} onNotify={onNotify} />\n          )}',
    '          {tab === "hero" && (\n            <AdminHeroSection onRefreshPublicData={onRefreshPublicData} onNotify={onNotify} />\n          )}\n\n          {tab === "livechat" && (\n            <AdminLiveChatSection onNotify={onNotify} />\n          )}',
  ],
]);

console.log("PHASE1 OK");
