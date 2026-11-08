// Eleştirmenin geriye dönük testi: çözümü bilinen olaylarda, çözümden önceki sistem görüntüsüyle beklenen ilkele varıyor mu?
//
//   node tools/agents/critic/backtest.mjs --model sonnet|opus|both [--dry-run]
//
// Vakalar, eşik ve puanlama önceden kayıtlıdır (cases.json). Her model/vaka bir kez koşar; yeniden koşu yalnız
// altyapı hatasında ve nedeni sonuca yazılır. Kötü sonuç yeniden koşu nedeni değildir.
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BUDGET_USD, CATALOG_FILE, MATRIX_FILE, buildPrompt, criticDir, makeTemp, readText, runClaude, stamp, takeSnapshot, today } from "../critic.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CASES_FILE = path.join(HERE, "cases.json");
/** Her vakanın girdisine `symptom`'dan ayrı eklenen sabit satır (ek karar c). İlkel önermez; model yine `none` diyebilir. */
export const SEVERITY_NOTE = "Önem: yüksek. Bu olay tek başına kanıt eşiğini karşılar. Transkript referansı yoktur; kanıt olarak anlık görüntüden dosya:satır kullanın.";
export const caseSummary = (kase) => `${kase.symptom}\n\n${SEVERITY_NOTE}`;
const MAX_ATTEMPTS = 3;
const MD_FILE = path.resolve(HERE, "..", "..", "..", "docs", "agents", "backtest-sonuc.md");
const FROZEN = ["docs/agents/ilkel-matrisi.md", "tools/agents/critic/system.md", "tools/agents/critic/schema.json", "tools/agents/critic/cases.json"];

const matches = (kase, p) => kase.expected.includes(p.primitive) && new RegExp(kase.relevance).test(`${p.class} ${p.change}`.toLocaleLowerCase("tr"));

/** Bir vaka isabeti: yalnız ilk öneri sayılır. `any` bilgi amaçlıdır, eşiğe girmez. */
export function scoreCase(kase, output) {
  if (!output || output.verdict !== "proposals" || !output.proposals.length) return { hit: false, any: false, primitive: null };
  return { hit: matches(kase, output.proposals[0]), any: output.proposals.some((p) => matches(kase, p)), primitive: output.proposals[0].primitive };
}

/** Model başına eşik: en az 3 isabet, `arac` ve `surec` kovalarında en az birer isabet. */
export function summarize(cases, outputs) {
  const rows = cases.map((c) => ({ id: c.id, bucket: c.bucket, ...scoreCase(c, outputs[c.id]) }));
  const hits = rows.filter((r) => r.hit).length;
  const inBucket = (b) => rows.filter((r) => r.hit && r.bucket === b).length;
  const arac = inBucket("arac");
  const surec = inBucket("surec");
  return { rows, hits, arac, surec, anyHits: rows.filter((r) => r.any).length, rawOk: hits >= 3, bucketOk: arac >= 1 && surec >= 1, passed: hits >= 3 && arac >= 1 && surec >= 1 };
}

/** Karar: en az bir model geçerse test tutmuştur; Opus Sonnet'ten en az 2 isabet öndeyse Opus, aksi halde Sonnet. */
export function decide(sonnet, opus) {
  return { held: Boolean(sonnet?.passed || opus?.passed), model: opus && sonnet && opus.hits - sonnet.hits >= 2 ? "opus" : "sonnet" };
}

function frozenHashes(cwd) {
  return FROZEN.map((file) => {
    const buf = execFileSync("git", ["show", `HEAD:${file}`], { cwd, maxBuffer: 16 * 1024 * 1024 });
    return { file, sha256: crypto.createHash("sha256").update(buf).digest("hex") };
  });
}

