// Görev tanımını diske yazar / okur. Orkestratörün bağlamı sıkıştırılsa ya da oturum kapansa da
// işin tanımı kaybolmasın (Beads'in hafif karşılığı: veritabanı yok, repo'ya girmez).
// Yer: <ortak git klasörü>/agents/<anahtar>/brief.md  (anahtar: dal adının son parçası)
//
//   node tools/agents/brief.mjs <ad|dal> < tanim.md     → yazar (stdin)
//   node tools/agents/brief.mjs <ad|dal> --file tanim.md → yazar (dosyadan)
//   node tools/agents/brief.mjs <ad|dal> --show          → yolu ve içeriği basar
// İlk "Görev: …" satırı status.mjs'de işin başlığı olarak görünür.
import fs from "node:fs";
import path from "node:path";
import { checkBrief } from "./brief-lint.mjs";
import { fail, parseArgs, taskDir } from "./lib.mjs";

const { flags, pos } = parseArgs(process.argv.slice(2));
if (!pos[0]) fail("Kullanım: node tools/agents/brief.mjs <ad|dal> [--file f.md | --show] (yoksa stdin)");
// Klasör yalnız kayıt anında açılır: --show ya da denetimden dönen tanım boş klasör bırakmasın.
const dir = taskDir(pos[0], { create: false });
const file = path.join(dir, "brief.md");

if (flags.show) {
  if (!fs.existsSync(file)) fail(`Görev tanımı yok: ${file}`);
  process.stdout.write(`${file}\n\n${fs.readFileSync(file, "utf8")}`);
  process.exit(0);
}

let text;
if (typeof flags.file === "string") text = fs.readFileSync(flags.file, "utf8");
else {
  text = "";
  for await (const chunk of process.stdin) text += chunk;
}
if (!text.trim()) fail("Boş görev tanımı.");
// Denetim (brief-lint.mjs): eksik bölüm, ölçülemeyen ya da belirsiz kabul ölçütü, arayüz işinde
// unutulan reduced-motion, hata düzeltmesinde hipotez / önce kırmızı / değişmeyen davranış.
// Worker'a gitmeden yakalanır; --force tek seferlik atlar (gerekçesini yazın). Uyarılar durdurmaz.
const { problems, warnings } = checkBrief(text);
if (warnings.length) process.stderr.write(`• ${warnings.length} uyarı:\n${warnings.map((w) => `  - ${w}`).join("\n")}\n`);
if (problems.length && !flags.force) {
  fail(`Görev tanımı kaydedilmedi, ${problems.length} eksik:\n${problems.map((p) => `  - ${p}`).join("\n")}\n(spec skill'i: .claude/skills/spec/SKILL.md; tek seferlik atlamak için --force)`);
}
if (problems.length) process.stderr.write(`• --force ile kaydedildi, ${problems.length} eksik var.\n`);
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(file, text.endsWith("\n") ? text : `${text}\n`);
process.stdout.write(`${file}\n`);
