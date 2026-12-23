// guard.mjs'yi gerçek bir süreç olarak, hook'un aldığı girdiyle çalıştırır.
// Depo düzeni git'siz taklit edilir: guard `.git` klasörü/dosyasına bakar, git çalıştırmaz.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const GUARD = fileURLToPath(new URL("../guard.mjs", import.meta.url));
const WIN = process.platform === "win32";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "ahtapot-guard-"));
const MAIN = path.join(TMP, "ahtapot-web");
const WT = path.join(TMP, "ahtapot-web.worktrees", "is-1");
const NESTED = path.join(MAIN, ".claude", "worktrees", "yedek");
const OTHER = path.join(TMP, "baska-klasor");
fs.mkdirSync(path.join(MAIN, ".git", "worktrees", "is-1"), { recursive: true });
fs.mkdirSync(WT, { recursive: true });
fs.mkdirSync(NESTED, { recursive: true });
fs.mkdirSync(OTHER, { recursive: true });
fs.writeFileSync(path.join(WT, ".git"), `gitdir: ${path.join(MAIN, ".git", "worktrees", "is-1")}\n`);
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

function guard(stdin, env = {}) {
  const { AHTAPOT_GUARD: _ignored, ...base } = process.env;
  return spawnSync(process.execPath, [GUARD], {
    input: stdin,
    encoding: "utf8",
    env: { ...base, CLAUDE_PROJECT_DIR: MAIN, ...env },
  });
}
const call = (tool, toolInput, cwd = MAIN, env) => guard(JSON.stringify({ tool_name: tool, tool_input: toolInput, cwd }), env);
const edit = (file, cwd) => call("Edit", { file_path: file }, cwd);
const bash = (command, cwd) => call("Bash", { command }, cwd);
const ps = (command, cwd) => call("PowerShell", { command }, cwd);

const msys = (p) => p.replace(/^([A-Za-z]):\\/, (_, d) => `/${d.toLowerCase()}/`).replace(/\\/g, "/");
const inMain = (...p) => path.join(MAIN, ...p);
const q = (p) => JSON.stringify(p);

const BLOCK = 2;
const ALLOW = 0;

describe("guard: dosya araçları", () => {
  const cases = [
    ["ana checkout'ta Edit", () => edit(inMain("src", "a.ts")), BLOCK],
    ["ana checkout kökünde Write", () => call("Write", { file_path: inMain("x.md") }), BLOCK],
    ["ana checkout'ta NotebookEdit", () => call("NotebookEdit", { notebook_path: inMain("n.ipynb") }), BLOCK],
    ["ana checkout'ta .claude ayarı", () => edit(inMain(".claude", "settings.json")), BLOCK],
    ["göreli yol, cwd ana checkout", () => edit("src/a.ts", MAIN), BLOCK],
    ["göreli yol, cwd worktree", () => edit("src/a.ts", WT), ALLOW],
    ["worktree'den ../ ile ana checkout'a", () => edit("../../ahtapot-web/src/a.ts", WT), BLOCK],
    ["worktree içi mutlak yol", () => edit(path.join(WT, "src", "a.ts")), ALLOW],
    ["istisna: .claude/worktrees", () => edit(path.join(NESTED, "a.ts")), ALLOW],
    ["repo dışı yol", () => edit(path.join(OTHER, "a.ts")), ALLOW],
    ["adı aynı önekle başlayan kardeş klasör", () => edit(`${MAIN}2${path.sep}a.ts`), ALLOW],
    ["worktree cwd'den ana checkout'a mutlak yol", () => edit(inMain("a.ts"), WT), BLOCK],
  ];
  for (const [name, run, code] of cases) test(name, () => assert.equal(run().status, code));

  const windows = [
    ["büyük harfli yol", () => edit(inMain("a.ts").toUpperCase()), BLOCK],
    ["küçük harfli yol", () => edit(inMain("a.ts").toLowerCase()), BLOCK],
    ["eğik çizgili yol", () => edit(inMain("a.ts").replace(/\\/g, "/")), BLOCK],
    ["Git Bash biçimi", () => edit(msys(inMain("a.ts"))), BLOCK],
    ["uzun yol öneki", () => edit(`\\\\?\\${inMain("a.ts")}`), BLOCK],
    ["worktree yolu büyük harfle", () => edit(path.join(WT, "a.ts").toUpperCase()), ALLOW],
  ];
  for (const [name, run, code] of windows) test(`Windows: ${name}`, { skip: !WIN }, () => assert.equal(run().status, code));
});

