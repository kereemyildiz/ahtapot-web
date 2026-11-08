---
name: spec
description: Kısa bir iş isteğini (tek cümle, hata bildirimi, "şunu yap") ölçülebilir kabul ölçütlü bir görev tanımına çevirir. Worker'a iş vermeden önce orkestratör kullanır; kullanıcı da düz bir oturumda kod yazdırmadan önce `/spec <istek>` ile çağırabilir. ahtapot-web için.
---

# Spec: istekten görev tanımına

Neden: 2026-11-08 deneyinde aynı hatayı tek cümleyle alan agent belirtiyi yamadı (her girişte yanlış
kare, dönüşte değişen içerik); ölçülebilir kabul ölçütü alan agent kök nedeni düzeltti. İkisi de
testlerden geçti. Fark görev tanımından çıktı. İyi bir tanım, en ucuz kalite artışıdır.

## Kaynaklar (değerlendirme 2026-11-08)
Temel kendi yöntemimiz (deneyden). Dışarıdan alınanlar ve alınmayanlar:
- **Anthropic best practices** (code.claude.com/docs/en/best-practices): "hatayı yeniden üreten
  başarısız test" → *önce kırmızı* (bileşen test altyapısı yok; geçici Playwright/agent-browser
  betiği); "kanıt iste" → worker raporunda önce/sonra ve madde madde ölçüm; incelemede "skip style"
  → reviewer önce kabul ölçütüne bakar. "'Düzeldi' neye benzer söyle" ve "kodu okuyup bulabiliyorsa
  sorma" zaten vardı.
- **Karpathy kılavuzu** (andrej-karpathy-skills): "önce yeniden üreten test" (yukarıdakiyle aynı);
  "her değişen satır isteğe bağlansın" → fark edilen ayrı hata Kapsam dışı'na adıyla, işe katılmaz.
  *Alınmadı:* "belirsizse dur, sor" (worker "makul varsayımla ilerle, raporla" der; yerine
  "Varsayım:" satırı), adım adım doğrulama planı (kabul ölçütü yetiyor).
- **GitHub Spec Kit:** en çok 3 açık soru ve öncelik sırası (kapsam > mevzuat/gizlilik > UX >
  teknik); Assumptions → "Varsayım:". *Alınmadı:* Given/When/Then, constitution → specify → plan →
  tasks zinciri (bu boyda işler için ağır).
- **Kiro:** hata üçlüsü (şu an / beklenen / değişmeyen). *Alınmadı:* EARS biçimi, üç ayrı dosya.
- **superpowers:** systematic-debugging'den "kök neden olmadan düzeltme yok" → kök neden hipotezi;
  brainstorming'in yaklaşım kıyası → "yamayı sına" adımı (4b). *Alınmadı:* her işe zorunlu kapı ve
  bölüm bölüm onay, TDD'li ayrıntılı plan.

## Yöntem
1. **Önce anla, sonra yaz.** İlgili kodu ve CLAUDE.md'nin ilgili bölümünü oku (yalnız gerekeni).
   Belirtiyle kök nedeni ayır: "kullanıcı ne görüyor" ile "neden oluyor" ayrı satırlar. Kök neden
   **hipotezdir**, öyle yaz ("Kök neden (hipotez): …"); worker doğrular ya da çürütür.
2. **Kararı kimin verdiğini ayır.** Kodu okuyarak bulunabilecek şeyi sorma; bul. Yalnız kullanıcıya
   ait kararlar için sor, seçenekleri ve önerinle birlikte. **En çok 3 soru**, öncelik sırası:
   kapsam > mevzuat/gizlilik > kullanıcı deneyimi > teknik. Fazlası için makul varsayım yap ve
   tanımda "Varsayım:" diye yaz. Soru yoksa sorma.
3. **Kabul ölçütünü gözlenebilir yaz.** Her madde, birinin bakıp "evet/hayır" diyebileceği bir şey:
   sayı, ölçüm, araç çıktısı, görülen metin. "Düzgün çalışsın", "iyi görünsün", "sorunsuz" yasak
   (brief-lint reddeder). 8 maddeyi geçiyorsa iş büyüktür; bölmeyi düşün.
