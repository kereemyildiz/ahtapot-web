import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { acceptanceItems, checkBrief, lintBrief, parseBrief } from "../brief-lint.mjs";

const good = `Görev: Saha ekranı reduced-motion'da takılmasın.
Dal adı: feature/saha
Kapsam: FieldService.tsx
Kapsam dışı: Normal mod değişmez.
Dokunulacak dosyalar: src/components/home/capability/FieldService.tsx
Kabul ölçütü:
- Reduced-motion'da 5 sn DOM değişimi 0.
- node tools/agents/verify.mjs tam.
Port: 3101
Kontrol listesi: worker.md standart listesi.
`;

const fix = `Görev: Saha ekranı reduced-motion'da "Kuruluyor"da takılmasın.
Dal adı: fix/saha
Bağlam: Belirti: kart "Kuruluyor"da kalıyor. Kök neden (hipotez): döngü reduced-motion'da hiç başlamıyor.
Kapsam: FieldService.tsx
Kapsam dışı: Normal mod DEĞİŞMEZ.
Dokunulacak dosyalar: src/components/home/capability/FieldService.tsx
Kabul ölçütü:
- Önce kırmızı: geçici betik eski kodda "Kuruluyor" buluyor, yenisinde "Kuruldu".
- Reduced-motion'da 5 sn DOM değişimi 0.
- node tools/agents/verify.mjs tam.
Port: 3101
Kontrol listesi: worker.md standart listesi.
`;

describe("brief-lint", () => {
  test("eksiksiz tanım geçer", () => assert.deepEqual(checkBrief(good), { problems: [], warnings: [] }));
  test("çok satırlı bölüm okunur", () => assert.match(parseBrief(good)["Kabul ölçütü"], /verify\.mjs/));
  test("kabul ölçütü yoksa yakalar", () => {
    const p = lintBrief(good.replace(/Kabul ölçütü:[\s\S]*?Port:/, "Port:"));
    assert.ok(p.some((x) => x.includes("Kabul ölçütü")));
  });
  test("ölçülemeyen kabul ölçütü yakalanır", () => {
    const p = lintBrief(good.replace(/Kabul ölçütü:[\s\S]*?Port:/, "Kabul ölçütü: kart hızlı açılsın; verify.mjs\nPort:"));
    assert.ok(p.some((x) => x.includes("ölçülebilir değil")));
  });
  test("yalnız verify ve kontrol listesi olan kabul ölçütü yakalanır", () => {
    const p = lintBrief(good.replace(/Kabul ölçütü:[\s\S]*?Port:/, "Kabul ölçütü:\n- Standart kontrol listesi.\n- node tools/agents/verify.mjs tam.\nPort:"));
    assert.ok(p.some((x) => x.includes("yalnız doğrulama")));
  });
  test("belirsiz ifade, sayı olsa da sorun", () => {
    const p = lintBrief(good.replace("- Reduced-motion'da 5 sn DOM değişimi 0.", "- Reduced-motion'da 5 sn DOM değişimi 0.\n- Kart düzgün görünüyor."));
    assert.ok(p.some((x) => x.includes("belirsiz ifade")));
  });
  test("ölçülemeyen tek madde uyarı verir, durdurmaz", () => {
    const r = checkBrief(good.replace("- Reduced-motion'da 5 sn DOM değişimi 0.", "- Reduced-motion'da 5 sn DOM değişimi 0.\n- EN metni bağımsız ve tutarlı."));
    assert.deepEqual(r.problems, []);
    assert.equal(r.warnings.length, 1);
  });
  test("8'den fazla madde uyarı verir", () => {
    const many = Array.from({ length: 9 }, (_, i) => `- Ölçüm ${i} geçiyor.`).join("\n");
    const r = checkBrief(good.replace("- Reduced-motion'da 5 sn DOM değişimi 0.", many));
    assert.deepEqual(r.problems, []);
    assert.ok(r.warnings.some((w) => w.includes("10 madde")));
  });
  test("tek satırlı kabul ölçütü ; ile maddelere bölünür", () => {
    assert.deepEqual(acceptanceItems("a 1; b 2; verify.mjs tam"), ["a 1", "b 2", "verify.mjs tam"]);
  });
  test("verify şartı yoksa yakalar", () => {
    const p = lintBrief(good.replace("- node tools/agents/verify.mjs tam.", ""));
    assert.ok(p.some((x) => x.includes("verify.mjs")));
  });
  test("arayüz işinde reduced-motion unutulursa yakalar", () => {
    const t = good.replace("Reduced-motion'da 5 sn DOM değişimi 0.", "Kart 5 sn sonra duruyor.").replace("Kontrol listesi: worker.md standart listesi.", "");
    assert.ok(lintBrief(t).some((x) => x.includes("reduced-motion")));
  });
  test("arayüz işinde port yoksa yakalar", () => {
    assert.ok(lintBrief(good.replace("Port: 3101\n", "")).some((x) => x.includes("Port")));
  });
  test("araç işinde port ve reduced-motion istenmez", () => {
    const tool = `Görev: Script.\nKapsam: x\nKapsam dışı: y\nDokunulacak dosyalar: tools/agents/x.mjs\nKabul ölçütü: 3 test geçiyor; node tools/agents/verify.mjs tam.\n`;
    assert.deepEqual(lintBrief(tool), []);
  });
  test("eksik bölümleri tek tek listeler", () => {
    assert.equal(lintBrief("Görev: x\n").length >= 4, true);
  });
});

describe("brief-lint: hata düzeltmesi (fix/)", () => {
  test("hipotez, önce kırmızı ve değişmeyen davranış varsa geçer (büyük harf DEĞİŞMEZ dahil)", () => {
    assert.deepEqual(lintBrief(fix), []);
  });
  test("kök neden hipotezi yoksa yakalar", () => {
    const p = lintBrief(fix.replace(" Kök neden (hipotez): döngü reduced-motion'da hiç başlamıyor.", ""));
    assert.ok(p.some((x) => x.includes("kök neden")));
  });
  test("önce kırmızı maddesi yoksa yakalar", () => {
    const p = lintBrief(fix.replace(/- Önce kırmızı:[^\n]*\n/, ""));
    assert.ok(p.some((x) => x.includes("önce-kırmızı")));
  });
  test("değişmeyen davranış yoksa yakalar", () => {
    const p = lintBrief(fix.replace("Kapsam dışı: Normal mod DEĞİŞMEZ.", "Kapsam dışı: Diğer ekranlar."));
    assert.ok(p.some((x) => x.includes("değişmemesi")));
  });
  test("feature/ dalında bu üçü istenmez", () => {
    assert.deepEqual(lintBrief(good), []);
  });
});