function renderMd(run) {
  const L = [`# Eleştirmen geriye dönük test sonucu`, ``, `Koşu: ${run.createdAt}. Ham sonuç: \`${path.basename(run.file)}\` (\`.git/agents/_critic/\`, repoya girmez). Vakalar ve eşik \`tools/agents/critic/cases.json\` içinde önceden kayıtlıdır.`, ``];
  const d = run.decision;
  L.push(`**Sonuç: eşik ${d.held ? "TUTTU" : "TUTMADI"}.** Model seçimi kuralının sonucu: ${d.model}.`, ``);
  L.push(
    `## Önceden kayıttan sapmalar (ilk model koşusundan önce verildi)`,
    ``,
    `- **Şema (izinli istisna):** \`schema.json\`'da üst düzey \`allOf\` yerine üst düzey if/then/else, \`then\` dallarına \`"type":"array"\`. API üst düzey \`allOf\`'u, CLI'ın Ajv strict denetimi \`type\`'sız \`minItems\`/\`maxItems\`'ı reddediyordu. Anlam değişmedi.`,
    `- **Girdi eki:** her vakanın girdisine \`symptom\`'dan ayrı şu sabit satır eklendi: "${SEVERITY_NOTE}" Neden: vakalar çözüm üretmiş gerçek olaylardır, önem bilgisi girdide yoktu; kanıt kapısı onları ölçümden bağımsız olarak \`verdict:none\`'a itebilirdi. Satır ilkel sınıfı önermez.`,
    `- **Matristeki \`devir\`:** \`devirde-baglam-kaybi\` sınıfı ve "devir katmanlarından" ifadesi kör aşamada girdi, matris bu yüzden düzeltilmedi. \`baglam\` vakasının relevance regex'inde \`devir\` var: model bu sınıfı seçip \`skill\` ya da \`rule\` derse \`change\` metninden bağımsız isabet alır. Bu nedenle model başına "\`baglam\` hariç skor" bilgi olarak verilir, eşik kararına girmez.`,
    ``,
  );
  for (const [model, m] of Object.entries(run.models)) {
    const s = m.summary;
    L.push(`## ${model}`, ``, `| Vaka | Kova | Karar | İlk önerinin ilkeli | İsabet | Maliyet | Deneme |`, `|---|---|---|---|---|---|---|`);
    for (const r of s.rows) {
      const c = m.runs[r.id];
      L.push(`| ${r.id} | ${r.bucket} | ${c.output?.verdict ?? "çıktı yok"} | ${r.primitive ?? "-"} | ${r.hit ? "evet" : "hayır"} | ${c.costUsd == null ? "?" : `$${c.costUsd.toFixed(3)}`} | ${c.attempts} |`);
    }
    L.push(``, `- Ham skor: ${s.hits}/5 (en az 3 gerekli: ${s.rawOk ? "geçti" : "geçmedi"})`, `- Kova şartı: arac ${s.arac}, surec ${s.surec} (ikisinde de en az 1 gerekli: ${s.bucketOk ? "geçti" : "geçmedi"})`, `- Eşik: ${s.passed ? "geçti" : "geçmedi"}`, `- "Herhangi bir öneri" bilgi skoru (eşiğe girmez): ${s.anyHits}/5`, `- \`baglam\` hariç skor (bilgi, eşiğe girmez; bkz. sapmalar): ${s.rows.filter((r) => r.hit && r.id !== "baglam").length}/4`, `- Toplam maliyet: $${m.totalUsd.toFixed(3)}`, ``);
  }
  L.push(`## Yeniden koşular`, ``);
  const re = Object.entries(run.models).flatMap(([model, m]) => Object.entries(m.runs).flatMap(([id, c]) => c.retries.map((why) => `- ${model} / ${id}: ${why}`)));
  L.push(...(re.length ? re : ["Yok."]), ``, `## Dondurulmuş dosyalar (sha256, git içeriği)`, ``, ...run.frozen.map((f) => `- \`${f.file}\`: \`${f.sha256}\``), ``, `## Neden kaçtı`, ``);
  for (const [model, m] of Object.entries(run.models)) for (const r of m.summary.rows) if (!r.hit) L.push(`### ${model} / ${r.id}`, ``, `(elle yazılacak)`, ``);
  return L.join("\n");
}