describe("guard: git komutları", () => {
  const blocked = [
    "git commit -m x",
    "git checkout develop",
    "git switch -c yeni",
    "git reset --hard HEAD~1",
    "git rebase develop",
    "git merge feature/x",
    "git cherry-pick abc123",
    "git revert abc123",
    "git stash",
    "git stash push -u",
    "git stash pop",
    "git stash apply",
    "git stash drop",
    "git clean -fd",
    "git restore src/a.ts",
    "git restore --staged --worktree src/a.ts",
    "git restore -SW src/a.ts",
    "git --no-pager commit -m x",
    'git -c user.name=x commit -m "ileti"',
    "GIT_AUTHOR_NAME=x git commit -m y",
    "git status; git commit -m x",
    "git status && git commit -m x",
    "git status\ngit commit -m x",
    "git add . && git commit -m x | cat",
    "(git commit -m x)",
  ];
  for (const command of blocked) test(`ana checkout, engellenir: ${JSON.stringify(command)}`, () => assert.equal(bash(command).status, BLOCK));

  const allowed = [
    "git status",
    "git log --oneline -5",
    "git diff HEAD~1",
    "git show HEAD",
    "git branch --list",
    "git fetch origin",
    "git rev-parse HEAD",
    "git worktree list --porcelain",
    "git merge-base develop feature/x",
    "git merge-tree --write-tree develop feature/x",
    "git push origin develop",
    "git stash list",
    "git stash show",
    "git clean -n",
    "git clean -nd",
    "git restore --staged src/a.ts",
    "git reset",
    "git reset HEAD src/a.ts",
    "git merge --abort",
    "git rebase --abort",
    "git commit --help",
    "git status && git log --oneline",
    "node tools/agents/merge.mjs feature/x --yes",
    "node tools/agents/verify.mjs; git status",
    "pnpm run lint",
    'echo "git commit -m x"',
    "echo git commit -m x",
    "# git commit -m x\ngit status",
    "cat <<'EOF' > /dev/null\ngit reset --hard\ngit commit -m x\nEOF\n",
  ];
  for (const command of allowed) test(`ana checkout, serbest: ${JSON.stringify(command)}`, () => assert.equal(bash(command).status, ALLOW));

  test("worktree'de commit ve rebase serbest", () => {
    assert.equal(bash("git add -A && git commit -m x && git rebase develop", WT).status, ALLOW);
  });
  test("worktree'den git -C <ana checkout> commit engellenir", () => {
    assert.equal(bash(`git -C ${q(MAIN)} commit -m x`, WT).status, BLOCK);
  });
  test("ana checkout'tan git -C <worktree> commit serbest", () => {
    assert.equal(bash(`git -C ${q(WT)} commit -m x`, MAIN).status, ALLOW);
  });
  test("git -C <ana checkout> status serbest", () => {
    assert.equal(bash(`git -C ${q(MAIN)} status`, WT).status, ALLOW);
  });
  test("--work-tree ve --git-dir ana checkout'u gösterirse engellenir", () => {
    assert.equal(bash(`git --work-tree=${q(MAIN)} commit -m x`, WT).status, BLOCK);
    assert.equal(bash(`git --git-dir ${q(path.join(MAIN, ".git"))} commit -m x`, WT).status, BLOCK);
  });
  test("cd ile worktree'ye geçip commit serbest", () => {
    assert.equal(bash(`cd ${q(WT)} && git commit -m x`, MAIN).status, ALLOW);
  });
  test("cd ile ana checkout'a geçip commit engellenir", () => {
    assert.equal(bash(`cd ${q(MAIN)} && git commit -m x`, WT).status, BLOCK);
  });
  test("alt kabuktaki cd dışarı taşmaz", () => {
    assert.equal(bash(`(cd ${q(WT)} && git status); git commit -m x`, MAIN).status, BLOCK);
  });
  test("değişkenli cd bilinemez: engellenmez", () => {
    assert.equal(bash('cd "$HEDEF" && git commit -m x', MAIN).status, ALLOW);
  });
  test("cwd'nin ana checkout alt klasörü olması da korunur", () => {
    assert.equal(bash("git commit -m x", inMain("src")).status, BLOCK);
  });
  test("istisna klasöründe commit serbest", () => {
    assert.equal(bash("git commit -m x", NESTED).status, ALLOW);
  });
  test("commit iletisinde heredoc ve kesme işareti", () => {
    const command = `git commit -m "$(cat <<'EOF'\ndon't git reset --hard\nEOF\n)"`;
    assert.equal(bash(command, WT).status, ALLOW);
    assert.equal(bash(command, MAIN).status, BLOCK);
  });

  test("PowerShell: çağrı işleci ve .exe yolu engellenir", () => {
    assert.equal(ps('& "C:\\Program Files\\Git\\cmd\\git.exe" commit -m x').status, BLOCK);
  });
  test("PowerShell: Set-Location ile worktree'ye geçiş serbest", () => {
    assert.equal(ps(`Set-Location ${q(WT)}; git commit -m x`, MAIN).status, ALLOW);
  });
  test("PowerShell: here-string içindeki metin komut değildir", () => {
    assert.equal(ps("node x.mjs @'\ngit commit -m x\n'@").status, ALLOW);
    assert.equal(ps("git status; git commit -m @'\nileti\n'@").status, BLOCK);
  });
  test("Git Bash biçiminde git -C", { skip: !WIN }, () => {
    assert.equal(bash(`git -C ${msys(MAIN)} commit -m x`, WT).status, BLOCK);
  });
  test("8.3 kısa adlı yol (~ içerir) değişken sayılmaz", { skip: !WIN }, () => {
    const short = path.join(MAIN, "ALIKER~1");
    assert.equal(bash(`git -C ${q(short)} commit -m x`, WT).status, BLOCK);
  });
});

