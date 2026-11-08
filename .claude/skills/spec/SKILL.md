---
name: spec
description: Kısa bir iş isteğini (tek cümle, hata bildirimi, "şunu yap") ölçülebilir kabul ölçütlü bir görev tanımına çevirir. Worker'a iş vermeden önce orkestratör kullanır; kullanıcı da düz bir oturumda kod yazdırmadan önce `/spec <istek>` ile çağırabilir. ahtapot-web için.
---

# Spec: istekten görev tanımına

Neden: 2026-11-08 deneyinde aynı hatayı tek cümleyle alan agent belirtiyi yamadı (her girişte yanlış
kare, dönüşte değişen içerik); ölçülebilir kabul ölçütü alan agent kök nedeni düzeltti. İkisi de
testlerden geçti. Fark görev tanımından çıktı. İyi bir tanım, en ucuz kalite artışıdır.

## Yöntem
1. **Önce anla, sonra yaz.** İlgili kodu ve CLAUDE.md'nin ilgili bölümünü oku (yalnız gerekeni).
   Belirtiyle kök nedeni ayır: "kullanıcı ne görüyor" ile "neden oluyor" ayrı satırlar.
2. **Kararı kimin verdiğini ayır.** Kodu okuyarak bulunabilecek şeyi sorma; bul. Yalnız kullanıcıya ait
   kararlar için sor (zevk, kapsam, iş kuralı, mevzuat sınırı), seçenekleri ve önerinle birlikte.
   Soru yoksa sorma.
3. **Kabul ölçütünü gözlenebilir yaz.** Her madde, birinin bakıp "evet/hayır" diyebileceği bir şey:
   sayı, ölçüm, araç çıktısı, görülen metin. "Düzgün çalışsın", "iyi görünsün" yasak.
4. **Olmaması gerekeni yaz.** Kapsam dışı + "değişmemesi gerekenler" (ör. normal mod aynı kalır).
   Belirtiyi yamamak yetmez: ölçüt, kök neden düzelmeden geçilemeyecek biçimde olsun
   (ör. "ilk karede de doğru durum; ara kare yok" ya da "5 sn boyunca DOM değişimi 0").
5. **Kenar durumları** (işe uyanları seç): reduced-motion, 390 px mobil, açık/koyu tema, TR/EN,
   boş/eksik veri, tek öğe, hızlı tekrar (tıklama, kaydırma), sayfa açıkken ayar değişimi.
6. **Mevzuat ve proje kuralları:** metin işinde `.claude/rules/metin.md`; tıbbi iddia, sertifika,
   "geliştirme aşamasında" rozeti, simülasyon notu (CLAUDE.md "Mevzuat kısıtları").

## Çıktı şablonu (alan adları sabit; `brief.mjs` bunlarla denetler)
```
Görev: <tek cümle: kullanıcının gördüğü sonuç>
Dal adı: feature/<ad> | fix/<ad>
Bağlam: <belirti; bilinen ya da şüphelenilen kök neden; ilgili CLAUDE.md kuralı; kullanıcı kararları>
Kapsam: <yapılacaklar>
Kapsam dışı: <yapılmayacaklar ve DEĞİŞMEMESİ gerekenler>
Dokunulacak dosyalar: <liste>
Kabul ölçütü:
- <gözlenebilir madde: ne, nerede, hangi koşulda, beklenen değer>
- <olmaması gereken: ara kare yok, normal mod aynı, konsol hatası yok …>
- node tools/agents/verify.mjs (tam, duman testi dahil) geçiyor
Port: <30xx> (arayüz işiyse; açık sunucularla çakışmasın)
Kullanılacak skill'ler: <varsa>
Kontrol listesi: worker.md standart listesi (reduced-motion, 1440/390, iki tema, iki dil) + işe özel
```

## Sonra
- Orkestratör: tanımı scratchpad'e yaz, `node tools/agents/brief.mjs <ad> --file <dosya>` ile kaydet.
  Denetim (`brief-lint.mjs`) eksik bölümü, ölçülemeyen kabul ölçütünü ve arayüz işinde unutulan
  reduced-motion'ı reddeder; düzelt, `--force` yalnız gerekçeyle.
- Düz oturumda kullanıcı: tanımı göster, onay al, sonra işi bu tanımla yap ve kabul ölçütlerini tek
  tek ölçerek bitir.