async function runCase(prompt, model, tmp) {
  const retries = [];
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const r = await runClaude({ prompt, model, workDir: tmp.workDir, addDir: tmp.snapshotDir });
    if (!r.infra) return { ...r, attempts: attempt, retries };
    retries.push(`deneme ${attempt}: ${r.infra}`);
    process.stderr.write(`  altyapı hatası: ${r.infra}\n`);
    if (attempt === MAX_ATTEMPTS) return { ...r, attempts: attempt, retries };
  }
  return null;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isMain) {
  const i = process.argv.indexOf("--model");
  const which = i >= 0 ? process.argv[i + 1] : "";
  if (!["sonnet", "opus", "both"].includes(which)) {
    process.stderr.write("Kullanım: node tools/agents/critic/backtest.mjs --model sonnet|opus|both [--dry-run]\n");
    process.exit(2);
  }
  const dry = process.argv.includes("--dry-run");
  const models = which === "both" ? ["sonnet", "opus"] : [which];
  const cases = JSON.parse(readText(CASES_FILE));
  const matrix = readText(MATRIX_FILE);
  const catalog = readText(CATALOG_FILE);
  const date = today();
  const id = stamp();
  const outDir = path.join(criticDir(), `backtest-${id}`);
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(criticDir(), `backtest-${id}.json`);
  const run = { createdAt: new Date().toISOString(), file, budgetUsd: BUDGET_USD, frozen: frozenHashes(process.cwd()), models: {}, inputs: outDir };

  // Her vakanın girdisi modelden bağımsız, bir kez kurulur: iki model aynı metni görür.
  const prepared = cases.map((kase) => {
    const tmp = makeTemp();
    const snapshot = takeSnapshot(kase.preSha, tmp.snapshotDir);
    const prompt = buildPrompt({ date, summary: caseSummary(kase), snapshot, snapshotDir: tmp.snapshotDir, matrix, catalog });
    fs.writeFileSync(path.join(outDir, `girdi-${kase.id}.txt`), prompt);
    return { kase, tmp, prompt, files: snapshot.files.length };
  });
  if (dry) {
    for (const p of prepared) process.stdout.write(`${p.kase.id}: ${Buffer.byteLength(p.prompt)} bayt, ${p.files} dosya\n`);
    process.stdout.write(`${outDir}\n`);
  } else {
    for (const model of models) {
      const runs = {};
      for (const { kase, tmp, prompt } of prepared) {
        process.stderr.write(`${model} / ${kase.id}\n`);
        runs[kase.id] = await runCase(prompt, model, tmp);
        run.models[model] = { runs: { ...runs }, partial: true };
        fs.writeFileSync(file, JSON.stringify(run, null, 2) + "\n");
      }
      const outputs = Object.fromEntries(Object.entries(runs).map(([k, r]) => [k, r.output ?? null]));
      const totalUsd = Object.values(runs).reduce((s, r) => s + (r.costUsd ?? 0), 0);
      run.models[model] = { runs, summary: summarize(cases, outputs), totalUsd };
    }
    run.decision = decide(run.models.sonnet?.summary, run.models.opus?.summary);
    fs.writeFileSync(file, JSON.stringify(run, null, 2) + "\n");
    fs.writeFileSync(MD_FILE, renderMd(run));
    process.stdout.write(`eşik ${run.decision.held ? "tuttu" : "tutmadı"} · ${Object.entries(run.models).map(([m, r]) => `${m} ${r.summary.hits}/5`).join(" · ")} · ${file}\n`);
  }
  for (const p of prepared) fs.rmSync(p.tmp.base, { recursive: true, force: true });
}
