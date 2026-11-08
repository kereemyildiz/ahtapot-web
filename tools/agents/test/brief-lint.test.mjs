import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { lintBrief, parseBrief } from "../brief-lint.mjs";

const good = `Görev: Saha ekranı reduced-motion'da takılmasın.
Dal adı: fix/saha
Kapsam: FieldService.tsx
Kapsam dışı: Normal mod değişmez.
Dokunulacak dosyalar: src/components/home/capability/FieldService.tsx
Kabul ölçütü:
- Reduced-motion'da 5 sn DOM değişimi 0.
- node tools/agents/verify.mjs tam.
Port: 3101
Kontrol listesi: worker.md standart listesi.
`;

describe("brief-lint", () => {
  test("eksiksiz tanım geçer", () => assert.deepEqual(lintBrief(good), []));
  test("çok satırlı bölüm okunur", () => assert.match(parseBrief(good)["Kabul ölçütü"], /verify\.mjs/));
  test("kabul ölçütü yoksa yakalar", () => {
    const p = lintBrief(good.replace(/Kabul ölçütü:[\s\S]*?Port:/, "Port:"));
    assert.ok(p.some((x) => x.includes("Kabul ölçütü")));
  });
  test("ölçülemeyen kabul ölçütü yakalanır", () => {
    const p = lintBrief(good.replace(/Kabul ölçütü:[\s\S]*?Port:/, "Kabul ölçütü: iyi çalışsın, verify.mjs\nPort:"));
    assert.ok(p.some((x) => x.includes("ölçülebilir değil")));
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
