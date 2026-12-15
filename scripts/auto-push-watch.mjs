// Pantau perubahan file proyek, lalu commit dan push otomatis lewat scripts/auto-push.sh.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const watchTargets = ["src", "server", "scripts", "api"];
const watchFiles = [
  "server.ts",
  "index.html",
  "package.json",
  "vite.config.ts",
  "tsconfig.json",
  "vercel.json",
  "Dockerfile",
  "render.yaml",
  "README.md",
  ".gitignore",
];

let timer = null;
let running = false;
let pending = false;

function runAutoPush() {
  if (running) {
    pending = true;
    return;
  }
  running = true;
  const script = path.join(root, "scripts", "auto-push.sh");
  const child = spawn("bash", [script], { cwd: root, stdio: "inherit" });
  child.on("exit", () => {
    running = false;
    if (pending) {
      pending = false;
      schedule();
    }
  });
  child.on("error", (err) => {
    running = false;
    console.error("[watch] gagal menjalankan auto-push:", err.message);
  });
}

function schedule() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    runAutoPush();
  }, 6000);
}

for (const dir of watchTargets) {
  const full = path.join(root, dir);
  if (!fs.existsSync(full)) continue;
  try {
    fs.watch(full, { recursive: true }, () => schedule());
  } catch (err) {
    console.error(`[watch] tidak bisa memantau ${dir}:`, err.message);
  }
}

for (const file of watchFiles) {
  const full = path.join(root, file);
  if (!fs.existsSync(full)) continue;
  fs.watchFile(full, { interval: 1500 }, (curr, prev) => {
    if (curr.mtimeMs !== prev.mtimeMs) schedule();
  });
}

console.log("[watch] Memantau perubahan file. Perubahan akan di-commit dan di-push otomatis.");
