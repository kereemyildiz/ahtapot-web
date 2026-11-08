# tools/agents — paralel çalışma için worktree script'leri

Kullanıcı tek bir oturumla (**orkestratör**) konuşur. Orkestratör işi böler, her işi bir
**worker**'a (subagent ya da `claude --bg` oturumu) kendi git worktree'sinde yaptırır, sonucu
doğrular ve kullanıcı onaylayınca `develop`'a birleştirir. Bu klasördeki script'ler bu sürecin
deterministik adımlarıdır: model *ne* yapılacağına karar verir, *nasıl* yapılacağı buradadır.

## Script'ler

| Script | Nerede çalışır | Ne yapar |
|---|---|---|
| `wt-new.mjs <ad>` | herhangi bir yerde | `ahtapot-web.worktrees/<ad>` worktree'sini `develop`'tan açar, dal `feature/<ad>` (`fix-…` ile başlarsa `fix/<ad>`), `.worktreeinclude` dosyalarını kopyalar, `pnpm install` |
| `verify.mjs [--quick] [--no-smoke]` | worktree içinde | lint → typecheck → test → build → smoke; sonucu commit SHA'sıyla kaydeder. `--quick` build'i ve smoke'u, `--no-smoke` yalnız smoke'u atlar (Chrome olmayan ortam); ikisi de merge için sayılmaz |
| `smoke.mjs [--url <adres>] [--concurrency n]` | worktree içinde | tarayıcı duman testi (`pnpm smoke`): `/sitemap.xml`'deki her sayfayı sistem Chrome'unda iki bağlamda açıp baştan sona kaydırır; ayrıntı aşağıda |
| `cost.mjs [--since YYYY-MM-DD] [--job <anahtar>] [--json] [--save] [--startup]` | herhangi bir yerde | iş başına token maliyeti (Claude Code kayıtlarından; subagent'lar iş ve rol bazında, `~` yaklaşık orkestratör payı; liste fiyatı). `--save` işin `cost.json`'unu yazar, `status.mjs` satır olarak gösterir |
| `status.mjs [--json]` | herhangi bir yerde | açık worktree'ler: develop'a göre önde/geride, kirli mi, son commit, doğrulama, merge'e hazır mı |
| `merge.mjs <ad> [--yes] [--push] [--keep]` | ana checkout | kapıları denetler, planı gösterir; `--yes` ile `--no-ff` birleştirir, worktree'yi ve dalı siler, geride kalan açık işleri (ve çakışacak olanları) listeler |
| `wt-remove.mjs <ad> [--force]` | ana checkout | worktree'yi siler; dal yalnız `develop`'a girmişse silinir |
| `conflicts.mjs [--files a,b] [--verbose]` | herhangi bir yerde | conflict radarı: açık dalların develop'la ve birbirleriyle çakışıp çakışmayacağını `git merge-tree` ile önceden hesaplar; `--files` ile henüz başlamamış bir işin dosyalarını açık işlerle karşılaştırır |
| `preview.mjs [dal...] [--port n] [--off]` | herhangi bir yerde | kullanıcının tek önizlemesi: açık dalların hepsini develop'a dokunmadan `preview/birlesik` geçici dalında birleştirip 3000'de açar; çakışanı atlayıp raporlar |
| `brief.mjs <ad> [--file f \| --show] [--force]` | herhangi bir yerde | görev tanımını ortak git klasörüne (`.git/agents/<ad>/brief.md`) yazar/okur; `status.mjs` "Görev:" satırını gösterir. Kaydetmeden önce `brief-lint.mjs` ile denetler |
| `brief-lint.mjs <dosya>` | herhangi bir yerde | görev tanımı denetimi: zorunlu bölümler, ölçülebilir ve belirsiz ifadesiz kabul ölçütü, `verify.mjs` şartı; arayüz işinde reduced-motion/standart liste ve port; `fix/` dalında kök neden hipotezi, önce-kırmızı maddesi, değişmeyen davranış. Madde madde ölçülebilirlik ve 8'den fazla madde yalnız uyarı (Türkçe kelime sezgisi yanlış alarm verebilir). Neden: 2026-11-08 deneyinde kaliteyi görev tanımı belirledi (ayrıntı: `.claude/skills/spec/SKILL.md`) |
| `review-package.mjs <ad>` | herhangi bir yerde | dalın commit'leri, değişen dosyaları ve diff'ini tek dosyaya yazar; reviewer okur, diff orkestratörün bağlamına girmez |
| `guard.mjs` | PreToolUse hook'u | ana checkout'ta dosya düzenlemeyi ve dal/geçmiş değiştiren git işlemlerini engeller; ayrıntı aşağıda |
| `stop-gate.mjs` | SubagentStop hook'u (`worker`) | commit etmemiş ya da dalın ucunu doğrulamamış worker'ı bir kez geri çevirir |
| `notify.mjs` | Notification hook'u | Claude Code bildirimini Windows bildirimi olarak gösterir |
| `servers.mjs [--stop <port\|worktree> \| --stop-all]` | herhangi bir yerde | bu repo'nun worktree'lerinden başlatılmış dev sunucularını listeler/kapatır (yalnız komut satırı bu repo'da olan ve port dinleyen süreçler; ana checkout'takini `--stop-all` kapatmaz). `wt-remove.mjs` silmeden önce o worktree'nin sunucusunu kendisi kapatır. Neden: auto mode ham `taskkill /PID`'i haklı olarak engelliyor (yanlış PID ilgisiz programı kapatır); bu script aynı işi dar kapsamda yapar ve `node tools/agents/*` izin kuralıyla önceden onaylıdır |
| `retro-digest.mjs --job <anahtar>` | herhangi bir yerde | işin sürtünme özeti: reviewer kararları, tur, kesinti, sıkıştırma, verify/merge hataları, sınıflı araç hataları, maliyet; `.git/agents/<iş>/digest.json`. Transkript metni alıntılanmaz, yalnız uuid. Model yok |
| `transcript-slice.mjs --job <anahtar> --uuid <id> [--around N]` | herhangi bir yerde | özetteki bir olayın çevresini sınırlı boyda basar |
| `critic.mjs --job <anahtar> [--model sonnet\|opus] [--dry-run]` | herhangi bir yerde | sistem eleştirmeni: repo dışından `claude -p` (koşu başına en çok $0,50), salt öneri; sonuç `.git/agents/_critic/`, stdout tek satır. İstem `critic/system.md`, şema `critic/schema.json`, karar tablosu `docs/agents/ilkel-matrisi.md`, katalog `docs/agents/katalog.md` |
| `critic/backtest.mjs --model sonnet\|opus\|both [--dry-run]` | herhangi bir yerde | eleştirmenin geriye dönük testi; vakalar ve eşik `critic/cases.json`'da önceden kayıtlı, sonuç `docs/agents/backtest-sonuc.md` |

## Roller

| Rol | Ne | Tanım |
|---|---|---|
| Orkestratör | Kullanıcının konuştuğu oturum; dağıtır, izler, inceletir, onayla birleştirir | `.claude/skills/orchestrate/SKILL.md` |
| `worker` | Dosya değiştiren iş; kendi worktree'sinde, sabit rapor biçimiyle | `.claude/agents/worker.md` |
| `auditor` | Salt okunur denetim/araştırma; dosya değiştiremez, bulgu + uygulama planı yazar | `.claude/agents/auditor.md` |
| `reviewer` | Worker sonucunun bağımsız incelemesi; raporu iddia sayar, şartname + CLAUDE.md denetler, ✅/⚠️/❌ | `.claude/agents/reviewer.md` |

**Dışarıdan alınanlar** (araştırma: 2026-11-08): bağımsız inceleme ajanı ve "raporu doğrulanmamış iddia
say" ilkesi superpowers'ın subagent-driven-development'ından; görev tanımını diske yazmak Beads'in ve
firstmate'in "durum diskte" ilkesinden (veritabanı olmadan); scout/ship ayrımı (auditor/worker)
firstmate ve Simon Willison'dan; doğrulanmış ağacın birleşmesi Gas Town Refinery'nin merge kuyruğu
ilkesinden. Bilinçli olarak alınmayanlar: Gas Town/Beads (tmux/WSL, 20-30 ajan ölçeği, ikinci durum
deposu), agent teams (worktree izolasyonu yok), tmux/macOS isteyen TUI/masaüstü araçlar, konteyner
izolasyonu.

Kural ve süreç metni CLAUDE.md'de değil skill ve agent dosyalarında: yalnız gerektiğinde yüklenir,
her oturum her açılışta token olarak ödemez.

`wt-new.mjs --hook` ve `wt-remove.mjs --hook`, Claude Code'un `WorktreeCreate` / `WorktreeRemove`
hook'larıdır (aşağıda). Böylece subagent izolasyonu (`isolation: worktree`), `claude --worktree`,
`EnterWorktree` ve arka plan oturumları da worktree'yi aynı yerde ve aynı kurallarla açar.

## Bir işin akışı

**Worker** (kendi worktree'sinde):
1. Görev tanımını okur (hedef, kapsam dışı, dokunulacak dosyalar, kabul ölçütü).
2. Geliştirir, commit eder (CLAUDE.md kuralları geçerli).
3. `node tools/agents/verify.mjs` → geçene kadar düzeltir.
4. Orkestratöre kısa rapor: dal, ne değişti, doğrulama satırı, açık sorular. **Merge etmez.**

**Orkestratör** (ana checkout, `develop`):
1. `node tools/agents/status.mjs` → kim ne durumda (git'ten, hafızadan değil).
2. Diff'i inceler; görsel değişiklikse worktree'de dev sunucusu açıp ekran görüntüsü alır.
3. Kullanıcıya özet + öneri. Onay gelirse:
4. `node tools/agents/merge.mjs <ad>` (plan) → `--yes` (birleştir) → kullanıcı isterse `--push`.

## Merge kapıları (merge.mjs)

1. Ana checkout `develop`'ta ve temiz.
2. Worktree temiz.
3. Dalın **ucu** için tam doğrulama kaydı var ve geçmiş; tam = build **ve** duman testi (`--no-smoke`
   kaydı ya da smoke adımı olmayan eski kayıt sayılmaz). Doğrulamadan sonra yeni commit atılırsa kayıt "eski" sayılır.
4. `develop` dalın atası (dal `develop`'un son hâlinin üstünde). Böylece birleşen ağaç doğrulanan
   ağacın ta kendisi olur: iki iş ayrı ayrı geçip birlikte bozulamaz. Değilse worktree'de
   `git rebase develop` → `verify.mjs` → tekrar.

## Tasarım kararları ve ölçümler

**Neden worktree'ler repo'nun içinde değil, yanında (`ahtapot-web.worktrees/`)?**
Claude Code varsayılan olarak `.claude/worktrees/` altına açar. Ölçtük: ana klasörde çalışan
`next dev` (Turbopack) iç içe klasördeki her yazımı görüyor ve "dosya sistemi sakinleşsin" diye
bekliyor (3000 dosya yazımında birkaç saniye takıldı). Worktree'de `pnpm install` ya da `next build`
olduğu sürece ana checkout'taki önizleme takılırdı. Ayrıca `tsconfig` (`**/*.ts`) ve ESLint iç içe
worktree'leri de tarardı; ikisine de yedek olarak `.claude` hariç tutması eklendi.

**Neden varsayılan taban `develop`?** Claude Code'un kendi worktree'leri `origin/main`'den dallanır
(`worktree.baseRef: "fresh"`); bizim entegrasyon dalımız `develop`. Hook bunu da çözer.

**Neden build kilidi?** `next build` birkaç GB bellek kullanıyor; paralel worker'lar aynı anda
build alınca makine zorlanıyordu. `verify.mjs` build adımını ortak git klasöründeki
`agents-build.lock` ile sıraya koyar (sahibi ölmüş kilit otomatik temizlenir).

**Neden `pnpm run` değil?** Başta bu makinede pnpm yalnız `corepack pnpm` ile vardı; pnpm 11
`run`'dan önce bağımlılık denetimi yapıp PATH'teki `pnpm`'i çağırıyor ve `'pnpm' is not
recognized` ile düşüyordu. Çözüm: `corepack enable --install-directory "%APPDATA%\npm" pnpm`
(yönetici gerektirmez, `packageManager` sürümüne sabit). `verify.mjs` yine de komutları
`package.json`'dan okuyup `node_modules/.bin` ile doğrudan çalıştırır: PATH'e bağımlı değil ve
her adımda pnpm'in açılış + denetim süresini harcamaz.

**Neden tarayıcı duman testi (`smoke.mjs`)?** Bir hareket düzeltmesi reduced-motion modunda
`Promise.all([])` sonsuz döngüsüyle sekmeyi donduruyordu; worker yalnız normal modda bakmıştı, hatayı
ancak iki tam inceleme turu (tüketim ~12 M token, ≈$4,9 liste fiyatı; bildirimlerdeki token sayısı bağlam boyudur, tüketim değil) yakaladı. lint/typecheck/build bunu göremez. Duman testi
her tam doğrulamada, build'den sonra aynı kilit içinde çalışır:
- Sunucu: worktree'nin üretim build'i `next start` ile 3200+ boş portta (kendi çocuğu; sonunda süreç
  ağacıyla kapatılır). `--url http://localhost:3061` ile var olan bir sunucuya (ör. dev) karşı da çalışır.
- Sayfalar `/sitemap.xml`'den okunur (elle liste yok; yeni ürün sayfası kendiliğinden girer).
- Tarayıcı `playwright-core` + sistem Chrome'u (`channel: "chrome"`, headless; tarayıcı indirmez).
- Her sayfa iki bağlamda: **masaüstü** 1440×900 normal ve **mobil-rm** 390×844 dokunmatik +
  `prefers-reduced-motion: reduce`. ~0,8 ekranlık adımlarla sona kadar kaydırılır.
- Kontroller: HTTP 200, `pageerror` yok, konsolda `error` yok (izin listesi `CONSOLE_ALLOW`, şu an
  boş; eklenen her desen gerekçesiyle), aynı kökten 4xx/5xx yok, her adımda sayfa yanıt veriyor
  (evaluate ≤ 2 sn ve sayfa içi zamanlayıcı + rAF sayacı ilerliyor; donmada adım ve bölüm yazılır),
  mobilde yatay taşma yok (taşıran öğe yazılır), reduced-motion'da her adımda ~1 sn sonra
  `document.getAnimations()`'ta çalışan animasyon yok (toplamı ≤ 250 ms olan, tam o an başlamış
  geçiş hariç) ve `[data-reveal]` + başlıklar görünür.
- Süre (2026-11-08, 10 sayfa × 2 bağlam, eşzamanlı 3 sayfa): üretim build'inde ~50 sn, dev'de ~55 sn.
- Kanıt: `visuals.tsx`'teki `if (!anims.length) return;` geçici olarak silinince
  `/tr [mobil-rm] donma: adım 6, y≈3376, #kabiliyet` ile düştü; geçici bir `console.error`'u,
  sonsuz bir WAAPI animasyonunu ve reduced-motion'da gizli kalan `[data-reveal]`'i de yakaladı.
- Dev'e karşı ilk çalıştırmada derlenmemiş sayfa eşzamanlı istekte 500 dönebilir (Turbopack'in
  ilk derlemesi); ikinci çalıştırma temizdir. Üretim build'inde bu yok.
- Görev tanımındaki özel ölçümlerin yerine geçmez: tema, dil, etkileşim ve görsel kontrol yine elle.

**Neden kısa çıktı?** Worker'ın bağlamına binlerce satır log girmesin: geçen adım tek satır,
kalan adımın son 40 satırı.

**Doğrulama kaydı nerede?** Worktree'nin kendi git klasöründe (`.git/worktrees/<ad>/agents-verify.json`).
Repo'ya girmez, worktree silinince kaybolur.

## Claude Code hook kurulumu

`.claude/settings.json`'da (proje ayarı). Auto mode, Claude'un kendi ayar dosyasına hook
yazmasını kullanıcı izniyle bile engelliyor; bu dosyayı kullanıcı değiştirir.

```json
"hooks": {
  "WorktreeCreate": [{ "hooks": [{ "type": "command",
    "command": "node \"${CLAUDE_PROJECT_DIR}/tools/agents/wt-new.mjs\" --hook",
    "timeout": 300 }] }],
  "WorktreeRemove": [{ "hooks": [{ "type": "command",
    "command": "node \"${CLAUDE_PROJECT_DIR}/tools/agents/wt-remove.mjs\" --hook",
    "timeout": 120 }] }]
}
```

Bilinen davranış: subagent bitince Claude Code, hook'un açtığı worktree'yi silmez
(doküman: "Remove those worktrees yourself"). `merge.mjs` birleştirdikten sonra siler; vazgeçilen
iş için `wt-remove.mjs`.

## Zorlama hook'ları (guard, stop-gate, notify)

"Ana checkout'ta dosya düzenlenmez, commit atılmaz" kuralı yalnız metinken model çoğu zaman uyuyor
ama her zaman değil; kural deterministik olmalı. Hook'lar projedeki **bütün oturumları** etkilediği
için tek ilke: **şüphede fail-open**. Bozuk JSON, tanınmayan girdi, git hatası, çözülemeyen yol →
exit 0. Amaç kazayı önlemek; bilerek dolanmaya (`bash -c`, git alias'ı, betik içinden git, kabuktan
dosya yazma) karşı değil.

**Kurulum** (kullanıcı yapar; Claude bu dosyaya yazamaz): önce bu script'ler `develop`'a girmiş
olmalı, çünkü komut `${CLAUDE_PROJECT_DIR}` altındaki dosyayı çalıştırır. Sonra
`hooks.example.json`'daki üç bloğu `.claude/settings.json`'ın `hooks` nesnesine, mevcut
`WorktreeCreate`/`WorktreeRemove`'un yanına ekleyin. Yeni oturumda geçerli olur.
Dosya repoda izlendiği için değişikliği **bir worktree'de** yapın ve dal üzerinden birleştirin:
ana checkout'ta commit edilmemiş kalırsa `merge.mjs` durur, Claude da guard yüzünden orada commit
edemez. Kurulumdan sonra ilk worker'ın worktree'de commit atabildiğini kontrol edin; hook girdisindeki
`cwd`'nin subagent'ta worktree olduğu dolaylı kanıtla biliniyor, canlı ölçülmedi. Sorun çıkarsa acil
çıkışı kullanın.

**Acil çıkış:** Claude Code'u `AHTAPOT_GUARD=off` ortam değişkeniyle başlatın; guard ve stop-gate
hiçbir şeyi engellemez. (Model bunu kendisi açamaz: hook'lar Claude Code'un ortamını görür.)

### guard.mjs
- **Dosya araçları** (Edit, Write, NotebookEdit): hedef ana checkout'un içindeyse engeller. Yol
  `cwd`'ye göre çözülür; Windows'ta büyük/küçük harf, `/`, `/c/...` (Git Bash) ve `\\?\` biçimleri
  denktir. İstisna: `.claude/worktrees/`. Repo dışı (`ahtapot-web.worktrees/`, scratchpad, memory) serbest.
- **Bash/PowerShell**: komut noktalı virgül, `&&`, `|`, satır sonu ve parantezlerden deyimlere
  bölünür, her deyim için çalışma dizini izlenir (`cd`, `Set-Location`, `git -C`, `--work-tree`,
  `--git-dir`). Dizin ana checkout ise engellenenler: `commit`, `checkout`, `switch`, `reset --hard`,
  `rebase`, `merge`, `cherry-pick`, `revert`, `stash` (`list`/`show`/`create` hariç), `clean`
  (`-n` hariç), `restore` (yalnız `--staged` hariç). Metin içindeki komutlar (tırnak, heredoc,
  here-string, yorum) sayılmaz. Değişkenli dizin (`cd "$X"`) bilinemez, engellenmez.
- **Bilinçli serbest:** salt okunur git, `fetch`, `push`, `pull`, `branch`, `tag`, `worktree`,
  `merge-base`, `merge-tree`, `reset` (`--hard` olmadan), `merge`/`rebase`/`cherry-pick`/`revert`
  `--abort` ve `--quit` (başarısız işlemden geri dönüş engellenirse ana checkout yarıda kalır).
  `node tools/agents/*` de serbest: `merge.mjs` git'i kendi sürecinde çalıştırır, araçtan geçmez.
- **Yayın sonrası:** `develop`'u `main`'e eşitlemek için `git merge --ff-only` engellenir;
  ana checkout'ta `git pull --ff-only origin main` kullanın.
- **Maliyet** (2026-11-08, bu makine, 25 çağrı): medyan ~71 ms, en çok ~103 ms; boş `node` açılışı
  ~50 ms. Git çalıştırmaz; ana checkout'u `.git` klasörü/dosyasından bulur (`CLAUDE_PROJECT_DIR`
  worktree'yi gösterse de).

### stop-gate.mjs
`stop_hook_active` true ise hep geçer, yani en çok bir kez engeller ve sonsuz döngü kuramaz.
Worker ana checkout'taysa ya da hiç commit'i ve değişikliği yoksa geçer. Commit edilmemiş değişiklik
varsa ya da dalın ucu için tam doğrulama kaydı (`merge.mjs`'nin kabul ettiği: build + duman testi)
yoksa durmayı reddeder; ikinci denemede worker "durdu" raporuyla çıkabilir.
Girdideki `cwd` ana checkout'u gösterirse Claude Code'un açtığı `agent-<agent_id>` worktree'sine bakar.

### notify.mjs
Hook ~110 ms'de döner, bildirimi kendinin bağımsız (`--show`) kopyası gösterir. PowerShell'i doğrudan
başlatmak olmadı (ölçüldü, 2026-11-08): `detached` PowerShell konsolsuz kaldığı için betiği
çalıştırmadan exit 0 ile çıkıyor; ekli başlatınca libuv'un job'ı ebeveyn çıkınca çocuğu da öldürüyor.
Windows PowerShell 5.1 şart (`powershell.exe`): pwsh 7'de WinRT tipleri yok. Bildirim, PowerShell'in
uygulama kimliğiyle gelir; gösterildiği `ToastNotificationManager.History` ile doğrulandı.

Testler: `pnpm test:agents` (`verify.mjs`'in `test-agents` adımı).
