// Her işin token maliyetini Claude Code kayıtlarından hesaplar (subagent'lar iş bazında ayrılır).
//
//   node tools/agents/cost.mjs [--since YYYY-MM-DD] [--job <anahtar>] [--json] [--save] [--startup]
//
//   Varsayılan: bugünün (yerel saat) kayıtları. --save her iş için `.git/agents/<anahtar>/cost.json`
//   yazar (kayıtlar 30 günde silinir); --since verilmezse --save son 30 günü tarar ki işin toplamı eksik
//   kalmasın. --startup her subagent'ın ilk isteğinin toplam girdi boyunu (cache yazma + okuma + girdi) verir.
//
// Veri: ~/.claude/projects/<proje>/*.jsonl (ana oturumlar) ve <oturum>/subagents/agent-*.jsonl (+ .meta.json).
// `claude --bg` worktree'de başlatılmışsa `<proje>-worktrees-*` klasörleri de taranır.
// Yalnız `assistant` satırlarındaki `message.usage` okunur; bir istek içerik bloğu başına tekrarlandığı için
// `requestId`'ye göre tekilleştirilir. Kayıt biçimi belgelenmemiştir ve sürümle değişebilir: ayrıştırıcı
// savunmacıdır (bozuk satır atlanır), satırdaki `version` --json çıktısına yazılır. `gitBranch` alanına
// güvenilmez; `<subagent_tokens>` bildirimi son bağlam boyudur, tüketim değil.
//
// Fiyatlar liste fiyatıdır; abonelikte gerçek kısıt kullanım limitidir.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listWorktrees, mainRoot, parseArgs, taskDir, taskKey } from "./lib.mjs";

/** USD / milyon token. Kaynak: platform.claude.com/docs/en/about-claude/pricing, 2026-11-08.
 *  Sonnet 5.5 = Opus 5.5'in yarısı. Tabloda olmayan model → maliyet "?" (hesaba katılmaz). */
export const PRICES_DATE = "2026-11-08";
export const PRICES = [
  { match: /opus-5-5/, name: "opus-5.5", input: 4, write5m: 5, write1h: 8, read: 0.2, output: 20 },
  { match: /sonnet-5-5/, name: "sonnet-5.5", input: 2, write5m: 2.5, write1h: 4, read: 0.1, output: 10 },
];
const priceOf = (model) => PRICES.find((p) => p.match.test(String(model ?? ""))) ?? null;

const ORCH = "orkestratör~";
const ORCH_OTHER = "(orkestratör: işe atanmayan)";

/** Bozuk satırı atlayarak JSONL okur. Dosya yoksa []. */
export function readJsonl(file) {
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return [];
  }
  const out = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      const o = JSON.parse(line);
      if (o && typeof o === "object") out.push(o);
    } catch {
      // bozuk satır: atla
    }
  }
  return out;
}

const n = (v) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** assistant satırlarından tekilleştirilmiş istek listesi: [{ts, model, version, input, write5m, write1h, read, output, text}].
 *  Aynı requestId'nin son satırı kazanır (çıktı sayacı akış boyunca artar); metin tüm satırlardan birikir. */
export function extractRequests(lines) {
  const byReq = new Map();
  for (const o of lines) {
    const u = o?.type === "assistant" ? o.message?.usage : null;
    if (!u) continue;
    const id = o.requestId || o.message?.id || o.uuid;
    let e = byReq.get(id);
    if (!e) byReq.set(id, (e = { text: "" }));
    const cc = u.cache_creation;
    const w1 = n(cc?.ephemeral_1h_input_tokens);
    const w5 = cc ? n(cc.ephemeral_5m_input_tokens) : n(u.cache_creation_input_tokens);
    Object.assign(e, {
      ts: o.timestamp,
      model: o.message?.model,
      version: o.version,
      input: n(u.input_tokens),
      write5m: w5,
      write1h: w1,
      read: n(u.cache_read_input_tokens),
      output: n(u.output_tokens),
    });
    if (Array.isArray(o.message?.content)) {
      for (const c of o.message.content) {
        if (c?.type === "tool_use") e.text += JSON.stringify(c.input ?? {}) + "\n";
        else if (c?.type === "text" && typeof c.text === "string") e.text += c.text + "\n";
      }
    }
  }
  return [...byReq.values()].filter((r) => r.ts && r.input + r.write5m + r.write1h + r.read + r.output > 0);
}

