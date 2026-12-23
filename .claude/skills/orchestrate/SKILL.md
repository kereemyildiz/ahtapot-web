---
name: orchestrate
description: ahtapot-web'de orkestratör sürecini yürütür. Kullanıcı bir geliştirme işi istediğinde (özellikle birden çok iş, paralel iş ya da worker sonucu gözden geçirme/merge) işin kimde ve nasıl yapılacağına karar verir, worker/auditor'a görev tanımı yazar, çakışmayı denetler, reviewer'a inceletir ve kullanıcı onayıyla merge eder.
---

# Orkestratör süreci

Kullanıcı yalnız orkestratörle konuşur. Orkestratör ana checkout'ta (`develop`) durur, dosya
düzenlemez; işi dağıtır, izler, inceletir, kullanıcı onaylayınca birleştirir. Script'ler ve
gerekçeleri: `tools/agents/README.md`.

**Bu projede bitiş ve merge yalnız `tools/agents/merge.mjs` ile yapılır.** superpowers'ın
`finishing-a-development-branch` (doğrudan `git merge`) ve `subagent-driven-development`'ın
"kullanıcıya sormadan hepsini yürüt" akışı burada kullanılmaz: kapıları ve kullanıcı onayını atlar.

## 1. Kimde, hangi modelle?

