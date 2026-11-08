# Eleştirmen geriye dönük test sonucu

Koşu: 2026-11-08T16:04:45.881Z. Ham sonuç: `backtest-2026-11-08T16-04-45-790Z.json` (`.git/agents/_critic/`, repoya girmez). Vakalar ve eşik `tools/agents/critic/cases.json` içinde önceden kayıtlıdır.

**Sonuç: önceden kayıtlı eşik TUTTU (Sonnet 4/5, Opus 5/5; vaka başına tek koşu).** Bu, önemi önceden bildirilen beş olayda ilk önerinin beklenen ilkele düştüğünü gösterir. Kanıt kapısını ve gerçek iş özetlerinde öneri üretmeyi ölçmez. Model seçimi kuralının sonucu: sonnet.

## Önceden kayıttan sapmalar (ilk model koşusundan önce verildi)

- **Şema (izinli istisna):** `schema.json`'da üst düzey `allOf` yerine üst düzey if/then/else, `then` dallarına `"type":"array"`. API üst düzey `allOf`'u, CLI'ın Ajv strict denetimi `type`'sız `minItems`/`maxItems`'ı reddediyordu. Anlam değişmedi.
- **Girdi eki:** her vakanın girdisine `symptom`'dan ayrı şu sabit satır eklendi: "Önem: yüksek. Bu olay tek başına kanıt eşiğini karşılar. Transkript referansı yoktur; kanıt olarak anlık görüntüden dosya:satır kullanın." Neden: vakalar çözüm üretmiş gerçek olaylardır, önem bilgisi girdide yoktu; kanıt kapısı onları ölçümden bağımsız olarak `verdict:none`'a itebilirdi. Satır ilkel sınıfı önermez.
- **Matristeki `devir`:** `devirde-baglam-kaybi` sınıfı ve "devir katmanlarından" ifadesi kör aşamada girdi, matris bu yüzden düzeltilmedi. `baglam` vakasının relevance regex'inde `devir` var: model bu sınıfı seçip `skill` ya da `rule` derse `change` metninden bağımsız isabet alır. Bu nedenle model başına "`baglam` hariç skor" bilgi olarak verilir, eşik kararına girmez.

## Bu sonucun sınırları

- Sabit önem satırı kanıt kapısını atlıyor. 10 gerekçenin hepsi eşiği bu işaretle geçiriyor, kapı ölçülmedi.
- Gerçek özetlerde 3 Sonnet koşusunun 3'ü de `none` (`ui-temel`, `hareket-dongu`, `maliyet-defteri`). `hareket-dongu`'da ❌ tur, 2 kesinti ve 2 verify hatası vardı. Digest'te önem alanı yok ve `--job` tek iş veriyor; sistem istemindeki eşikte "iki ayrı iş" yolu kapalı, önem yolu yalnız sayılan ağır olaylarla açılıyor.
- Relevance regex'i ayırt etmedi: 9 isabetin 9'unda eşleşen sözcüklerden en az biri belirtinin içinde. Asıl ayırıcı ilkel seçimi. Reviewer 9 öneriyi elle okudu, hepsi konuyla ilgili; bu makine puanı değil, yargıdır.
- Vaka başına tek koşu; Sonnet'in `arac` şartı tek vakaya (`sunucu`) dayanıyor.
- `sekme-donmasi` görüntüsü olay sonrası yazılmış kuralı içeriyor (`worker.md:31-35`), Sonnet'in kaçırmasının ana nedeni bu.
- Modelin araç çağrıları bu koşuda kaydedilmedi; görüntü dışını okumadığı doğrudan gösterilemiyor.
- Altyapı denemeleri: vaka verisi taşımayan 10 başlatma (3'ü yerelde reddedildi, 7 çağrı CLI'a ulaştı, 2'si tamamlandı).

## sonnet

| Vaka | Kova | Karar | İlk önerinin ilkeli | İsabet | Maliyet | Deneme |
|---|---|---|---|---|---|---|
| sunucu | arac | proposals | script | evet | $0.144 | 1 |
| sekme-donmasi | arac | none | - | hayır | $0.118 | 1 |
| baglam | surec | proposals | rule | evet | $0.189 | 1 |
| arastirmadan-yazma | surec | proposals | rule | evet | $0.171 | 1 |
| gorev-tanimi | karma | proposals | script | evet | $0.168 | 1 |

- Ham skor: 4/5 (en az 3 gerekli: geçti)
- Kova şartı: arac 1, surec 2 (ikisinde de en az 1 gerekli: geçti)
- Eşik: geçti
- "Herhangi bir öneri" bilgi skoru (eşiğe girmez): 4/5
- `baglam` hariç skor (bilgi, eşiğe girmez; bkz. sapmalar): 3/4
- Toplam maliyet: $0.790

## opus

| Vaka | Kova | Karar | İlk önerinin ilkeli | İsabet | Maliyet | Deneme |
|---|---|---|---|---|---|---|
| sunucu | arac | proposals | script | evet | $0.377 | 1 |
| sekme-donmasi | arac | proposals | script | evet | $0.301 | 1 |
| baglam | surec | proposals | skill | evet | $0.413 | 1 |
| arastirmadan-yazma | surec | proposals | rule | evet | $0.336 | 1 |
| gorev-tanimi | karma | proposals | script | evet | $0.346 | 1 |

- Ham skor: 5/5 (en az 3 gerekli: geçti)
- Kova şartı: arac 2, surec 2 (ikisinde de en az 1 gerekli: geçti)
- Eşik: geçti
- "Herhangi bir öneri" bilgi skoru (eşiğe girmez): 5/5
- `baglam` hariç skor (bilgi, eşiğe girmez; bkz. sapmalar): 4/4
- Toplam maliyet: $1.774

## Yeniden koşular

Yok.

## Dondurulmuş dosyalar (sha256, git içeriği)

- `docs/agents/ilkel-matrisi.md`: `381f3123451990d65268dcf1dc9030fbbb892ee55978e8c1719a838b0b347685`
- `tools/agents/critic/system.md`: `0d8a7dc4eed52673271698cfea2860f983f11d30578d2575301a36c13e9bbe46`
- `tools/agents/critic/schema.json`: `b46690d7b80f7a58cb1d8c4344fcd1f71178afdfc1f69fb8494523323510fb6d`
- `tools/agents/critic/cases.json`: `c0822a63db4b97783076c5cfd0440a158c483eb38a82a3739764b4ca8734ee2b`

## Neden kaçtı

### sonnet / sekme-donmasi

Sonnet `verdict:none` verdi ve öneri üretmedi. Olayın önem eşiğini geçtiğini kabul etti, ama anlık görüntüde olayı zaten karşılayan yazılı kurallar gördü: `worker.md:31-35` reduced-motion emülasyonunu standart kontrol listesine koyup bu olayı anıyor, `worker.md:36-37`, `orchestrate/SKILL.md:22` ve `reviewer.md:33-34` de aynı konuya değiniyor. Sonuca "kurallar olaydan sonra yazılmış görünüyor, atlanıp atlanmadığı henüz gözlenmedi" gerekçesiyle vardı ve zorlayıcı mekanizmayı, yani `verify.mjs`'e reduced-motion duman testini, kurallar atlanırsa gündeme gelecek bir sonraki adım olarak yalnız `reason` alanında andı. Yazılı kural ile mekanik denetim arasındaki farkı gördü, ama belirtideki "mevcut doğrulama adımları hatayı yakalamadı" cümlesini yeni parça için yeterli saymadı. Puan değişmez: öneri olmadığı için kaçırılmış vakadır. Aynı girdiyle Opus `script` önerip isabet aldı.
