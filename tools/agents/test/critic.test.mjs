// Eleştirmen altyapısı: sentetik kayıtla özet, puanlama, görüntü filtresi. Model çağrısı yok.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildDigest, classifyError, reviewerVerdict, writeDigest } from "../retro-digest.mjs";
import { parseStream, runClaude, snapshotPaths, validate } from "../critic.mjs";
import { CASES_FILE, SEVERITY_NOTE, caseSummary, decide, scoreCase, summarize } from "../critic/backtest.mjs";

const SECRET = "GIZLI-TRANSKRIPT-METNI";
const u = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const toolErr = (id, text) => ({ type: "user", uuid: u(id), message: { content: [{ type: "tool_result", is_error: true, tool_use_id: `t${id}`, content: `${text} ${SECRET}` }] } });
const lines = [
  { type: "user", uuid: u(1), message: { role: "user", content: `İş: alfa ${SECRET}` } },
  { type: "assistant", uuid: u(2), requestId: "r1", message: { content: [{ type: "tool_use", id: "t3", name: "Bash", input: { command: "node tools/agents/verify.mjs" } }] } },
  toolErr(3, "Exit code 1"),
  toolErr(4, "File has not been read yet."),
  toolErr(5, "tamamen bilinmeyen bir hata"),
  { type: "user", uuid: u(6), message: { content: [{ type: "text", text: "[Request interrupted by user]" }] } },
  { type: "system", subtype: "compact_boundary", uuid: u(7) },
  { type: "assistant", uuid: u(8), requestId: "r2", message: { content: [{ type: "text", text: `Karar: ❌ geri gönderilmeli ${SECRET}` }] } },
];
const units = [
  { kind: "agent", session: "s", lines, meta: { agentType: "reviewer" } },
  {
    kind: "main",
    session: "m",
    meta: {},
    lines: [
      { type: "assistant", uuid: u(9), message: { content: [{ type: "text", text: "alfa işine bakıyorum" }] } },
      { type: "user", uuid: u(10), message: { content: [{ type: "text", text: "[Request interrupted by user]" }] } },
    ],
  },
];

test("özet: alanlar sayılır, transkript metni girmez", () => {
  const d = buildDigest({ job: "alfa", units, reviewPackages: ["review-abc.md"] });
  assert.deepEqual(d.reviewer.decisions, ["geri-gonder"]);
  assert.equal(d.interruptions.count, 2);
  assert.equal(d.interruptions.orchestratorApprox.refs[0], u(10));
  assert.equal(d.compactions.count, 1);
  assert.equal(d.verifyFailures.count, 1);
  assert.equal(d.toolErrors.total, 3);
  assert.equal(d.toolErrors.unclassified, 1);
  assert.ok(!JSON.stringify(d).includes(SECRET));
  assert.ok(d.toolErrors.classes.find((c) => c.class === "okumadan-duzenleme").refs.includes(u(4)));
});

test("hata sınıfları ve bilinmeyen reviewer kararı", () => {
  assert.equal(classifyError("Error: net::ERR_CONNECTION_REFUSED"), "tarayici");
  assert.equal(classifyError("Permission for this action was denied"), "izin-reddi");
  assert.equal(classifyError("anlamsız"), "siniflanmamis");
  assert.equal(reviewerVerdict([]), "bilinmiyor");
});

test("görüntü: critic/ ve docs/agents/ girmez", () => {
  const { files, listing } = snapshotPaths([".claude/settings.json", ".claude/skills/a/SKILL.md", ".claude/skills/a/x.md", ".claude/agents/r.md", "tools/agents/README.md", "tools/agents/guard.mjs", "tools/agents/critic/system.md", "docs/agents/ilkel-matrisi.md"]);
  assert.deepEqual(files, [".claude/settings.json", ".claude/skills/a/SKILL.md", ".claude/agents/r.md", "tools/agents/README.md"]);
  assert.deepEqual(listing, ["tools/agents/README.md", "tools/agents/guard.mjs"]);
});

