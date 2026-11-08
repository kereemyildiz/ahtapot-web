// Kullanıcının tek önizlemesi: açık işlerin hepsini develop'a DOKUNMADAN geçici bir dalda birleştirir
// ve her zaman aynı portta açar. Dalların ayrı ayrı portlarda gezilmesi yerine (entegrasyon önizlemesi).
//
//   node tools/agents/preview.mjs                 → açık dalların hepsi, port 3000
//   node tools/agents/preview.mjs feature/a fix/b → yalnız bu dallar
//   node tools/agents/preview.mjs --port 3010
//   node tools/agents/preview.mjs --off           → sunucuyu ve önizleme worktree'sini kaldırır
//
// Geçici dal (preview/birlesik) her çalıştırmada develop'tan yeniden kurulur, push edilmez, merge
// kapılarına girmez. Çakışan dal atlanır ve raporlanır; öteki dallar yine gösterilir.
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BASE_BRANCH, PREVIEW_BRANCH, fail, git, listWorktrees, mainRoot, parseArgs, run, worktreesDir } from "./lib.mjs";

const { flags, pos } = parseArgs(process.argv.slice(2));
const log = (s) => process.stdout.write(`${s}\n`);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = mainRoot(here);
const dir = path.join(worktreesDir(root), "onizleme");
const port = Number(flags.port ?? 3000);
const registered = () => listWorktrees(root).some((w) => w.path.toLowerCase() === dir.toLowerCase());

function stopServer() {
  try {
    execFileSync(process.execPath, [path.join(here, "servers.mjs"), "--stop", "onizleme"], { stdio: "ignore" });
  } catch {
    // sunucu yoksa sorun değil
  }
}

if (flags.off) {
  if (!registered()) {
    log("Önizleme zaten kapalı.");
    process.exit(0);
  }
  stopServer();
  fs.rmSync(path.join(dir, "node_modules"), { recursive: true, force: true, maxRetries: 3 });
  fs.rmSync(path.join(dir, ".next"), { recursive: true, force: true, maxRetries: 3 });
  git(["worktree", "remove", "--force", dir], { cwd: root, allowFail: true });
  git(["worktree", "prune"], { cwd: root });
  git(["branch", "-D", PREVIEW_BRANCH], { cwd: root, allowFail: true });
  log("✓ Önizleme kapatıldı.");
  process.exit(0);
}

// Hangi dallar: verilenler, yoksa develop'ta olmayan commit'i bulunan bütün açık worktree dalları.
const open = listWorktrees(root)
  .filter((w) => !w.main && w.branch && w.branch !== PREVIEW_BRANCH)
  .map((w) => w.branch)
  .filter((b) => Number(git(["rev-list", "--count", `${BASE_BRANCH}..${b}`], { cwd: root })) > 0);
const wanted = pos.length ? pos : open;

stopServer();
if (registered()) {
  git(["merge", "--abort"], { cwd: dir, allowFail: true });
  git(["checkout", "-q", "-B", PREVIEW_BRANCH, BASE_BRANCH], { cwd: dir });
  git(["reset", "-q", "--hard", BASE_BRANCH], { cwd: dir });
} else {
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  git(["worktree", "add", "-q", "-B", PREVIEW_BRANCH, dir, BASE_BRANCH], { cwd: root });
}

const included = [];
const skipped = [];
for (const b of wanted) {
  const res = await run("git", ["merge", "--no-ff", "--no-edit", "-q", b], { cwd: dir });
  if (res.code === 0) included.push(b);
  else {
    await run("git", ["merge", "--abort"], { cwd: dir });
    skipped.push(b);
  }
}

const inst = await run("corepack", ["pnpm", "install", "--frozen-lockfile", "--prefer-offline"], { cwd: dir });
if (inst.code !== 0) fail(`pnpm install başarısız:\n${inst.out.split(/\r?\n/).slice(-15).join("\n")}`);

// Sunucu bu script bitince de çalışmalı: bağımsız süreç, çıktısı dosyaya.
const logFile = path.join(os.tmpdir(), `ahtapot-onizleme-${port}.log`);
fs.rmSync(logFile, { force: true });
const out = fs.openSync(logFile, "a");
const next = path.join(dir, "node_modules", "next", "dist", "bin", "next");
spawn(process.execPath, [next, "dev", "-p", String(port)], { cwd: dir, detached: true, stdio: ["ignore", out, out], windowsHide: true }).unref();

let ok = false;
for (let i = 0; i < 120 && !ok; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  try {
    ok = (await fetch(`http://localhost:${port}/tr`)).ok;
  } catch {
    // henüz açılmadı
  }
}
if (!ok) fail(`Sunucu 2 dakikada açılmadı; günlük: ${logFile}`);

const lan = Object.values(os.networkInterfaces()).flat().find((a) => a.family === "IPv4" && !a.internal && a.address.startsWith("192.168."))?.address;
log(`✓ Önizleme hazır: http://localhost:${port}/tr${lan ? `  (telefon, aynı Wi-Fi: http://${lan}:${port}/tr)` : ""}`);
log(`  İçindekiler: ${BASE_BRANCH}${included.length ? ` + ${included.join(", ")}` : " (açık iş yok)"}`);
if (skipped.length) log(`  ✗ Çakıştığı için dışarıda kaldı: ${skipped.join(", ")}`);
