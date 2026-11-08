// stop-gate.mjs ve notify.mjs: gerçek süreçle, stop-gate için geçici gerçek git deposuyla.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const GATE = fileURLToPath(new URL("../stop-gate.mjs", import.meta.url));
const NOTIFY = fileURLToPath(new URL("../notify.mjs", import.meta.url));

// verify.mjs bir git işleminin içinden çalıştırılırsa GIT_DIR gibi değişkenler sahte depoyu bozmasın.
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_") && k !== "AHTAPOT_GUARD"));

let tmp, main, wt;
const git = (cwd, ...args) =>
  execFileSync("git", ["-c", "user.name=test", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], {
    cwd,
    encoding: "utf8",
    env: cleanEnv,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

const gate = (input, env = {}) => spawnSync(process.execPath, [GATE], { input: typeof input === "string" ? input : JSON.stringify(input), encoding: "utf8", env: { ...cleanEnv, ...env } });
const stop = (cwd, extra = {}) => gate({ hook_event_name: "SubagentStop", stop_hook_active: false, cwd, ...extra });

const commit = (dir, name) => {
  fs.writeFileSync(path.join(dir, name), "x\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-m", name);
};
const writeVerify = (dir, patch = {}) => {
  const record = {
    sha: git(dir, "rev-parse", "HEAD"),
    ok: true,
    full: true,
    steps: [
      { id: "build", ok: true },
      { id: "smoke", ok: true },
    ],
    ...patch,
  };
  fs.writeFileSync(path.join(path.resolve(dir, git(dir, "rev-parse", "--git-dir")), "agents-verify.json"), JSON.stringify(record));
};

before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ahtapot-gate-"));
  main = path.join(tmp, "repo");
  fs.mkdirSync(main);
  git(main, "init", "-q", "-b", "develop");
  commit(main, "ilk.txt");
});
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

let counter = 0;
beforeEach(() => {
  wt = path.join(tmp, `is-${++counter}`);
  git(main, "worktree", "add", "-q", "-b", `feature/is-${counter}`, wt, "develop");
});

describe("stop-gate", () => {
  test("hiç iş yapmamış worker engellenmez", () => {
    assert.equal(stop(wt).status, 0);
  });
  test("commit'siz ama değişiklikli worker engellenir", () => {
    fs.writeFileSync(path.join(wt, "yeni.txt"), "x\n");
    const res = stop(wt);
    assert.equal(res.status, 2);
    assert.match(res.stderr, /commit edilmemiş/);
    assert.match(res.stderr, /verify\.mjs/);
    assert.match(res.stderr, /durdu/);
  });
  test("commit var, doğrulama yok → engellenir", () => {
    commit(wt, "a.txt");
    const res = stop(wt);
    assert.equal(res.status, 2);
    assert.match(res.stderr, /tam doğrulama kaydı yok/);
  });
  test("Git Bash biçimli cwd (/c/...) de engellenir", { skip: process.platform !== "win32" }, () => {
    commit(wt, "a.txt");
    const bash = wt.replace(/\\/g, "/").replace(/^([a-zA-Z]):/, (_, d) => `/${d.toLowerCase()}`);
    const res = stop(bash);
    assert.equal(res.status, 2);
    assert.match(res.stderr, /tam doğrulama kaydı yok/);
  });
  test("stop_hook_active true → hep geçer", () => {
    commit(wt, "a.txt");
    fs.writeFileSync(path.join(wt, "kirli.txt"), "x\n");
    assert.equal(stop(wt, { stop_hook_active: true }).status, 0);
  });
  test("tam doğrulama + temiz → geçer", () => {
    commit(wt, "a.txt");
    writeVerify(wt);
    assert.equal(stop(wt).status, 0);
  });
  test("doğrulama eski SHA için → engellenir", () => {
    commit(wt, "a.txt");
    writeVerify(wt);
    commit(wt, "b.txt");
    assert.equal(stop(wt).status, 2);
  });
  test("--quick / --no-smoke kaydı sayılmaz", () => {
    commit(wt, "a.txt");
    writeVerify(wt, { full: false, steps: [{ id: "build", ok: true }] });
    assert.equal(stop(wt).status, 2);
  });
  test("başarısız doğrulama sayılmaz", () => {
    commit(wt, "a.txt");
    writeVerify(wt, { ok: false });
    assert.equal(stop(wt).status, 2);
  });
  test("doğrulama sonrası kirlenmiş → engellenir", () => {
    commit(wt, "a.txt");
    writeVerify(wt);
    fs.writeFileSync(path.join(wt, "kirli.txt"), "x\n");
    assert.equal(stop(wt).status, 2);
  });
  test("ana checkout'ta çalışan worker engellenmez", () => {
    fs.writeFileSync(path.join(main, "kirli.txt"), "x\n");
    try {
      assert.equal(stop(main).status, 0);
    } finally {
      fs.rmSync(path.join(main, "kirli.txt"));
    }
  });
  test("cwd ana checkout olsa da agent-<id> worktree'si denetlenir", () => {
    const named = path.join(tmp, "agent-abc123");
    git(main, "worktree", "add", "-q", "-b", "feature/abc123", named, "develop");
    commit(named, "a.txt");
    assert.equal(stop(main, { agent_id: "abc123" }).status, 2);
    assert.equal(stop(main, { agent_id: "baskasi" }).status, 0);
    git(main, "worktree", "remove", "--force", named);
  });
  test("worktree alt klasöründen de çalışır", () => {
    commit(wt, "a.txt");
    fs.mkdirSync(path.join(wt, "alt"));
    assert.equal(stop(path.join(wt, "alt")).status, 2);
  });
  test("AHTAPOT_GUARD=off → geçer", () => {
    commit(wt, "a.txt");
    assert.equal(gate({ stop_hook_active: false, cwd: wt }, { AHTAPOT_GUARD: "off" }).status, 0);
  });
  test("fail-open: bozuk JSON, boş girdi, cwd yok, repo dışı cwd, olmayan cwd", () => {
    assert.equal(gate("{ bozuk").status, 0);
    assert.equal(gate("").status, 0);
    assert.equal(gate({ stop_hook_active: false }).status, 0);
    assert.equal(stop(os.tmpdir()).status, 0);
    assert.equal(stop(path.join(tmp, "olmayan-klasor")).status, 0);
  });
});

describe("notify", () => {
  // Bildirim göstermeyen girdiler; gerçek bildirim elle denendi (README).
  const run = (input) => spawnSync(process.execPath, [NOTIFY], { input, encoding: "utf8", timeout: 5000 });
  test("bozuk JSON → exit 0", () => assert.equal(run("{ bozuk").status, 0));
  test("boş girdi → exit 0", () => assert.equal(run("").status, 0));
  test("mesaj yok → exit 0", () => assert.equal(run(JSON.stringify({ title: "x" })).status, 0));
});