describe("guard: fail-open ve acil çıkış", () => {
  test("bozuk JSON", () => assert.equal(guard("{ bu json değil").status, ALLOW));
  test("boş stdin", () => assert.equal(guard("").status, ALLOW));
  test("beklenmedik tip", () => assert.equal(guard("[1,2,3]").status, ALLOW));
  test("tool_input yok", () => assert.equal(guard(JSON.stringify({ tool_name: "Edit", cwd: MAIN })).status, ALLOW));
  test("file_path sayı", () => assert.equal(edit(42).status, ALLOW));
  test("command sayı", () => assert.equal(bash(42).status, ALLOW));
  test("başka araç", () => assert.equal(call("Read", { file_path: inMain("a.ts") }).status, ALLOW));
  test("kapanmayan tırnak", () => assert.equal(bash('git commit -m "yarım').status, ALLOW));
  test("proje repo değil", () => assert.equal(call("Edit", { file_path: path.join(OTHER, "a") }, OTHER, { CLAUDE_PROJECT_DIR: OTHER }).status, ALLOW));
  test("AHTAPOT_GUARD=off", () => {
    assert.equal(call("Edit", { file_path: inMain("a.ts") }, MAIN, { AHTAPOT_GUARD: "off" }).status, ALLOW);
    assert.equal(call("Bash", { command: "git commit -m x" }, MAIN, { AHTAPOT_GUARD: "off" }).status, ALLOW);
  });
});

describe("guard: ana checkout'u bulma ve mesaj", () => {
  test("CLAUDE_PROJECT_DIR worktree'yi gösterse de ana checkout korunur", () => {
    assert.equal(call("Edit", { file_path: inMain("a.ts") }, WT, { CLAUDE_PROJECT_DIR: WT }).status, BLOCK);
  });
  test("CLAUDE_PROJECT_DIR yoksa cwd'den bulunur", () => {
    assert.equal(call("Edit", { file_path: inMain("a.ts") }, MAIN, { CLAUDE_PROJECT_DIR: "" }).status, BLOCK);
  });
  test("mesaj Türkçe ve yol gösterici", () => {
    const res = edit(inMain("a.ts"));
    assert.match(res.stderr, /korumalı/);
    assert.match(res.stderr, /node tools\/agents\/wt-new\.mjs <ad>/);
    assert.match(res.stderr, /node tools\/agents\/merge\.mjs <ad>/);
  });
  test("serbest çağrıda çıktı yok", () => {
    const res = bash("git status");
    assert.equal(res.stdout, "");
    assert.equal(res.stderr, "");
  });
});
