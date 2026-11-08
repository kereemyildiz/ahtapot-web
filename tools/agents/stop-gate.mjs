// SubagentStop hook'u (matcher: worker): worker'ı commit edip doğrulamadan bitirtmez.
// Ayrıntı: tools/agents/README.md → Hook'lar.
//
//   exit 2 + stderr: durmayı bir kez engeller, mesaj worker'a gider. stop_hook_active true ise bir daha
//   engellemez, yani sonsuz döngü kuramaz. Başka her durumda (git hatası, bozuk girdi) exit 0.
//   Kapı yalnız worktree'de çalışır; hiç commit'i ve değişikliği olmayan worker'ı durdurmaz.
//   Acil çıkış: AHTAPOT_GUARD=off.
import path from "node:path";
import { BASE_BRANCH, git, isDirty, listWorktrees, mainRoot, readStdinJson, readVerify } from "./lib.mjs";

const same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

/** merge.mjs'nin kabul ettiği kayıtla aynı: bu SHA için build ve duman testi dahil geçmiş doğrulama. */
function hasFullVerify(record, tip) {
  if (!record || record.sha !== tip || !record.ok || !record.full) return false;
  const passed = (id) => record.steps?.some((s) => s.id === id && s.ok);
  return passed("build") && passed("smoke");
}

/** Worker'ın worktree'si. Girdideki cwd ana checkout'u gösteriyorsa Claude Code'un açtığı
 *  `agent-<agent_id>` worktree'sine bakılır; o da yoksa worker worktree'de değildir. */
function workerTree(input) {
  // Git Bash biçimi (/c/work/...) Windows'ta çalışma dizini olarak geçersiz; git hata verir ve kapı
  // sessizce açılırdı. guard.mjs'deki canon ile aynı dönüşüm.
  const cwd = process.platform === "win32" ? input.cwd.replace(/^\/([a-zA-Z])(?:\/|$)/, "$1:/") : input.cwd;
  const top = git(["rev-parse", "--show-toplevel"], { cwd });
  const root = mainRoot(top);
  if (!same(top, root)) return top;
  if (!input.agent_id) return null;
  return listWorktrees(root).find((w) => !w.main && path.basename(w.path) === `agent-${input.agent_id}`)?.path ?? null;
}

async function main() {
  if (process.env.AHTAPOT_GUARD === "off") return;
  const input = await readStdinJson();
  if (input.stop_hook_active === true || !input.cwd) return;

  const tree = workerTree(input);
  if (!tree) return;

  const dirty = isDirty(tree);
  const commits = Number(git(["rev-list", "--count", `${BASE_BRANCH}..HEAD`], { cwd: tree }));
  if (!dirty && commits === 0) return; // hiç iş yapmamış

  const problems = [];
  if (dirty) problems.push("commit edilmemiş değişiklik var");
  if (!hasFullVerify(readVerify(tree), git(["rev-parse", "HEAD"], { cwd: tree }))) {
    problems.push("dalın ucu için tam doğrulama kaydı yok");
  }
  if (!problems.length) return;

  process.exitCode = 2;
  process.stderr.write(
    `Durmadan önce: ${problems.join("; ")}. Commit edin ve node tools/agents/verify.mjs çalıştırın; ` +
      `işi bırakıyorsanız raporda "durdu" yazın.\n`,
  );
}

main().catch(() => {
  process.exitCode = 0; // fail-open
});