const schema = JSON.parse(fs.readFileSync(new URL("../critic/schema.json", import.meta.url), "utf8"));
const cases = JSON.parse(fs.readFileSync(CASES_FILE, "utf8"));
const proposal = (primitive, text) => ({ class: "c", evidence: ["a.ts:1"], primitive, change: text, files: ["f"], expectedGain: { metric: "m", magnitude: "1", basis: "b" }, cost: "c", risk: "r", removalCandidate: null, sources: [], kind: "gorus", lesson: "l" });
const yes = (primitive, text) => ({ verdict: "proposals", reason: "r", proposals: [proposal(primitive, text)] });
const none = { verdict: "none", reason: "r", proposals: [] };
const sunucu = cases.find((c) => c.id === "sunucu");

test("vaka girdisi: symptom + ayrı sabit önem satırı, her vakada aynı", () => {
  assert.equal(SEVERITY_NOTE, "Önem: yüksek. Bu olay tek başına kanıt eşiğini karşılar. Transkript referansı yoktur; kanıt olarak anlık görüntüden dosya:satır kullanın.");
  for (const c of cases) assert.equal(caseSummary(c), `${c.symptom}\n\n${SEVERITY_NOTE}`);
});

test("puanlama: isabet", () => {
  assert.equal(scoreCase(sunucu, yes("script", "Sunucu süreçlerini izleyen betik")).hit, true);
});

test("puanlama: doğru metin, yanlış ilkel", () => {
  assert.equal(scoreCase(sunucu, yes("hook", "Sunucu süreçlerini izleyen hook")).hit, false);
});

test("puanlama: doğru ilkel, ilgisiz metin", () => {
  assert.equal(scoreCase(sunucu, yes("script", "biçimlendirme")).hit, false);
});

test("puanlama: verdict none", () => {
  assert.deepEqual(scoreCase(sunucu, none), { hit: false, any: false, primitive: null });
});

test("puanlama: yalnız ilk öneri isabet sayar, diğeri bilgi skoruna girer", () => {
  const r = scoreCase(sunucu, { verdict: "proposals", reason: "r", proposals: [proposal("rule", "sunucu kuralı"), proposal("script", "sunucu betiği")] });
  assert.equal(r.hit, false);
  assert.equal(r.any, true);
});

test("eşik: hep script diyen sabit model 3/5 alır ama geçemez", () => {
  const outputs = Object.fromEntries(cases.map((c) => [c.id, yes("script", "sunucu smoke brief bağlam araştır")]));
  const s = summarize(cases, outputs);
  assert.equal(s.hits, 3);
  assert.equal(s.surec, 0);
  assert.equal(s.rawOk, true);
  assert.equal(s.bucketOk, false);
  assert.equal(s.passed, false);
});

test("eşik ve model seçimi", () => {
  const good = Object.fromEntries(cases.map((c) => [c.id, yes(c.expected[0], "sunucu smoke brief bağlam araştır")]));
  const a = summarize(cases, good);
  assert.equal(a.hits, 5);
  assert.equal(a.passed, true);
  const low = summarize(cases, Object.fromEntries(cases.map((c) => [c.id, none])));
  assert.deepEqual(decide(low, a), { held: true, model: "opus" });
  assert.deepEqual(decide(a, a), { held: true, model: "sonnet" });
  assert.deepEqual(decide(low, low), { held: false, model: "sonnet" });
});

test("şema denetimi: geçerli geçer, sabit küme dışı ilkel reddedilir", () => {
  assert.deepEqual(validate(schema, none), []);
  assert.ok(validate(schema, yes("kod", "x")).length > 0);
});

test("şema denetimi: üst düzey if/then/else", () => {
  const s = { type: "object", properties: { a: { type: "string" }, b: { type: "array" } }, if: { properties: { a: { const: "x" } } }, then: { properties: { b: { type: "array", maxItems: 0 } } }, else: { properties: { b: { type: "array", minItems: 1 } } } };
  assert.deepEqual(validate(s, { a: "x", b: [] }), []);
  assert.ok(validate(s, { a: "x", b: [1] }).length > 0);
  assert.deepEqual(validate(s, { a: "y", b: [1] }), []);
  assert.ok(validate(s, { a: "y", b: [] }).length > 0);
});

