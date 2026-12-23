// Görev tanımı denetimi: worker'a gitmeden önce tanımın eksiklerini bulur. brief.mjs kaydederken
// çağırır; tek başına da çalışır:  node tools/agents/brief-lint.mjs <dosya.md>
//
// Neden: deneyde (2026-11-08) aynı hatayı tek cümleyle alan agent belirtiyi yamadı, ölçülebilir
// kabul ölçütü alan agent kök nedeni düzeltti. Fark görev tanımından çıktı. Orkestratör bir iki
// tanımda reduced-motion'ı yazmayı unutmuştu; unutulan kontrol script'e taşındı.
//
// İki düzey: "sorun" kaydı durdurur, "uyarı" yalnız basılır. Ölçülebilirlik madde madde sezgiyle
// (kelime listesi) denetlenir; Türkçe fiillerde yanlış alarm verebileceği için uyarıdır. Belirsiz
// sözcük ("düzgün", "sorunsuz") ise kesin sorundur. Kurallar biçimi denetler, içeriğin doğruluğunu
// değil. Yanlış alarm verirse kuralı daraltın; --force tek seferlik atlar.

const SECTIONS = ["Görev", "Kapsam", "Kapsam dışı", "Dokunulacak dosyalar", "Kabul ölçütü"];
const MEASURABLE = /\d|ölç|say|görün|yok\b|kalmıyor|değişim|aynı|kayboluyor|seçili|okunur|geçmeli|geçiyor|başarısız|yakal|kapanıyor|açılıyor|çalışıyor|dönüyor|duruyor|sürüyor|boş\b|tekrar|eşit|içeriyor|yazıyor|basıyor|reddedil|engellen|göster|belir|kaybolmaz|yalnız|oynamıyor|oynuyor/u;
const VAGUE = /düzgün|iyi görün|doğru çalış|sorunsuz|güzel/u;
// Türkçe büyük harf: /i bayrağı "İ"yi "i"ye katlamaz ("DEĞİŞMEZ" kaçıyordu); karşılaştırma tr küçük harfle.
const has = (re, s) => re.test((s ?? "").toLocaleLowerCase("tr"));
const MAX_ITEMS = 8;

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

/** Kabul ölçütü maddeleri: "- " ile başlayan satırlar; yoksa tek satır ";" ile bölünür. */
export function acceptanceItems(kabul) {
  const lines = kabul.split("\n").map((l) => l.trim()).filter(Boolean);
  const bullets = lines.filter((l) => /^[-*•]\s/.test(l)).map((l) => l.replace(/^[-*•]\s+/, ""));
  const items = bullets.length ? bullets : lines.join(" ").split(/;\s*/);
  return items.map((s) => s.trim()).filter(Boolean);
}

// Ölçülebilirlik aranmayan maddeler: doğrulama şartı ve standart kontrol listesine gönderme.
const isProcedural = (item) => has(/verify\.mjs|kontrol listesi|ekran görüntü/u, item);

/** { problems, warnings } döner; problems boşsa tanım kaydedilebilir. */
export function checkBrief(text) {
  const b = parseBrief(text);
  const problems = [];
  const warnings = [];
  for (const s of SECTIONS) {
    if (!b[s]) problems.push(`"${s}:" bölümü yok ya da boş.`);
  }
  const kabul = b["Kabul ölçütü"] ?? "";
  if (kabul) {
    const items = acceptanceItems(kabul);
    const checks = items.filter((i) => !isProcedural(i));
    if (!checks.length) {
      problems.push('"Kabul ölçütü" yalnız doğrulama/kontrol listesinden ibaret: işe özgü, gözlenebilir en az bir madde yazın.');
    } else if (!checks.some((i) => has(MEASURABLE, i))) {
      problems.push('"Kabul ölçütü" ölçülebilir değil: neye bakınca bitti sayılacağı yazmalı (sayı, ölçüm, araç).');
    } else {
      for (const i of checks) {
        if (!has(MEASURABLE, i)) warnings.push(`Kabul maddesi ölçülebilir görünmüyor: "${i.slice(0, 80)}"`);
      }
    }
    for (const i of items) {
      const v = i.toLocaleLowerCase("tr").match(VAGUE);
      if (v) problems.push(`Kabul maddesinde belirsiz ifade ("${v[0]}"): "${i.slice(0, 80)}". Gözlenebilir değer yazın.`);
    }
    if (!/verify\.mjs/.test(kabul)) problems.push('"Kabul ölçütü" `node tools/agents/verify.mjs` (tam) şartını içermiyor.');
    if (items.length > MAX_ITEMS) warnings.push(`Kabul ölçütü ${items.length} madde (>${MAX_ITEMS}): iş fazla büyük olabilir, bölmeyi düşünün.`);
  }

  // Hata düzeltmesi: belirti yamanmasın. Kök neden hipotezi, düzeltmeden önce başarısız olduğu
  // gösterilen ölçüt ("önce kırmızı") ve değişmemesi gereken davranış yazılı olmalı.
  if (/^fix\//.test(b["Dal adı"] ?? "")) {
    if (!has(/kök neden|hipotez/u, b["Bağlam"])) {
      problems.push('Hata düzeltmesi ama "Bağlam"da kök neden hipotezi yok ("Kök neden (hipotez): …").');
    }
    if (!has(/eski kodda|düzeltmeden önce|önce\/sonra|önce kırmızı/u, kabul)) {
      problems.push('Hata düzeltmesi ama "Kabul ölçütü"nde önce-kırmızı maddesi yok (ölçüm eski kodda başarısız, yenisinde geçiyor).');
    }
    if (!has(/değişmez|aynı kal|sürer|korunur/u, b["Kapsam dışı"])) {
      problems.push('Hata düzeltmesi ama "Kapsam dışı"nda değişmemesi gereken davranış yok ("… değişmez").');
    }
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
  return { problems, warnings };
}

/** Yalnız durduran sorunlar (geriye uyumluluk). */
export function lintBrief(text) {
  return checkBrief(text).problems;
}

// Doğrudan çalıştırıldıysa (brief.mjs içe aktarınca çalışmaz).
if (process.argv[1]?.replace(/\\/g, "/").endsWith("/brief-lint.mjs")) {
  const fs = await import("node:fs");
  const f = process.argv[2];
  if (!f) {
    process.stderr.write("Kullanım: node tools/agents/brief-lint.mjs <dosya.md>\n");
    process.exit(1);
  }
  const { problems, warnings } = checkBrief(fs.readFileSync(f, "utf8"));
  if (warnings.length) process.stdout.write(`• ${warnings.length} uyarı:\n${warnings.map((w) => `  - ${w}`).join("\n")}\n`);
  if (problems.length) {
    process.stdout.write(`✗ Görev tanımında ${problems.length} eksik:\n${problems.map((p) => `  - ${p}`).join("\n")}\n`);
    process.exit(1);
  }
  process.stdout.write("✓ Görev tanımı denetimden geçti.\n");
}
