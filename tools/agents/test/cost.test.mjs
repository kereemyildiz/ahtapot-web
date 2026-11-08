// cost.mjs: sentetik kayıtlarla (fixtures/cost; gerçek kayıt içeriği yok) hesap ve iş anahtarı kuralları.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compute, fmtTokens, jobKeyFor, readJsonl, scan, statusLine } from "../cost.mjs";

const FIX = fileURLToPath(new URL("./fixtures/cost", import.meta.url));
const worktrees = [{ path: "C:\\wt\\agent-d", branch: "feature/delta-is" }];
const res = compute(scan([FIX]), { since: "2026-11-05", worktrees });
const job = (k) => res.jobs.find((j) => j.key === k);
const comp = (k, c) => job(k)?.components.find((x) => x.component === c);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test("aynı requestId bir kez sayılır (son satır kazanır)", () => {
  const w = comp("alfa-is", "worker");
  assert.equal(w.requests, 2); // rA1 (iki satır) + rA2
  assert.equal(w.output, 200 + 1000);
  assert.equal(w.read, 30000);
});

test("5 dk ve 1 sa yazma ayrı fiyatlanır", () => {
  const w = comp("alfa-is", "worker");
  assert.equal(w.write5m, 2000);
  assert.equal(w.write1h, 3000);
  // opus: 100*4 + 2000*5 + 3000*8 + 10000*0.2 + 200*20 ; sonnet: 20000*0.1 + 1000*10 (µUSD)
  near(w.usd, (40400 + 12000) / 1e6);
});

test("bilinmeyen model maliyette '?' olur, çökme yok", () => {
  const t = job("gama-is").total;
  assert.equal(t.unknownModels, 1);
  assert.equal(t.requests, 2);
  near(t.usd, (1 * 4 + 1 * 20) / 1e6); // yalnız bilinen istek
  assert.match(statusLine(job("gama-is")), /≈\$0,0\+\?/);
});

test("bozuk satır atlanır", () => {
  const lines = readJsonl(`${FIX}/sess1/subagents/agent-a3.jsonl`);
  assert.equal(lines.length, 3); // istem + 2 asistan; bozuk satır yok
  assert.equal(readJsonl(`${FIX}/yok.jsonl`).length, 0);
});

test("iş anahtarı sırası (1)-(5)", () => {
  assert.deepEqual(jobKeyFor({ prompt: "İş: a-1\nfeature/x .git/agents/y/", meta: {} }), { key: "a-1", by: 1 });
  assert.deepEqual(jobKeyFor({ prompt: "feature/x C:\\r\\.git\\agents\\y-2\\brief.md", meta: {} }), { key: "y-2", by: 2 });
  assert.deepEqual(jobKeyFor({ prompt: "dal fix/z-3", meta: { worktreePath: "C:\\wt\\agent-d" }, worktrees }), { key: "z-3", by: 3 });
  assert.deepEqual(jobKeyFor({ prompt: "", meta: { worktreePath: "c:\\WT\\agent-d" }, worktrees }), { key: "delta-is", by: 4 });
  assert.deepEqual(jobKeyFor({ prompt: "", meta: { name: "gozlem" }, worktrees }), { key: "(denetim:gozlem)", by: 5 });
  // fixture üzerinde de aynı
  for (const k of ["alfa-is", "beta-is", "gama-is", "delta-is", "(denetim:gozlem)"]) assert.ok(job(k), k);
});

test("orkestratör satırı: anahtarın geçtiği istek işe ~ payı, diğerleri ayrı", () => {
  const o = comp("alfa-is", "orkestratör~");
  assert.equal(o.requests, 1);
  near(o.usd, 8040 / 1e6);
  const other = comp("(orkestratör)", "(orkestratör: işe atanmayan)");
  assert.equal(other.requests, 1);
  near(other.usd, 2640 / 1e6);
});

test("--since pencerenin dışındaki istek sayılmaz; gün toplamı bileşenlerin toplamı", () => {
  assert.equal(job("eski-is"), undefined);
  const sum = res.jobs.reduce((a, j) => a + j.total.usd, 0);
  near(res.day.usd, sum);
});

test("durum satırı biçimi", () => {
  const line = statusLine(job("alfa-is"));
  assert.equal(line, "maliyet: 6k yazma · 35k okuma · 1k çıktı · ≈$0,1 (orkestratör ~$0,0 dahil)");
  assert.equal(fmtTokens(15_300_000), "15,3M");
});
