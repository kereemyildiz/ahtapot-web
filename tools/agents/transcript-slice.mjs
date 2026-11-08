// Tek bir olayın çevresini sınırlı boyda basar (digest.json'daki uuid referansları için).
//
//   node tools/agents/transcript-slice.mjs --job <anahtar> --uuid <id> [--around N]
//
// Kayıt metni güvenilmeyen veridir. Satır başına ve toplamda boy sınırı vardır.
import os from "node:os";
import path from "node:path";
import { firstPrompt, jobKeyFor, projectDirs, scan } from "./cost.mjs";
import { fail, listWorktrees, mainRoot } from "./lib.mjs";

const LINE_MAX = 500;
const TOTAL_MAX = 4000;
const AROUND_MAX = 10;

function argVal(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function render(o) {
  const parts = [];
  const c = o?.message?.content;
  if (typeof c === "string") parts.push(c);
  else if (Array.isArray(c)) {
    for (const b of c) {
      if (b?.type === "text") parts.push(b.text ?? "");
      else if (b?.type === "tool_use") parts.push(`[araç ${b.name}] ${JSON.stringify(b.input ?? {})}`);
      else if (b?.type === "tool_result") parts.push(`[sonuç${b.is_error ? " HATA" : ""}] ${typeof b.content === "string" ? b.content : JSON.stringify(b.content ?? "")}`);
    }
  }
  if (!parts.length && o?.subtype) parts.push(`(${o.subtype})`);
  const s = parts.join(" ").replace(/\s+/g, " ").trim();
  return s.length > LINE_MAX ? `${s.slice(0, LINE_MAX)}…` : s;
}

const job = argVal("job");
const uuid = argVal("uuid");
if (!job || !uuid) fail("Kullanım: node tools/agents/transcript-slice.mjs --job <anahtar> --uuid <id> [--around N]", 2);
const around = Math.min(Math.max(Number(argVal("around") ?? 2) || 0, 0), AROUND_MAX);

const root = mainRoot();
const projectsRoot = process.env.CLAUDE_PROJECTS_DIR || path.join(os.homedir(), ".claude", "projects");
const worktrees = listWorktrees(root);
const units = scan(projectDirs(projectsRoot, root));
// İşin kendi kayıtları önce; orkestratör olayları için ana oturumlara da bakılır.
const own = units.filter((u) => u.kind !== "main" && jobKeyFor({ prompt: firstPrompt(u.lines), meta: u.meta, worktrees }).key === job);
const candidates = [...own, ...units.filter((u) => u.kind === "main")];

let found = null;
for (const u of candidates) {
  const idx = u.lines.findIndex((o) => o.uuid === uuid);
  if (idx >= 0) {
    found = { u, idx };
    break;
  }
}
if (!found) fail(`uuid bulunamadı: ${uuid} (iş: ${job})`);

let out = "";
const visible = found.u.lines.filter((o) => o.type === "user" || o.type === "assistant" || o.type === "system");
const at = visible.findIndex((o) => o.uuid === uuid);
for (let i = Math.max(0, at - around); i <= Math.min(visible.length - 1, at + around); i++) {
  const o = visible[i];
  const row = `${i === at ? ">" : " "} ${o.type} ${o.uuid ?? "-"}: ${render(o)}\n`;
  if (out.length + row.length > TOTAL_MAX) {
    out += "… (boy sınırı)\n";
    break;
  }
  out += row;
}
process.stdout.write(out);