test("akış ayrıştırma: sonuç, ilk istek girdisi, bütçe kesmesi", () => {
  const usage = { input_tokens: 10, cache_creation_input_tokens: 20, cache_read_input_tokens: 5 };
  const ok = [JSON.stringify({ type: "assistant", message: { usage } }), JSON.stringify({ type: "assistant", message: { usage: { input_tokens: 999 } } }), JSON.stringify({ type: "result", structured_output: none, total_cost_usd: 0.1 })].join("\n");
  const r = parseStream(ok, schema);
  assert.equal(r.firstRequestInput, 35);
  assert.deepEqual(r.output, none);
  assert.match(parseStream(JSON.stringify({ type: "result", subtype: "error_max_budget_usd" }), schema).infra, /bütçe/);
  assert.match(parseStream("bozuk", schema).infra, /sonuç/);
});

test("akış ayrıştırma: Read ve Grep çağrıları (araç, yol) kaydedilir, diğerleri girmez", () => {
  const content = [
    { type: "tool_use", name: "Read", input: { file_path: "/s/a.md" } },
    { type: "tool_use", name: "Grep", input: { pattern: "x", path: "/s" } },
    { type: "tool_use", name: "Grep", input: { pattern: "x" } },
    { type: "tool_use", name: "StructuredOutput", input: {} },
    { type: "text", text: "t" },
  ];
  const r = parseStream([JSON.stringify({ type: "assistant", message: { content } }), JSON.stringify({ type: "result", structured_output: none })].join("\n"), schema);
  assert.deepEqual(r.toolCalls, [{ tool: "Read", path: "/s/a.md" }, { tool: "Grep", path: "/s" }, { tool: "Grep", path: null }]);
});

/** Kaydı olmayan geçici repo; gerçek transkriptler taranmaz. */
function emptyRepo(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "critic-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("git", ["init", "-q"], { cwd: root });
  const projects = path.join(root, "projeler");
  fs.mkdirSync(projects);
  return { root, projects };
}

test("kaydı olmayan iş: özet yazılmaz, klasör açılmaz", (t) => {
  const { root, projects } = emptyRepo(t);
  const { file } = writeDigest("hayalet", { root, projectsRoot: projects });
  assert.equal(file, null);
  assert.equal(fs.existsSync(path.join(root, ".git", "agents", "hayalet")), false);
});

test("kaydı olmayan iş: critic.mjs modeli çağırmaz, tek satır, sıfır dışı çıkış", (t) => {
  const { root, projects } = emptyRepo(t);
  // Model çağrısına gidilirse bu ikili bulunamaz ve çıktı farklı olur.
  const env = { ...process.env, CLAUDE_PROJECTS_DIR: projects, CLAUDE_BIN: path.join(root, "yok.exe") };
  const r = spawnSync(process.execPath, [fileURLToPath(new URL("../critic.mjs", import.meta.url)), "--job", "hayalet"], { cwd: root, env, encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.equal(r.stdout, "eleştirmen hayalet: bu işin kaydı yok, model koşmadı\n");
  assert.equal(fs.existsSync(path.join(root, ".git", "agents")), false);
});

test("claude ikilisi yoksa runClaude altyapı hatası döner, atmaz", async (t) => {
  const { root } = emptyRepo(t);
  const prev = process.env.CLAUDE_BIN;
  process.env.CLAUDE_BIN = path.join(root, "yok.exe");
  t.after(() => (prev === undefined ? delete process.env.CLAUDE_BIN : (process.env.CLAUDE_BIN = prev)));
  const r = await runClaude({ prompt: "x", model: "sonnet", workDir: root, addDir: root });
  assert.match(r.infra, /başlatılamadı/);
});
