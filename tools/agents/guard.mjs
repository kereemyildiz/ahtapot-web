// PreToolUse hook'u: "ana checkout'ta dosya düzenlenmez, dal değiştirilmez, commit atılmaz" kuralını
// metinden zorlamaya çevirir. Ayrıntı ve gerekçe: tools/agents/README.md → Hook'lar.
//
//   stdin: hook JSON'u { tool_name, tool_input, cwd }
//   exit 2 + stderr: engelle, mesaj modele gider. Başka her durumda exit 0.
//
// Bütün oturumları etkiler, hatalı bir hook herkesi kilitler. Bu yüzden kararsız kalınan her şey
// FAIL-OPEN: bozuk JSON, tanınmayan girdi, çözülemeyen yol ya da komut → engelleme yok.
// Amaç kazayı önlemek; bilerek dolanmak isteyene karşı (bash -c, alias, betik içinden git) değildir.
//
// Her araç çağrısında çalışır: git çalıştırmaz, yalnız node:fs + node:path, lib.mjs'yi import etmez.
// Acil çıkış: AHTAPOT_GUARD=off.
import fs from "node:fs";
import path from "node:path";

const WIN = process.platform === "win32";
const BLOCK = 2;

/** Yolu karşılaştırılabilir mutlak biçime getirir; göreli yol tabansızsa null. */
function canon(p, base) {
  if (typeof p !== "string" || !p) return null;
  let s = p.replace(/^\\\\\?\\/, "");
  if (WIN) s = s.replace(/^\/([a-zA-Z])(?:\/|$)/, "$1:/"); // Git Bash biçimi: /c/work → c:/work
  if (!base && !path.isAbsolute(s)) return null;
  const abs = path.resolve(base ?? "", s);
  return WIN ? abs.toLowerCase() : abs;
}

const inside = (p, dir) => p === dir || p.startsWith(dir + path.sep);

/** Ana checkout'un içinde mi? `.claude/worktrees/` (Claude'un yedek worktree konumu) sayılmaz. */
const isProtected = (p, root) => inside(p, root) && !inside(p, path.join(root, ".claude", "worktrees"));

/** `start`ın ait olduğu repo'nun ana checkout'u (git çalıştırmadan: `.git` klasör mü, worktree dosyası mı). */
function mainRootOf(start) {
  for (let dir = start; ; dir = path.dirname(dir)) {
    const marker = path.join(dir, ".git");
    let st = null;
    try {
      st = fs.statSync(marker);
    } catch {
      // bu seviyede yok: yukarı çık
    }
    if (st?.isDirectory()) return dir;
    if (st?.isFile()) {
      const gitdir = fs.readFileSync(marker, "utf8").match(/^gitdir:\s*(.+?)\s*$/m)?.[1];
      const m = canon(gitdir, dir)?.match(/^(.*)[\\/]\.git[\\/]worktrees[\\/][^\\/]+$/);
      return m ? m[1] : null; // submodule ya da tanınmayan biçim → koruma yok
    }
    if (path.dirname(dir) === dir) return null;
  }
}

// --- kabuk komutunu çözme ---------------------------------------------------------------------