4. **Olmaması gerekeni yaz.** "Kapsam dışı" iki şey taşır: yapılmayacaklar ve **değişmemesi
   gereken davranış** (ör. "normal mod değişmez"). Belirtiyi yamamak yetmez: ölçüt, kök neden
   düzelmeden geçilemeyecek biçimde olsun (ör. "ilk karede de doğru durum; ara kare yok" ya da
   "5 sn boyunca DOM değişimi 0").
   - **Hata düzeltmesinde üçlü** (Kiro): Bağlam'da *şu an* (belirti), Kabul ölçütü'nde *beklenen*,
     Kapsam dışı'nda *değişmeyen*.
   - **Önce kırmızı:** hata düzeltmesinde bir kabul maddesi, ölçümün eski kodda başarısız olduğunu
     gösterir ("eski kodda X, yenisinde Y"). Ölçüm geçici bir betikle yapılır (agent-browser ya da
     playwright-core, scratchpad'de; repo'ya girmez). Düzeltmeden önce kırmızı görülmeyen ölçüm
     hatayı yakaladığını kanıtlamaz.
   - **Yamayı sına (4b):** ölçüt yazıldıktan sonra sor: "Belirtiyi gizleyen ama kök nedeni
     bırakan bir yama bu ölçütten geçer mi?" Geçerse ölçütü sıkılaştır.
   - İş sırasında fark edilen **başka bir hata** bu işe katılmaz: Kapsam dışı'na adıyla yaz,
     ayrı iş olur.
5. **Kenar durumları** (işe uyanları seç): reduced-motion, 390 px mobil, açık/koyu tema, TR/EN,
   boş/eksik veri, tek öğe, hızlı tekrar (tıklama, kaydırma), sayfa açıkken ayar değişimi.
6. **Mevzuat ve proje kuralları:** metin işinde `.claude/rules/metin.md`; tıbbi iddia, sertifika,
   "geliştirme aşamasında" rozeti, simülasyon notu (CLAUDE.md "Mevzuat kısıtları").

## Çıktı şablonu (alan adları sabit; `brief-lint.mjs` bunlarla denetler)
```
Görev: <tek cümle: kullanıcının gördüğü sonuç>
Dal adı: feature/<ad> | fix/<ad>
Bağlam: <şu an: belirti; Kök neden (hipotez): …; ilgili CLAUDE.md kuralı; kullanıcı kararları;
        Varsayım: … (varsa)>
Kapsam: <yapılacaklar>
Kapsam dışı: <yapılmayacaklar; DEĞİŞMEMESİ gereken davranış ("… değişmez");
             fark edilen ayrı hatalar adıyla>
Dokunulacak dosyalar: <liste>
Kabul ölçütü:
- <beklenen: ne, nerede, hangi koşulda, beklenen değer>
- <olmaması gereken: ara kare yok, normal mod aynı, konsol hatası yok …>
- <yalnız fix/: Önce kırmızı: geçici betik eski kodda X ölçüyor, yenisinde Y>
- node tools/agents/verify.mjs (tam, duman testi dahil) geçiyor
Port: <30xx> (arayüz işiyse; açık sunucularla çakışmasın)
Kullanılacak skill'ler: <varsa>
Kontrol listesi: worker.md standart listesi (reduced-motion, 1440/390, iki tema, iki dil) + işe özel
```

`brief-lint.mjs` neyi reddeder: eksik bölüm; hiç ölçülebilir madde yok; belirsiz ifade; verify
şartı yok; arayüz işinde reduced-motion/standart liste yok; arayüz/metin işinde Port yok; `fix/`
dalında kök neden hipotezi, önce-kırmızı maddesi ya da değişmeyen davranış yok. Uyarır (durdurmaz):
tek tek ölçülemeyen maddeler, 8'den fazla madde.

## Sonra
- Orkestratör: tanımı scratchpad'e yaz, `node tools/agents/brief.mjs <ad> --file <dosya>` ile kaydet
  (brief-lint orada çalışır). Sorunları düzelt; `--force` yalnız gerekçeyle.
- Reviewer'a: "tanıma karşı incele; kabul ölçütleri ve değişmeyen davranış önce, stil ikincil."
- Düz oturumda kullanıcı: tanımı göster, onay al, sonra işi bu tanımla yap ve kabul ölçütlerini tek
  tek ölçerek bitir.