export const costOf = (r) => {
  const p = priceOf(r.model);
  if (!p) return null;
  return (r.input * p.input + r.write5m * p.write5m + r.write1h * p.write1h + r.read * p.read + r.output * p.output) / 1e6;
};

/** İlk kullanıcı isteminin düz metni. */
export function firstPrompt(lines) {
  const u = lines.find((o) => o?.type === "user" && o.message?.role !== "assistant");
  const c = u?.message?.content;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) return c.map((b) => (typeof b === "string" ? b : b?.text ?? "")).join("\n");
  return "";
}

const samePath = (a, b) => path.normalize(String(a)).toLowerCase() === path.normalize(String(b)).toLowerCase();

/** İş anahtarı: (1) `İş: <anahtar>` satırı, (2) `.git/agents/<anahtar>/` yolu, (3) ilk feature/ ya da fix/ adı,
 *  (4) meta.worktreePath'in dalı, (5) `(denetim:<name>)`. */
export function jobKeyFor({ prompt = "", meta = {}, worktrees = [] }) {
  let m = prompt.match(/^[ \t>*-]*İş:[ \t]*`?([A-Za-z0-9][\w.-]*)/m);
  if (m) return { key: m[1], by: 1 };
  m = prompt.match(/\.git[\\/]+agents[\\/]+([A-Za-z0-9][\w.-]*)[\\/]/);
  if (m) return { key: m[1], by: 2 };
  m = prompt.match(/\b(?:feature|fix)\/([A-Za-z0-9][\w-]*)/);
  if (m) return { key: m[1], by: 3 };
  const wt = meta.worktreePath && worktrees.find((w) => w.branch && samePath(w.path, meta.worktreePath));
  if (wt) return { key: taskKey(wt.branch), by: 4 };
  return { key: `(denetim:${meta.name || meta.description || "?"})`, by: 5 };
}

const localDay = (ts) => {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  const p = (x) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const emptyTotals = () => ({ requests: 0, input: 0, write: 0, write5m: 0, write1h: 0, read: 0, output: 0, usd: 0, unknownModels: 0 });
function addTo(t, r) {
  const usd = costOf(r);
  t.requests++;
  t.input += r.input;
  t.write5m += r.write5m;
  t.write1h += r.write1h;
  t.write += r.write5m + r.write1h;
  t.read += r.read;
  t.output += r.output;
  if (usd === null) t.unknownModels++;
  else t.usd += usd;
}

/** Bir proje klasörü kökünden (örn. ~/.claude/projects) ilgili klasörleri bulur. */
export function projectDirs(projectsRoot, repoRoot) {
  const enc = path.resolve(repoRoot).replace(/[^A-Za-z0-9]/g, "-");
  let names = [];
  try {
    names = fs.readdirSync(projectsRoot);
  } catch {
    return [];
  }
  return names.filter((d) => d === enc || d.startsWith(`${enc}-worktrees-`)).map((d) => path.join(projectsRoot, d));
}

/** Kayıtları tarar ve ham birimleri döner: [{kind:"main"|"agent", session, file, meta, requests, ...}]. */
export function scan(dirs) {
  const units = [];
  for (const dir of dirs) {
    const isWt = /-worktrees-/.test(path.basename(dir));
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (e.isFile() && e.name.endsWith(".jsonl")) {
        const session = e.name.slice(0, -6);
        const lines = readJsonl(path.join(dir, e.name));
        units.push({ kind: isWt ? "oturum" : "main", session, lines, meta: { worktreePath: lines.find((o) => o.cwd)?.cwd, name: session.slice(0, 8) } });
      } else if (e.isDirectory()) {
        const sub = path.join(dir, e.name, "subagents");
        let files = [];
        try {
          files = fs.readdirSync(sub).filter((f) => f.endsWith(".jsonl"));
        } catch {
          continue;
        }
        for (const f of files) {
          let meta = {};
          try {
            meta = JSON.parse(fs.readFileSync(path.join(sub, f.replace(/\.jsonl$/, ".meta.json")), "utf8"));
          } catch {
            // meta yok: boş
          }
          units.push({ kind: "agent", session: e.name, agentFile: f, lines: readJsonl(path.join(sub, f)), meta });
        }
      }
    }
  }
  return units;
}

/** Ana hesap. units: scan() çıktısı. Dönüş: { jobs, day, sessions, startup, versions }. */
export function compute(units, { since, worktrees = [] } = {}) {
  const inWindow = (r) => !since || localDay(r.ts) >= since;
  const versions = new Set();
  const jobs = new Map(); // key → {key, components: Map(label→totals)}
  const sessions = {};
  const startup = [];
  const day = emptyTotals();
  const job = (key) => {
    if (!jobs.has(key)) jobs.set(key, { key, components: new Map() });
    return jobs.get(key);
  };
  const bump = (jb, label, r) => {
    if (!jb.components.has(label)) jb.components.set(label, emptyTotals());
    addTo(jb.components.get(label), r);
  };
  const sess = (id, r) => addTo((sessions[id] ??= emptyTotals()), r);

  const mains = [];
  for (const u of units) {
    const all = extractRequests(u.lines);
    all.forEach((r) => r.version && versions.add(r.version));
    const reqs = all.filter(inWindow);
    if (u.kind === "main") {
      mains.push({ u, reqs });
      continue;
    }
    if (!reqs.length) continue;
    const { key } = jobKeyFor({ prompt: firstPrompt(u.lines), meta: u.meta, worktrees });
    const jb = job(key);
    const label = u.kind === "oturum" ? "oturum" : u.meta.agentType || "alt";
    for (const r of reqs) {
      bump(jb, label, r);
      addTo(day, r);
      sess(u.session, r);
    }
    if (u.kind === "agent" && all.length) {
      const f = all[0];
      startup.push({ job: key, name: u.meta.name || u.agentFile, agentType: u.meta.agentType, ts: f.ts, firstRequestInput: f.input + f.write5m + f.write1h + f.read });
    }
  }

  // Orkestratör: ana oturum istekleri, metinde/araç girdisinde bilinen bir iş anahtarının geçtiği isteklere yaklaşık pay.
  const keys = [...jobs.keys()].filter((k) => !k.startsWith("(")).sort((a, b) => b.length - a.length);
  for (const { u, reqs } of mains) {
    for (const r of reqs) {
      const k = keys.find((x) => r.text.includes(x));
      bump(job(k ?? "(orkestratör)"), k ? ORCH : ORCH_OTHER, r);
      addTo(day, r);
      sess(u.session, r);
    }
  }

  const out = [];
  for (const jb of jobs.values()) {
    const comps = [...jb.components].map(([component, t]) => ({ component, ...t }));
    if (!comps.length) continue;
    const total = emptyTotals();
    for (const c of comps) for (const f of Object.keys(total)) total[f] += c[f];
    out.push({ key: jb.key, components: comps, total });
  }
  out.sort((a, b) => b.total.usd - a.total.usd);
  return { jobs: out, day, sessions, startup, versions: [...versions].sort() };
}

// --- biçimlendirme ---
const tr = (num, d = 1) => num.toFixed(d).replace(".", ",");
export function fmtTokens(v) {
  if (v >= 1e6) return `${tr(v / 1e6)}M`;
  if (v >= 1e3) return `${Math.round(v / 1e3)}k`;
  return String(v);
}
export const fmtUsd = (t) => (t.unknownModels && !t.usd ? "≈$?" : `≈$${tr(t.usd)}${t.unknownModels ? "+?" : ""}`);

/** status.mjs satırı. Orkestratör payı dahildir ve belirtilir. */
export function statusLine(cost) {
  const t = cost.total;
  const orch = cost.components.find((c) => c.component === ORCH);
  return `maliyet: ${fmtTokens(t.write)} yazma · ${fmtTokens(t.read)} okuma · ${fmtTokens(t.output)} çıktı · ${fmtUsd(t)}${orch ? ` (orkestratör ~$${tr(orch.usd)} dahil)` : ""}`;
}

export function renderText(res, { since }) {
  const L = [];
  const row = (label, t, indent = "") => `${indent}${label.padEnd(indent ? 30 : 32)} ${fmtTokens(t.write).padStart(7)} yazma ${fmtTokens(t.read).padStart(7)} okuma ${fmtTokens(t.output).padStart(7)} çıktı ${fmtUsd(t).padStart(9)}`;
  L.push(`Maliyet (${since}'den beri)`);
  for (const j of res.jobs) {
    L.push("");
    L.push(row(j.key, j.total));
    for (const c of j.components) L.push(row(c.component, c, "   "));
  }
  L.push("");
  // Pencere tek gün değilse (--save varsayılanı 30 gün) "gün" demek yanıltıcı.
  L.push(row(since === localDay(Date.now()) ? "GÜN TOPLAMI" : `TOPLAM (${since}'den beri)`, res.day));
  L.push(`Fiyatlar ${PRICES_DATE} liste fiyatı (Opus 5.5 / Sonnet 5.5). "~" yaklaşık paydır. Liste fiyatı karşılığı; abonelikte gerçek kısıt kullanım limitidir.`);
  return L.join("\n");
}

// --- CLI ---
const isMain = process.argv[1] && samePath(process.argv[1], fileURLToPath(import.meta.url));
if (isMain) {
  const { flags } = parseArgs(process.argv.slice(2));
  const today = localDay(Date.now());
  const since = typeof flags.since === "string" ? flags.since : flags.save ? localDay(Date.now() - 30 * 864e5) : today;
  const root = mainRoot();
  const projectsRoot = process.env.CLAUDE_PROJECTS_DIR || path.join(os.homedir(), ".claude", "projects");
  const worktrees = listWorktrees(root);
  const res = compute(scan(projectDirs(projectsRoot, root)), { since, worktrees });
  if (typeof flags.job === "string") {
    res.jobs = res.jobs.filter((j) => j.key === flags.job);
    res.startup = res.startup.filter((s) => s.job === flags.job);
  }

  if (flags.save) {
    let saved = 0;
    for (const j of res.jobs) {
      if (j.key.startsWith("(")) continue;
      const file = path.join(taskDir(j.key, { root }), "cost.json");
      fs.writeFileSync(file, JSON.stringify({ ...j, since, savedAt: new Date().toISOString(), pricesDate: PRICES_DATE, versions: res.versions }, null, 2) + "\n");
      saved++;
    }
    process.stderr.write(`${saved} iş için cost.json yazıldı.\n`);
  }

  if (flags.json) process.stdout.write(JSON.stringify({ since, pricesDate: PRICES_DATE, ...res }, null, 2) + "\n");
  else {
    process.stdout.write(renderText(res, { since }) + "\n");
    if (flags.startup) {
      process.stdout.write("\nBaşlangıç yükü (ilk isteğin toplam girdisi):\n");
      for (const s of res.startup.sort((a, b) => a.ts.localeCompare(b.ts))) process.stdout.write(`  ${fmtTokens(s.firstRequestInput).padStart(6)}  ${s.name} (${s.agentType ?? "?"}, ${s.job})\n`);
    }
  }
}
