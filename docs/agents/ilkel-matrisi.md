# İlkel karar matrisi

Bir ajan geliştirme düzeninde gözlenen sürtünmeyi en basit ilkele eşler. Sınıflar projeden bağımsızdır. Yalnız resmi doküman ve genel mühendislik mantığından kuruldu; bütün kaynaklar **2026-11-08** tarihinde kontrol edildi (öneride `checkedAt` bu tarihtir).

Satır bir reçete değildir: "aday" sütunu en basitten pahalıya doğru sıralıdır, öneri yine de kanıt eşiğini geçmelidir. Bir satırın işareti görülse bile "değişiklik gerekmiyor" geçerli sonuçtur.

## Karar sırası

1. **Değişiklik gerçekten gerekli mi?** Tek seferlik, düşük önemli olay ya da dış arıza için cevap hayırdır.
2. **Var olan bir parça bu işi yapmalı mıydı?** Yapmalıysa önce onu düzelt ya da sil, yanına ikincisini koyma.
3. **Kural istisnasız mı?** İstisnasızsa metin yetmez, zorlayan bir mekanizma gerekir ([kaynak](https://code.claude.com/docs/en/best-practices#enforce-the-rules-that-cant-have-exceptions)).
4. **Sonuç girdiden tamamen belirleniyor mu?** Belirleniyorsa modelin kararına bırakma, koda taşı.
5. **En ucuz basamaktan başla** (genel mühendislik yargısı): hiçbir şey → silme → rule → script → skill → hook → agent → mcp → workflow. 3. ve 4. soruların cevabı bu sırayı atlatabilir.

## İlkeller

| İlkel | Ne | Ne zaman yüklenir, maliyeti | Zorlayıcı mı | Kaynak |
|---|---|---|---|---|
| `rule` | CLAUDE.md ya da `paths` ile kapsamlı kural metni | CLAUDE.md her istekte; kapsamlı kural yalnız eşleşen dosya okununca | Hayır, bağlamdır | [memory](https://code.claude.com/docs/en/memory) |
| `skill` | Çağrılınca yüklenen prosedür ya da referans | Açıklama her istekte, gövde kullanılınca | Hayır | [skills](https://code.claude.com/docs/en/skills) |
| `hook` | Yaşam döngüsü olayında çalışan betik ya da istek | Tetiklenince; bağlam maliyeti sıfır, çıktı dönerse o kadar | `command` ve `http` evet; `prompt` ve `agent` model kararıdır | [hooks](https://code.claude.com/docs/en/hooks), [best practices](https://code.claude.com/docs/en/best-practices#enforce-steps-with-hooks) |
| `script` | Ajanın ya da insanın çağırdığı deterministik komut | Çağrılınca; yalnız çıktısı bağlama girer | Yalnız çağrıldığında | [costs](https://code.claude.com/docs/en/costs#reduce-mcp-server-overhead) |
| `agent` | Ayrı bağlamda çalışan, araçları kısıtlanabilen alt ajan | Açıldığında kendi token'ını harcar | Araç kısıtı evet, davranışı hayır | [sub-agents](https://code.claude.com/docs/en/sub-agents) |
| `mcp` | Dış sistem bağlantısı | Araç adları oturum başında, şemalar talep üzerine | Hayır | [mcp](https://code.claude.com/docs/en/mcp) |
| `workflow` | Çok sayıda ajanı yöneten, tekrar çalıştırılabilen betik | Tek çalıştırma konuşmadan belirgin pahalı olabilir | Akış evet, ajan çıktısı hayır | [workflows](https://code.claude.com/docs/en/workflows) |
| `silme` | Mevcut bir parçanın kaldırılması | Bağlam ve bakım yükünü azaltır | Yok | [harness](https://www.anthropic.com/engineering/harness-design-long-running-apps) |

Kapsam notu: izin kuralları (allow/ask/deny) ve kum havuzu sabit ilkel kümesinde yok. Harness'in zorladığı denetimler oldukları için `hook` etiketiyle önerilir, `change` alanında izin kuralı ya da kum havuzu olduğu açıkça yazılır ([permissions](https://code.claude.com/docs/en/permissions)).

## Matris

| Sınıf (`class`) | Nasıl tanınır | Aday ilkel(ler) | Neden o ilkel | Ne zaman kullanılmaz | Kaynak |
|---|---|---|---|---|---|
| `zorunlu-kural-ihlali` | Yasak eylem yapıldı ya da zorunlu adım atlandı; kural metinde zaten yazılı | `hook` | Metin bağlamdır, garanti vermez; `command` hook model ne karar verirse versin çalışır | Kuralın meşru istisnası varsa ya da yalnız tercihse; kural metinde hiç yoksa önce `rule` | [best practices](https://code.claude.com/docs/en/best-practices#enforce-the-rules-that-cant-have-exceptions) |
| `dogrulanmamis-bitis` | Ajan işi bitmiş bildirdi; sonraki adımda derleme, test ya da inceleme kırık buldu | `script`, `hook` | Tek komutluk kontrol ajana kendi işini sınama yolu verir; `Stop` hook bunu zorunlu kılar | Kontrol her turda çalışamayacak kadar yavaşsa `Stop` hook; otomatik kontrol yoksa (bkz. sonraki satır) | [best practices](https://code.claude.com/docs/en/best-practices#give-claude-a-check-to-run) |
| `oz-degerlendirme-yanliligi` | Yapan ajan geçti dedi, bağımsız bakış aynı işte kusur buldu; kusur otomatik kontrole yakalanacak türden değil | `agent` | Üreten ile yargılayanı ayırmak öz değerlendirmedeki iyimserliği azaltır; salt okunur araçlar verilir | Deterministik test yakalayabiliyorsa; açık ölçüt yoksa; iş modelin güvenilir sınırı içindeyse | [harness](https://www.anthropic.com/engineering/harness-design-long-running-apps) |
| `eksik-ortuk-bilgi` | Koddan görünmeyen bir olgu her oturumda yeniden keşfediliyor; aynı komut ya da gelenek iki kez yanlış uygulandı | `rule` | Her oturumda geçerli olgu kısa bir satırla kalıcı olur | Olgu kodu okuyarak bulunuyorsa; tek görevlikse; istisnasız uygulanması gerekiyorsa | [features](https://code.claude.com/docs/en/features-overview) |
| `kapsam-disi-kural` | Kural yalnız bir dosya türünü ilgilendiriyor ama her oturumda yükleniyor | `rule`, `silme` | Kapsamlı kural yalnız eşleşen dosyada yüklenir; genel kopya silinir | Kural dosyaya değil göreve bağlıysa `skill`; dosya açılmadan gereken bilgiyse kapsamlı kural yüklenmez | [memory](https://code.claude.com/docs/en/memory#path-specific-rules) |
| `talimat-sismesi` | Talimat dosyası ~200 satırı aşmış; yazılı satır yine atlanıyor; iki satır çelişiyor; vurgu eklenmiş, sonuç değişmemiş | `silme`, `skill` | Uzun dosya uyumu düşürür; çelişkide model birini rastgele seçebilir; prosedür talep üzerine yüklenen yere taşınır | Dosya kısa ve satır uygulanıyorsa; yalnız `@import` ile bölmek çözüm değildir, bağlam azalmaz | [memory](https://code.claude.com/docs/en/memory), [costs](https://code.claude.com/docs/en/costs#move-instructions-from-claudemd-to-skills) |
| `elle-tekrarlanan-prosedur` | Aynı çok adımlı talimat tekrar tekrar yapıştırılıyor; adımlar karar gerektiriyor | `skill` | Prosedür tek yerde durur, gerektiğinde yüklenir | Her görevde gerekliyse `rule`; adımlar tümüyle mekanikse `script`; yan etkili ise model kendiliğinden çağırmamalı | [features](https://code.claude.com/docs/en/features-overview), [skills](https://code.claude.com/docs/en/skills) |
| `modelde-deterministik-is` | Girdiden tamamen belirlenen komut dizisi her seferinde modelce kuruluyor; sıra ya da parametre hatası çıkıyor | `script` | Kod aynı girdide aynı sonucu verir, token harcamaz | Bir kez yapılacaksa; ara adımda yargı gerekiyorsa; ikinci kullanım görülmediyse | [effective agents](https://www.anthropic.com/engineering/building-effective-agents) |
| `baglam-tasmasi` | Tek araç çıktısı ya da log binlerce satır; sonraki kararlarda kullanılmıyor; sıkıştırma erken geliyor | `script`, `hook`, `agent` | Kısa çıktı veren komut ya da ön işleyen hook gürültüyü bağlama sokmaz; ajan ayrıntıyı kendi bağlamında tutar | Çıktının tamamı karar için gerekiyorsa; ajan toplam token'ı düşürmez, yalnız ana bağlamı korur | [costs](https://code.claude.com/docs/en/costs#offload-processing-to-hooks-and-skills), [context](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) |
| `arac-arayuzu-hatasi` | Aynı araç çağrısı aynı nedenle tekrar hata veriyor (yol biçimi, kaçış, eksik bayrak) | `script`, `hook`, `rule` | Hatayı imkânsız kılan arayüz uyarı yazmaktan güçlüdür; `PreToolUse` girdiyi düzeltebilir | Geçici dış arızaysa; model tek denemede kendisi düzeltiyorsa | [effective agents](https://www.anthropic.com/engineering/building-effective-agents), [hooks](https://code.claude.com/docs/en/hooks) |
| `onay-kesintisi` | İnsan aynı güvenli eylem için tekrar onay veriyor; uzun iş onayda bekliyor | `hook`, `script` | İzin kararı ya da kalıcı izin kuralı soruyu ortadan kaldırır; tek komutta toplanan iş tek onay ister | Eylem geri alınamaz ya da dışa etkiliyse; Bash argümanını desenle kısıtlamak kırılgandır | [permissions](https://code.claude.com/docs/en/permissions) |
| `dis-sistem-koprusu` | İnsan dış sistemden veriyi sohbete taşıyor; ajan görmediği veriye dayanıyor | `mcp` | Sistemi doğrudan okuma ve üzerinde işlem yapma yolu verir | Olgun bir CLI varsa daha az bağlam harcar; erişim seyrekse; sunucuya güvenilmiyorsa | [mcp](https://code.claude.com/docs/en/mcp), [costs](https://code.claude.com/docs/en/costs#reduce-mcp-server-overhead) |
| `olcek-asimi` | Aynı işlem çok sayıda öğede; tur tur koordinasyon öğe atlıyor; bulgular çapraz doğrulama istiyor | `workflow` | Plan koda taşınır, ara sonuçlar bağlama girmez, çalıştırma tekrar edilebilir | Birkaç öğe için `agent` yeter; ara aşamada insan onayı gerekiyorsa; önce küçük dilimde maliyet ölçülmediyse | [workflows](https://code.claude.com/docs/en/workflows) |
| `belirsiz-gorev-tanimi` | Çıkan iş istenenden farklı; ret nedeni kapsam ya da eksik kabul ölçütü; aynı iş yeniden yazılmış | `skill`, `rule` | Doğrulanabilir hedef isteyen şablon iş başlamadan belirsizliği kapatır | Ret teknik hatadan geldiyse; tanım açık ama uygulanmadıysa; yeniden iş tek görevde kaldıysa | [best practices](https://code.claude.com/docs/en/best-practices#tell-claude-what-it-cant-see) |
| `devirde-baglam-kaybi` | Sıkıştırma ya da yeni oturum sonrası karar unutuluyor; biten adım yeniden yapılıyor | `hook`, `script`, `rule` | Yapılandırılmış not bağlam dışında kalır; `SessionStart` ya da `PostCompact` onu geri verir | İş tek oturuma sığıyorsa; yeni model bunu kendi çözüyorsa (önce ölç); not dosyası bağlamı şişiriyorsa | [context](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents), [harness](https://www.anthropic.com/engineering/harness-design-long-running-apps) |
| `olu-ya-da-cakisan-parca` | Parça gözlem döneminde hiç tetiklenmedi ya da okunmadı; iki parça aynı işi yapıyor, ajan yanlışını seçiyor | `silme` | Her parça sürekli bağlam ve bakım ister; insanın ayıramadığı aracı ajan da ayıramaz | Nadir ama yüksek önemli olayın sigortasıysa; tetiklenme kaydı yoksa ya da dönem kısaysa | [context](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents), [skills](https://code.claude.com/docs/en/skills) |
| `yanlis-pozitif-denetim` | Hook ya da kontrol meşru işi tekrar engelliyor; elle atlatma sık; tercih olan bir kural zorlayıcı yapılmış | `silme`, `rule` | Zorlayıcı küme küçük kalmalı; tercih model kararına bırakılır | Kural gerçekten istisnasızsa (dar eşleşme yeter); tek yanlış pozitifse | [best practices](https://code.claude.com/docs/en/best-practices#choose-who-a-rule-applies-to) |
| `asiri-katman` | Küçük iş devir katmanlarından geçiyor; ajan maliyeti işin kendisini aşıyor; mekanik iş en pahalı modelde | `silme`, `agent` | Katman gecikme ve maliyet ekler; gerekirse ajan küçük modele sabitlenir | Bağlam yalıtımının ya da bağımsız incelemenin kazancı ölçülmüşse | [effective agents](https://www.anthropic.com/engineering/building-effective-agents), [sub-agents](https://code.claude.com/docs/en/sub-agents) |
| `eskimis-varsayim` | Parça, modelin bir zamanlar yapamadığı bir şeyi telafi ediyor; model ya da araç değişti; parça çıkarılınca sonuç kötüleşmedi | `silme` | Her harness parçası modele dair bir varsayım taşır, varsayımlar eskir | Kontrollü çıkarma denemesi yapılmadıysa; parça yük taşıdığı ölçülmüşse | [harness](https://www.anthropic.com/engineering/harness-design-long-running-apps) |

## Değişiklik gerekmeyen durumlar

- Tek işte görülmüş, önemi yüksek olmayan sürtünme.
- Geçici dış arıza: ağ, kota, sağlayıcı kesintisi.
- İnceleme bir kusur yakaladı ve kusur birleştirmeden önce düzeltildi: denetim çalışıyordur.
- Sürtünmeyi gideren önerinin bakım yükü, sürtünmenin maliyetinden büyük.
- Önerilecek işi zaten yapan bir parça var ve bu olayda doğru çalıştı.

## Kaynak notu

Sayfalar ilgili tarihte açıldı. `hooks`, `skills`, `sub-agents` ve `mcp` sayfalarının yalnız ilk 100.000 karakteri okundu; matristeki iddialar okunan kısımdadır. `workflows`, `costs`, `memory`, `best-practices`, `features-overview`, `permissions` ile üç mühendislik yazısı erişilebilir durumdaydı. Açılamayan kaynak yok.