/** Heredoc gövdelerini (bash) ve here-string'leri (PowerShell) atar: içlerindeki metin komut değildir. */
function stripLiteralBlocks(src, ps) {
  if (ps) return src.replace(/@'\r?\n[\s\S]*?\r?\n'@/g, "''").replace(/@"\r?\n[\s\S]*?\r?\n"@/g, "''");
  const out = [];
  let delim = null;
  for (const line of src.split(/\r?\n/)) {
    if (delim !== null) {
      if (line.trim() === delim) delim = null;
      continue;
    }
    out.push(line);
    delim = line.match(/(?<!<)<<-?\s*(['"]?)([A-Za-z_][\w.-]*)\1/)?.[2] ?? null;
  }
  return out.join("\n");
}

/** Komutu kelimelere ve ayırıcılara böler: [{ w }, { op: ";" | "(" | ")" }]. Kapanmayan tırnakta fırlatır. */
function lex(src, ps) {
  const items = [];
  let word = null;
  const flush = () => {
    if (word !== null) items.push({ w: word });
    word = null;
  };
  const add = (s) => (word = (word ?? "") + s);
  const escape = ps ? "`" : "\\";
  const n = src.length;
  for (let i = 0; i < n; ) {
    const c = src[i];
    if (c === "'") {
      const end = src.indexOf("'", i + 1);
      if (end < 0) throw new Error("kapanmayan tek tırnak");
      add(src.slice(i + 1, end));
      i = end + 1;
    } else if (c === '"') {
      let j = i + 1;
      let depth = 0;
      let text = "";
      for (; j < n; j++) {
        const d = src[j];
        if (d === escape && ['"', "\\", "`", "$"].includes(src[j + 1])) text += src[++j];
        else if (d === "$" && src[j + 1] === "(") (depth++, (text += d));
        else if (d === ")" && depth > 0) (depth--, (text += d));
        else if (d === '"' && depth === 0) break;
        else text += d;
      }
      if (j >= n) throw new Error("kapanmayan çift tırnak");
      add(text);
      i = j + 1;
    } else if (c === "$" && src[i + 1] === "(") {
      let j = i + 2;
      for (let depth = 1; j < n && depth > 0; j++) {
        if (src[j] === "(") depth++;
        else if (src[j] === ")") depth--;
      }
      add(src.slice(i, j));
      i = j;
    } else if (c === "`" && !ps) {
      const end = src.indexOf("`", i + 1);
      if (end < 0) throw new Error("kapanmayan ters tırnak");
      add(src.slice(i, end + 1));
      i = end + 1;
    } else if (c === "`" && ps) {
      if (src[i + 1] !== "\n") add(src[i + 1] ?? "");
      i += 2;
    } else if (c === "\\" && !ps && /[\s"';&|()\\]/.test(src[i + 1] ?? "")) {
      if (src[i + 1] !== "\n") add(src[i + 1]);
      i += 2;
    } else if (c === "#" && word === null) {
      const nl = src.indexOf("\n", i);
      i = nl < 0 ? n : nl;
    } else if (c === " " || c === "\t" || c === "\r") {
      flush();
      i++;
    } else if (c === "\n" || c === ";" || c === "&" || c === "|") {
      flush();
      items.push({ op: ";" });
      i++;
    } else if (c === "(" || c === ")") {
      flush();
      items.push({ op: c });
      i++;
    } else {
      add(c);
      i++;
    }
  }
  flush();
  return items;
}

const CD = new Set(["cd", "chdir", "pushd", "set-location", "sl", "push-location"]);
const POP = new Set(["popd", "pop-location"]);
const PREFIX = new Set(["{", "}", "then", "do", "else", "elif", "if", "while", "until", "!", "try", "finally", "command", "env", "time", "nice", "exec", "sudo"]);

const programName = (w) => w.replace(/\\/g, "/").split("/").pop().toLowerCase().replace(/\.exe$/, "");
const isDynamic = (v) => /^~|[$`%*]/.test(v);

/** Bir dizin sözcüğünü geçerli dizine göre çözer; değişken içeriyorsa bilinemez (null). */
function joinDir(dir, value) {
  if (value === undefined || isDynamic(value)) return null;
  return canon(value, dir);
}

/** `cd` sonrası dizin. `cd`, `cd -`, `cd $X` → bilinemez. */
function afterCd(dir, args) {
  const target = args.find((a) => !a.startsWith("-"));
  return target === undefined ? null : joinDir(dir, target);
}

/** git'in genel seçeneklerini atlar: alt komut, argümanları ve komutun çalışacağı dizin. */
function parseGit(words, startDir) {
  let dir = startDir;
  let i = 1;
  for (; i < words.length; i++) {
    const a = words[i];
    if (a === "-C") dir = joinDir(dir, words[++i]);
    else if (a === "-c" || a === "--namespace" || a === "--config-env" || a === "--attr-source" || a === "--super-prefix") i++;
    else {
      const m = a.match(/^--(git-dir|work-tree)(?:=(.*))?$/);
      if (m) {
        const target = joinDir(dir, m[2] ?? words[++i]);
        if (m[1] === "work-tree") dir = target;
        else dir = target && path.basename(target) === ".git" ? path.dirname(target) : null;
      } else if (!a.startsWith("-")) break;
    }
  }
  return { dir, sub: words[i], args: words.slice(i + 1) };
}

/** Bu git alt komutu dalı, geçmişi ya da çalışma ağacını değiştiriyor mu? Listede olmayan serbest. */
function mutates(sub, args) {
  if (args.includes("--help") || args.includes("-h")) return false;
  switch (sub) {
    case "commit":
    case "checkout":
    case "switch":
      return true;
    case "reset":
      return args.includes("--hard");
    case "rebase":
    case "merge":
    case "cherry-pick":
    case "revert":
      // --abort/--quit başarısız bir işlemden geri dönüştür; engellenirse ana checkout yarıda kalır.
      return !args.includes("--abort") && !args.includes("--quit");
    case "stash":
      return !["list", "show", "create"].includes(args[0]);
    case "clean":
      return !args.some((a) => a === "--dry-run" || /^-[a-zA-Z]*n[a-zA-Z]*$/.test(a));
    case "restore": {
      const has = (long, short) => args.some((a) => a === long || new RegExp(`^-[a-zA-Z]*${short}[a-zA-Z]*$`).test(a));
      return !has("--staged", "S") || has("--worktree", "W"); // yalnız --staged çalışma ağacına yazmaz
    }
    default:
      return false;
  }
}

/** Komut ana checkout'ta dal/geçmiş değiştiren bir git işlemi içeriyorsa alt komutun adını döner. */
function blockedGitOp(command, cwd, root, ps) {
  let dir = canon(cwd, null);
  const stack = [];
  let words = [];
  let found = null;

  const endStatement = () => {
    let w = words;
    words = [];
    while (w.length && (PREFIX.has(w[0].toLowerCase()) || /^[A-Za-z_]\w*=/.test(w[0]))) w = w.slice(1);
    if (!w.length || found) return;
    const name = programName(w[0]);
    if (CD.has(name)) dir = afterCd(dir, w.slice(1));
    else if (POP.has(name)) dir = null;
    else if (name === "git") {
      const g = parseGit(w, dir);
      if (g.dir && g.sub && isProtected(g.dir, root) && mutates(g.sub, g.args)) found = g.sub;
    }
  };

  for (const item of lex(stripLiteralBlocks(command, ps), ps)) {
    if (item.w !== undefined) {
      words.push(item.w);
      continue;
    }
    endStatement();
    if (item.op === "(") stack.push(dir);
    else if (item.op === ")" && stack.length) dir = stack.pop();
  }
  endStatement();
  return found;
}

// --- karar ----------------------------------------------------------------------------------------

const HOW_TO =
  "Ana checkout yalnız develop'u tutar; burada dosya düzenlenmez, dal değiştirilmez, commit atılmaz.\n" +
  "Yeni iş için worktree açın ve orada çalışın: node tools/agents/wt-new.mjs <ad>\n" +
  "Birleştirme için: node tools/agents/merge.mjs <ad>";

/** Engel mesajı ya da null (serbest). */
function decide(input) {
  const { tool_name: tool, tool_input: toolInput, cwd } = input;
  if (!toolInput || typeof toolInput !== "object") return null;

  const project = canon(process.env.CLAUDE_PROJECT_DIR || cwd, null);
  const root = project && mainRootOf(project);
  if (!root) return null;

  if (tool === "Edit" || tool === "Write" || tool === "NotebookEdit") {
    const target = canon(toolInput.file_path ?? toolInput.notebook_path, canon(cwd, null));
    if (target && isProtected(target, root)) {
      return `Ana checkout korumalı: bu dosya burada düzenlenemez (${toolInput.file_path ?? toolInput.notebook_path}).\n${HOW_TO}`;
    }
    return null;
  }
  if ((tool === "Bash" || tool === "PowerShell") && typeof toolInput.command === "string") {
    const op = blockedGitOp(toolInput.command, cwd, root, tool === "PowerShell");
    if (op) return `Ana checkout korumalı: "git ${op}" burada çalıştırılamaz.\n${HOW_TO}`;
  }
  return null;
}

async function main() {
  if (process.env.AHTAPOT_GUARD === "off") return;
  // stdin hiç kapanmazsa aracı bekletme.
  setTimeout(() => process.exit(0), 3000).unref();
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  const message = decide(JSON.parse(raw));
  if (message) {
    process.exitCode = BLOCK; // process.exit değil: Windows'ta pipe'a yazım asenkron, mesaj kesilmesin
    process.stderr.write(`${message}\n`);
  }
}

main().catch(() => {
  process.exitCode = 0; // fail-open
});
