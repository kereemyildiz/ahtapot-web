// Bir işin sürtünme özetini üretir. Model yok, token yok; transkript metni alıntılanmaz, yalnız uuid referansı.
//
//   node tools/agents/retro-digest.mjs --job <anahtar>
//
// Okur: Claude Code kayıtları (dosya bulma cost.mjs'te), `.git/agents/<iş>/` altında brief.md, review-*.md, cost.json.
// Yazar: `.git/agents/<iş>/digest.json`. Kayıt biçimi belgelenmemiştir: ayrıştırıcı savunmacıdır.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compute, firstPrompt, jobKeyFor, projectDirs, scan } from "./cost.mjs";
import { fail, listWorktrees, mainRoot, parseArgs, taskDir } from "./lib.mjs";

const MAX_REFS = 3;

/** Araç hatası sınıfları: ilk eşleşen kazanır. Metin yalnız sınıflamada kullanılır, özete girmez. */
export const ERROR_CLASSES = [
  ["izolasyon-engeli", /isolated in the worktree|guard: |outside (the )?worktree/i],
  ["izin-reddi", /permission for this action|doesn't want to proceed|was denied|auto mode|permission to use/i],
  ["engellendi", /^(<tool_use_error>)?Blocked:|hook (error|blocked)|blocked by/i],
  ["okumadan-duzenleme", /has not been read yet|read it first|modified since read/i],
  ["duzenleme-eslesmedi", /string to replace not found|found \d+ matches|old_string/i],
  ["girdi-dogrulama", /input ?validation ?error|invalid arguments|invalid_type/i],
  ["tarayici", /net::ERR_|no page found|target closed|protocol error|navigation|execution context|element not found|agent-browser/i],
  ["zaman-asimi", /timed? ?out|timeout/i],
  ["dosya-yok", /ENOENT|no such file|does not exist|unable to read|file not found|path not found/i],
  ["cikti-limiti", /exceeds maximum|too large|token limit|maximum allowed (tokens|size)/i],
  ["ag", /ECONNRE|ENOTFOUND|EAI_AGAIN|fetch failed|network error|socket hang up|\b50[0-9]\b/i],
  ["sifir-disi-cikis", /^(error: )?exit code|command failed|exited with|ELIFECYCLE/i],
];

export function classifyError(text) {
  const t = String(text ?? "");
  for (const [name, re] of ERROR_CLASSES) if (re.test(t)) return name;
  return "siniflanmamis";
}

const contentOf = (o) => (Array.isArray(o?.message?.content) ? o.message.content : []);

function resultText(c) {
  if (typeof c?.content === "string") return c.content;
  if (Array.isArray(c?.content)) return c.content.map((x) => (typeof x?.text === "string" ? x.text : "")).join(" ");
  return "";
}

function userText(o) {
  const c = o?.message?.content;
  if (typeof c === "string") return c;
  return contentOf(o).map((b) => (b?.type === "text" && typeof b.text === "string" ? b.text : "")).join(" ");
}

function assistantText(o) {
  let s = "";
  for (const c of contentOf(o)) {
    if (c?.type === "text" && typeof c.text === "string") s += c.text + "\n";
    else if (c?.type === "tool_use") s += (typeof c.input?.message === "string" ? c.input.message : JSON.stringify(c.input ?? {})) + "\n";
  }
  return s;
}

const isInterrupt = (o) => o?.type === "user" && /^\s*\[Request interrupted by user/.test(userText(o));
const isCompact = (o) => o?.type === "system" && o.subtype === "compact_boundary";

const REVIEW_VERDICTS = { "✅": "uygun", "⚠": "duzeltmeyle-uygun", "❌": "geri-gonder" };

/** Reviewer'ın son kararı: son `Karar: ✅|⚠️|❌` satırı; yoksa "bilinmiyor". Metin özete girmez. */
export function reviewerVerdict(lines) {
  let verdict = "bilinmiyor";
  for (const o of lines) {
    if (o?.type !== "assistant") continue;
    for (const m of assistantText(o).matchAll(/Karar:\s*\*{0,2}\s*(✅|⚠|❌)/g)) verdict = REVIEW_VERDICTS[m[1]];
  }
  return verdict;
}

class Tally {
  count = 0;
  refs = [];
  add(uuid) {
    this.count++;
    if (uuid && this.refs.length < MAX_REFS) this.refs.push(uuid);
  }
  json() {
    return { count: this.count, refs: this.refs };
  }
}

/** Bir kayıt dizisindeki araç hatalarını, verify/merge hatalarını sayar. */
function collectTools(lines, { errors, verify, merge, job }) {
  const uses = new Map();
  for (const o of lines) {
    if (o?.type === "assistant") {
      for (const c of contentOf(o)) if (c?.type === "tool_use" && c.id) uses.set(c.id, String(c.input?.command ?? ""));
      continue;
    }
    if (o?.type !== "user") continue;
    for (const c of contentOf(o)) {
      if (c?.type !== "tool_result") continue;
      const text = resultText(c);
      const failed = c.is_error === true;
      if (errors && failed) {
        const cls = classifyError(text);
        if (!errors.has(cls)) errors.set(cls, new Tally());
        errors.get(cls).add(o.uuid);
      }
      const cmd = uses.get(c.tool_use_id) ?? "";
      const bad = failed || /✗/.test(text);
      if (verify && bad && /verify\.mjs/.test(cmd)) verify.add(o.uuid);
      if (merge && bad && /merge\.mjs/.test(cmd) && cmd.includes(job)) merge.add(o.uuid);
    }
  }
}

/** Saf hesap: birimler + yan dosyalar → özet. Test edilebilir, dosya sistemine dokunmaz. */
export function buildDigest({ job, units, worktrees = [], brief = null, reviewPackages = [], cost = null }) {
  const own = [];
  const mains = [];
  for (const u of units) {
    if (u.kind === "main") {
      mains.push(u);
      continue;
    }
    if (jobKeyFor({ prompt: firstPrompt(u.lines), meta: u.meta, worktrees }).key === job) own.push(u);
  }

  const roles = {};
  const reviewers = [];
  const errors = new Map();
  const verify = new Tally();
  const merge = new Tally();
  const interruptsAgent = new Tally();
  const compactsAgent = new Tally();
  let requests = 0;
  for (const u of own) {
    const role = u.kind === "oturum" ? "oturum" : u.meta.agentType || "alt";
    roles[role] = (roles[role] ?? 0) + 1;
    if (role === "reviewer") reviewers.push(reviewerVerdict(u.lines));
    requests += new Set(u.lines.filter((o) => o?.type === "assistant").map((o) => o.requestId || o.uuid)).size;
    collectTools(u.lines, { errors, verify, merge, job });
    for (const o of u.lines) {
      if (isInterrupt(o)) interruptsAgent.add(o.uuid);
      if (isCompact(o)) compactsAgent.add(o.uuid);
    }
  }

  // Orkestratör oturumları işlere bölünmez: olay, ondan önceki asistan satırı iş anahtarını geçiriyorsa yaklaşık olarak bu işe yazılır.
  const interruptsOrch = new Tally();
  const compactsOrch = new Tally();
  for (const u of mains) {
    collectTools(u.lines, { merge, job });
    let mentions = false;
    for (const o of u.lines) {
      if (o?.type === "assistant") mentions = assistantText(o).includes(job);
      else if (mentions && isInterrupt(o)) interruptsOrch.add(o.uuid);
      else if (mentions && isCompact(o)) compactsOrch.add(o.uuid);
    }
  }

  const classes = [...errors].map(([name, t]) => ({ class: name, ...t.json() })).sort((a, b) => b.count - a.count);
  const total = classes.reduce((s, c) => s + c.count, 0);
  const unclassified = errors.get("siniflanmamis")?.count ?? 0;
  const verdicts = {};
  for (const v of reviewers) verdicts[v] = (verdicts[v] ?? 0) + 1;

  let costOut = null;
  if (cost) {
    costOut = {
      usd: Number(cost.total.usd.toFixed(4)),
      write: cost.total.write,
      read: cost.total.read,
      output: cost.total.output,
      components: cost.components.map((c) => ({ component: c.component, usd: Number(c.usd.toFixed(4)) })),
    };
  }

  return {
    job,
    agents: roles,
    brief,
    reviewer: { decisions: reviewers, counts: verdicts, packages: reviewPackages.length },
    rounds: { reviewPackages: reviewPackages.length, reviewerRuns: roles.reviewer ?? 0, workerRuns: roles.worker ?? 0, requests },
    interruptions: { count: interruptsAgent.count + interruptsOrch.count, agents: interruptsAgent.json(), orchestratorApprox: interruptsOrch.json() },
    compactions: { count: compactsAgent.count + compactsOrch.count, agents: compactsAgent.json(), orchestratorApprox: compactsOrch.json() },
    verifyFailures: verify.json(),
    mergeFailures: merge.json(),
    toolErrors: { total, unclassified, unclassifiedRate: total ? Number((unclassified / total).toFixed(3)) : 0, classes },
    cost: costOut,
  };
}

/** İşe ait hiçbir kayıt var mı: kendi agent'ları, görev tanımı, inceleme paketi ya da maliyet. Orkestratör eşleşmesi yaklaşıktır, sayılmaz. */
export const hasRecord = (d) => Object.keys(d.agents).length > 0 || d.brief !== null || d.reviewer.packages > 0 || d.cost !== null;

/** Yan dosyaları ve kayıtları okuyup özeti üretir, digest.json'a yazar. Kayıt yoksa klasör açmaz, `file: null` döner. */
export function writeDigest(job, { root = mainRoot(), projectsRoot = process.env.CLAUDE_PROJECTS_DIR || path.join(os.homedir(), ".claude", "projects") } = {}) {
  const dir = taskDir(job, { root, create: false });
  const units = scan(projectDirs(projectsRoot, root));
  const worktrees = listWorktrees(root);
  let brief = null;
  try {
    const text = fs.readFileSync(path.join(dir, "brief.md"), "utf8");
    brief = { bytes: Buffer.byteLength(text), title: text.match(/^Görev:\s*(.+)$/m)?.[1]?.trim().slice(0, 200) ?? null };
  } catch {
    // görev tanımı yok: boş kalır
  }
  const reviewPackages = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^review-.*\.md$/.test(f)) : [];
  let cost = null;
  try {
    cost = JSON.parse(fs.readFileSync(path.join(dir, "cost.json"), "utf8"));
  } catch {
    cost = compute(units, { worktrees }).jobs.find((j) => j.key === job) ?? null;
  }
  const digest = { ...buildDigest({ job, units, worktrees, brief, reviewPackages, cost }), generatedAt: new Date().toISOString() };
  if (!hasRecord(digest)) return { file: null, digest };
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "digest.json");
  fs.writeFileSync(file, JSON.stringify(digest, null, 1) + "\n");
  return { file, digest };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isMain) {
  const { flags } = parseArgs(process.argv.slice(2));
  if (typeof flags.job !== "string") {
    process.stderr.write("Kullanım: node tools/agents/retro-digest.mjs --job <anahtar>\n");
    process.exit(2);
  }
  const { file, digest } = writeDigest(flags.job);
  if (!file) fail(`${flags.job}: bu işin kaydı yok, özet yazılmadı`);
  process.stdout.write(`${file} (${fs.statSync(file).size} bayt, ${digest.toolErrors.total} araç hatası, ${digest.interruptions.count} kesinti)\n`);
}