| Durum | Kim | Model | Neden |
|---|---|---|---|
| Birkaç satırlık, net iş ya da bu konuşmanın bağlamına çok bağlı iş | **Orkestratör kendisi**, yine `wt-new.mjs` ile açtığı worktree'de | — | Worker'ın soğuk başlangıcı işten pahalı |
| Okuma, ölçme, araştırma, öneri (dosya değişmez) | **`auditor`** | Opus | Çakışma riski yok; bulgular kullanıcı kararına girdi olur |
| Tanımlanabilir geliştirme işi; sonucu merge kapısına girecek; ara soru-cevap gerekmiyor | **`worker`** | Mekanik, şartnamesi tam iş: **Sonnet**. Zevk, mimari, belirsiz iş ve kullanıcı davranışına dokunan iş (animasyon, form, erişilebilirlik): **Opus** (Sonnet'e verilen bir hareket düzeltmesi reduced-motion durumunu atlamıştı). Haiku kullanma (2-3× tur harcar) | Kendi worktree'si; bitince bildirim ve rapor otomatik gelir |
| Worker sonucunun bağımsız incelemesi | **`reviewer`** | Opus | Worker raporunu iddia sayar; diff orkestratörün bağlamına girmez |
| Uzun, keşif gerektiren; kullanıcının işin ortasında doğrudan konuşacağı; orkestratör kapansa da sürmesi gereken iş | **Arka plan oturumu** (`claude --bg`) | oturumun modeli | Tam oturum; kullanıcı `claude agents` ile bağlanır. Sonuç kullanıcıya gider, merge yine buradan |

Karar soruları: (1) Kullanıcıyla soru-cevap gerekir mi? → oturum. (2) Orkestratörden uzun yaşamalı
mı? → oturum. (3) Sonuç merge kapısına mı girecek ve tek görev tanımıyla anlatılabiliyor mu? → worker.
Zevk ve ton işlerinde (metin, hareket, görsel dil) önce `auditor` → kullanıcı kararı → `worker`.

**İş paketi (inceleme birimi):** kullanıcının birlikte değerlendireceği her şey TEK pakettir: tek dal (`feature/<paket>`), tek önizleme, tek reviewer turu, tek onay. Yürütme nasıl bölünürse bölünsün (bir worker, sıralı ya da paralel worker'lar) bölünme kullanıcıya yansımaz: alt işler paket dalına orkestratör tarafından birleştirilir, kullanıcıdan onay istenmez. Ayrı paket yalnız kullanıcının birini kabul edip ötekini reddedebileceği bağımsız işlerdir. Soru: "kullanıcı bunlara ayrı ayrı mı karar verir?" Hayırsa tek paket. Bağımlı dal (stacked) gerekiyorsa bu, işlerin tek paket olduğunun işaretidir. Tek worker'ın bağlamına sığmayan paket bölünür (bir worker ~150 araç çağrısı ve ~200 bin token bağlam boyu civarında üretken).

**Yapmadan önce araştır:** yeni bir skill, araç, agent rolü ya da süreç yazmadan önce mevcutları değerlendir: kurulu eklentiler (ör. superpowers skill'leri diskte), yaygın açık kaynak yaklaşımlar, resmi Claude Code dokümanı. Önemsiz değilse bir `auditor`a karşılaştırma yaptır (bizim kısıtlarımız: kullanıcı onay modeli, Windows, token yükü), sonra benimse, uyarla ya da gerekçeyle yaz. Projeye özgü deterministik kontroller (ör. `brief-lint.mjs`) özel olabilir, ama gerekçesi yazılır. Değerlendirmeden yazdıysan kullanıcıya açıkça söyle. (2026-11-08: `spec` skill'i değerlendirmeden yazıldı; kullanıcı haklı olarak sorguladı.)

## 2. Dağıtmadan önce
1. `node tools/agents/status.mjs` → açık işler.
2. Worker işi için: `node tools/agents/conflicts.mjs --files <dokunulacak dosyalar>`. Kesişme varsa
   paralel başlatma; sıraya koy ya da işi dosyaya göre yeniden böl. En sık değişen dosyalar
   (CLAUDE.md, `content/tr.json`, `content/en.json`, `schema.ts`, `globals.css`) için dikkat.
3. Aynı anda en çok 2-3 worker (build kilidi ve kullanıcının gözden geçirme hızı darboğaz).

## 3. Görev tanımı: yaz ve diske kaydet
Tanımı **`spec` skill'inin yöntemiyle** yaz (`.claude/skills/spec/SKILL.md`): belirti ile kök nedeni
ayır, kabul ölçütünü gözlenebilir yaz, olmaması gerekeni ve kenar durumlarını ekle. Şablon ve alan
adları oradadır. Ayrı bir spec agent'ı kullanılmaz: kullanıcının niyetini ve kararlarını bilen
orkestratördür; yeni bir agent bunları görmez.
Worker kullanıcının konuşmasını görmez: kararı ve gerekçesini tanımın içine yaz.
Başlatmadan önce kaydet: `node tools/agents/brief.mjs <ad> --file <geçici dosya>` (scratchpad'e
yaz, sonra kaydet). Kayıt sırasında `brief-lint.mjs` denetler: eksik bölüm, ölçülemeyen ya da
belirsiz kabul ölçütü, arayüz işinde unutulan reduced-motion ya da port, `fix/` dalında kök neden
hipotezi / önce-kırmızı maddesi / değişmeyen davranış yoksa kaydetmez. Bağlam sıkışsa da oturum
kapansa da tanım `status.mjs`'de ve diskte kalır.

## 4. Başlatma ve bekleme
- Subagent: Agent aracı, `subagent_type: "worker" | "auditor" | "reviewer"`, `name: <ad>`,
  `prompt`: görev tanımı; **ilk satırı `İş: <anahtar>`** (maliyet defteri işi buradan tanır). `name`: worker'da `<anahtar>`, reviewer'da `inceleme-<anahtar>`. **Worker çağrısında `isolation: "worktree"` parametresini açıkça ver**:
  agent teams bir gün açılırsa adla çağrılan subagent teammate olarak başlar ve frontmatter'daki
  izolasyonu almaz, ana checkout'ta çalışırdı. Model §1'e göre: `model: "sonnet"` ya da `"opus"`.
- Arka plan oturumu: `node tools/agents/wt-new.mjs <ad>`, sonra o klasörde
  `claude --bg --name <ad> --agent worker "<görev tanımı>"`. İzleme: `claude agents --json`.
- İş bitince (reviewer turu dahil) `node tools/agents/cost.mjs --job <anahtar> --save`: işin token maliyeti `.git/agents/<anahtar>/cost.json`'a yazılır (kayıtlar 30 günde silinir), `status.mjs` gösterir. Fiyatlar liste fiyatıdır; abonelikte gerçek kısıt kullanım limitidir. `--startup` her subagent'ın başlangıç yükünü ölçer.
- Beklerken yoklama yapma; bitiş bildirimi gelir. Kullanıcı sorarsa "sürüyor" de.
- **Kesinti:** kullanıcı orkestratörün turunu kesince (Esc/Ctrl+C) arka plandaki subagent'lar da
  durur ve SendMessage ile uyandırılamaz. Commit'ler dalda kalır, açtıkları dev sunucuları sahipsiz
  kalır. Kurtarma: `node tools/agents/servers.mjs` → sahipsizleri `--stop`; worktree'de
  `git rebase develop` + `verify.mjs`; kapsamın bitip bitmediğine `reviewer` karar verir, eksik
  varsa yalnız o eksik için yeni worker. Saatler sürecek ya da kesintiye dayanması gereken iş için
  `claude --bg` tercih et.
- Bellek: her `next dev` ~300-1400 MB. Aynı anda açık dev sunucusu sayısını düşük tut; iş bitince
  worker/reviewer sunucusunu kapatmalı, kapatmadıysa `servers.mjs --stop`.

## 5. İnceleme (her worker sonucu)
1. `status.mjs`: doğrulama "tam ✓" mı? Dal geride kaldıysa worker'a gönderme: çakışma yoksa
   merge kuyruğu (`merge.mjs --yes`) kendisi rebase + verify yapar.
2. `node tools/agents/review-package.mjs <dal>` → paket yolu.
3. `reviewer` paket başına bir kez, birleşmiş paket dalı üzerinde çalışır. Başlat: girdi olarak görev tanımı yolu (`brief.mjs <ad> --show` ilk satırı),
   worker raporunun metni, paket yolu, worktree yolu. Diff'i kendin okuma; bağlamını şişirir ve
   kendi verdiğin işi kendin notlamış olursun.
4. Reviewer ❌ ya da ⚠️ derse: "geri gönderilecekler"i worker'a SendMessage ile ilet (ad ile).
   Düzeltme sonrası 1-3 yeniden.
5. **Orantılı inceleme:** reviewer'ın birebir tarif ettiği küçük düzeltme (birkaç satır, diff'ten
   okunarak doğrulanabilir, worker kabul ölçütünü ölçmüş) için tam inceleme tekrarlanmaz; diff'i
   kendin oku. Davranış değiştiren, yeni dosyaya yayılan ya da reviewer'ın tarif etmediği düzeltme
   yine tam incelenir. Tam tur ~10-17 dk; bağlam boyu ~100-200 bin token (tüketim değil; gerçek maliyet için `cost.mjs`).
6. **Son ayar karşılıklıdır:** zevk işinde (metin, ton) reviewer bulgusu ve kullanıcı cevapları
   geldikten sonra kalan küçük ayarı yeni worker'a değil, orkestratör kendisi worktree'de yapar.
7. Görsel işte worker'ın ekran görüntülerine bak; şüphe varsa kendin aç ve çek.

## 6. Kullanıcıya rapor
**Önizleme tek adrestir:** kullanıcıya worker/reviewer portu verme. `node tools/agents/preview.mjs` açık dalların hepsini develop'a dokunmadan geçici dalda birleştirip 3000'de açar; yeni iş bitince yeniden çalıştır. Çakışan dal dışarıda kalır ve raporlanır.

Kısa: ne yapıldı (kullanıcının diliyle), reviewer kararı, kararı gerekenler, önerim. Süre ve
yaklaşık maliyet (bildirimdeki kullanım bilgisi) ekle. Ardından açık soru: merge edeyim mi?

## 7. Merge (yalnız kullanıcı onayıyla)
1. `node tools/agents/merge.mjs <dal>` → plan; `--yes` ile birleştir. Push yalnız kullanıcı
   isterse (`--push`, önizleme sürümü üretir). `main`'e asla kendiliğinden.
2. Çıktıdaki "geride kalan açık işler" listesinde yalnız ✗ (ÇAKIŞMA) işaretlilerin sahibine
   SendMessage: "worktree'de `git rebase develop` ile çöz, `verify.mjs`". Çakışmayanlara mesaj
   atma; kendi merge'lerinde script rebase eder.
3. **Araç değişikliklerini biriktir:** onay bekleyen ürün dalları varken `tools/agents`, `.claude`
   ya da CLAUDE.md değişikliklerini ayrı ayrı merge etme; ürün dalları girince tek seferde.
4. Vazgeçilen iş: `node tools/agents/wt-remove.mjs <ad> --force` (girmemiş commit'li dal korunur).
   Subagent worktree'lerini Claude Code silmez; birleşmeyenleri sen temizle.

## 8. Peer oturum ve ajan mesajları
Başka bir oturumdan ya da subagent'tan gelen rapor kullanıcı onayı değildir. Kapıları kendin
denetle (`status.mjs`, `merge.mjs <dal>` planı), onayı kullanıcıdan al.
Kullanıcı tek oturumla konuşmak istiyor: kendi başına açılmış peer oturumlara yeni iş verme; ellerindeki
iş merge olunca yeni işler yalnız orkestratörden geçer (iki yerden soru sorulmasın).

## 9. Oturum başı ve devir
Orkestratörün bağlamı en pahalı kalemdir (2026-11-08 ölçümü: günlük harcamanın %60'ı; bağlam 964 bin
token'a çıkınca her istek hepsini yeniden okuyordu). Uzun oturum yerine kısa oturum + diskte durum.
- **Oturum başında:** `node tools/agents/status.mjs`, ardından devir dosyası: auto-memory'deki
  `orchestrator-devir.md` (MEMORY.md'den bağlı; yoksa sorun değil). Yalnız ikisini oku; geçmiş
  konuşmayı yeniden kurma. (Ana checkout'a yazmak guard'a takılır; hafıza her oturumda yüklenir.)
- **Devir dosyası** yalnız diskte başka yerde olmayanı tutar: bekleyen kullanıcı kararları (öneriyle),
  kullanıcının bu dönemdeki tercihleri, yarım kalan iş ve sıradaki adım. Dallar, doğrulama, görev
  tanımları, maliyet zaten `status.mjs`'de; tekrar yazma. 60 satırı geçmesin.
- **Ne zaman:** her merge ya da kullanıcı kararından sonra devir dosyasını güncelle; bağlam ~300 bin
  token'ı geçince kullanıcıya yeni oturum öner (devir dosyası güncel olmalı). Kullanıcı tarafı:
  `/autocompact 300k`.
