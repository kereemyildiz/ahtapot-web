// Görev tanımı denetimi: worker'a gitmeden önce tanımın eksiklerini bulur. brief.mjs kaydederken
// çağırır; tek başına da çalışır:  node tools/agents/brief-lint.mjs <dosya.md>
//
// Neden: deneyde (2026-11-08) aynı hatayı tek cümleyle alan agent belirtiyi yamadı, ölçülebilir
// kabul ölçütü alan agent kök nedeni düzeltti. Fark görev tanımından çıktı. Orkestratör bir iki
// tanımda reduced-motion'ı yazmayı unutmuştu; unutulan kontrol script'e taşındı.
//
// Kurallar kasıtlı olarak az ve kaba: biçimi denetler, içeriğin doğruluğunu değil. Yanlış alarm
// verirse kuralı daraltın; --force tek seferlik atlar.

const SECTIONS = ["Görev", "Kapsam", "Kapsam dışı", "Dokunulacak dosyalar", "Kabul ölçütü"];

/** "Başlık: değer" bölümlerini ayıklar; değer bir sonraki başlığa kadar sürer. */
export function parseBrief(text) {
  // Uzun ad önce ("Kapsam dışı" "Kapsam"dan önce); başlıkta açıklama olabilir: "Kapsam (src/...):".
  const names = ["Kapsam dışı", "Dokunulacak dosyalar", "Kabul ölçütü", "Kullanılacak skill'ler", "Kontrol listesi", "Dal adı", "Bağlam", "Kapsam", "Görev", "Port"];
  const head = new RegExp(`^(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?: \\([^)\\n]*\\))?:`);
  const out = {};
  let cur = null;
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const m = line.match(head);
    if (m && line.startsWith(m[0])) {
      cur = m[1];
      out[cur] = line.slice(m[0].length).trim();
    } else if (cur) out[cur] += `\n${line}`;
  }
  for (const k of Object.keys(out)) out[k] = out[k].trim();
  return out;
}

/** Sorun listesi döner (boş = geçti). */
export function lintBrief(text) {
  const b = parseBrief(text);
  const problems = [];
  for (const s of SECTIONS) {
    if (!b[s]) problems.push(`"${s}:" bölümü yok ya da boş.`);
  }
  const kabul = b["Kabul ölçütü"] ?? "";
  if (kabul) {
    // Gözlenebilir bir şey söylemeli: sayı, araç adı ya da ölçme fiili.
    // verify.mjs şartı ayrıca denetlenir; ölçülebilirlik için sayılmaz.
    if (!/\d|ölç|say|görün|yok\b|kalmıyor|değişim|aynı|kayboluyor|seçili|okunur|geçmeli|geçiyor|başarısız|yakal|kapanıyor|açılıyor|çalışıyor|dönüyor|boş\b/i.test(kabul.replace(/verify\.mjs[^\n]*/g, ""))) {
      problems.push('"Kabul ölçütü" ölçülebilir değil: neye bakınca bitti sayılacağı yazmalı (sayı, ölçüm, araç).');
    }
    if (!/verify\.mjs/.test(kabul)) problems.push('"Kabul ölçütü" `node tools/agents/verify.mjs` (tam) şartını içermiyor.');
  }
  const files = b["Dokunulacak dosyalar"] ?? "";
  // Bileşen/stil değişikliği hareketi ve yerleşimi etkiler; yalnız metin (content/*.json) etkilemez,
  // ama tarayıcıda bakılacağı için port ister.
  const ui = /src\/(components|app)|\.tsx|\.css/.test(files);
  const copy = /content\/(tr|en)\.json/.test(files);
  if (ui) {
    const all = `${kabul}\n${b["Kontrol listesi"] ?? ""}`;
    if (!/reduced|hareketi azalt|standart liste|standart kontrol/i.test(all)) {
      problems.push("Arayüz işi ama hareketi azalt (reduced-motion) ölçümü ya da worker.md standart kontrol listesi yazılmamış.");
    }
  }
  if ((ui || copy) && !b["Port"]) problems.push('Arayüz/metin işi ama "Port:" yok (açık sunucularla çakışmasın).');
  return problems;
}

// Doğrudan çalıştırıldıysa (brief.mjs içe aktarınca çalışmaz).
if (process.argv[1]?.replace(/\\/g, "/").endsWith("/brief-lint.mjs")) {
  const fs = await import("node:fs");
  const f = process.argv[2];
  if (!f) {
    process.stderr.write("Kullanım: node tools/agents/brief-lint.mjs <dosya.md>\n");
    process.exit(1);
  }
  const problems = lintBrief(fs.readFileSync(f, "utf8"));
  if (problems.length) {
    process.stdout.write(`✗ Görev tanımında ${problems.length} eksik:\n${problems.map((p) => `  - ${p}`).join("\n")}\n`);
    process.exit(1);
  }
  process.stdout.write("✓ Görev tanımı denetimden geçti.\n");
}
