import { z } from "zod";
import { LAYER_IDS, PRODUCT_LAYERS, type LayerId, type ProductLayer } from "./constants";

// ---------------------------------------------------------------------------
// content/tr.json ve content/en.json şeması.
//
// Bu şema şekli doğruluyor (.strict() fazla anahtarı reddediyor);
// src/content/index.ts'teki assertMatchingKeys iki dil arasındaki anahtar
// farkını yakalıyor. Bir dilde olup diğerinde olmayan anahtar build'i kırar.
//
// Metinler normal case tutulur; büyük harf her zaman CSS ile ve doğru
// `lang` altında uygulanır (Türkçe i→İ buna bağlı).
// ---------------------------------------------------------------------------

export const layerIdSchema = z.enum(LAYER_IDS);
export { LAYER_IDS, PRODUCT_LAYERS, type LayerId, type ProductLayer };

const byLayer = <T extends z.ZodTypeAny>(item: T) =>
  z
    .object({
      mekanik: item,
      elektronik: item,
      gomulu: item,
      uygulama: item,
      saha: item,
    })
    .strict();

const productLayerRecord = <T extends z.ZodTypeAny>(item: T) =>
  z
    .object({
      mekanik: item,
      elektronik: item,
      gomulu: item,
      uygulama: item,
    })
    .strict();

/** Yalnız metin taşıyan, anahtarları sabit bir nesne. */
function strings<K extends string>(keys: readonly K[]) {
  return z
    .object(Object.fromEntries(keys.map((k) => [k, z.string()])) as Record<K, z.ZodString>)
    .strict();
}

const VIEWER_KEYS = [
  "sampleNote", "open", "engage", "engaged", "zoomIn", "zoomOut",
  "home", "fullscreen", "annotations", "objective",
  "toolsLabel", "toolPan", "toolPolygon", "toolRect", "toolRuler",
  "deleteSelected", "clearAll", "hintPan", "hintPolygon", "hintRect",
  "hintRuler", "measureNote",
] as const;

const SIMULATOR_KEYS = [
  "powerButton", "lightButton", "on", "off", "setpoint", "actual", "heater",
  "decrease", "increase", "setKey", "presets", "presetLowMelt", "presetHighMelt",
  "presetFatty", "light", "water", "waterOk", "waterLow", "explode", "assemble",
  "statusOff", "statusHeating", "statusHolding", "statusCooling", "statusInterlock",
  "section", "sectionWrinkled", "sectionOpening", "sectionFlat", "sectionTooHot",
  "sectionNone", "slideTake", "slideRefill", "slideFlat", "slideWrinkled", "slideTooHot",
  "chartTitle", "chartTemp", "chartSet", "panelHint", "panelHintSlides", "disclaimer",
] as const;

// Form konuları; anahtarlar lib/contact/validate.ts → REQUEST_TYPE_KEY ile aynı.
const requestTypeRecord = z
  .object({
    genel: z.string(),
    urunBilgisi: z.string(),
    urunTemini: z.string(),
    teknikDestek: z.string(),
    demo: z.string(),
    distributorluk: z.string(),
    isBirligi: z.string(),
    isBasvurusu: z.string(),
    diger: z.string(),
  })
  .strict();

const productSectionSchema = z
  .object({
    heading: z.string(),
    body: z.array(z.string()).optional(),
    items: z.array(z.string()).optional(),
    // Sırası anlamlı adımlar (kullanım akışı gibi); <ol> olarak çizilir.
    steps: z.array(z.string()).optional(),
    specs: z.array(z.object({ label: z.string(), value: z.string() }).strict()).optional(),
    // Soru-cevap; sayfada <details>, yapılandırılmış veride FAQPage.
    faq: z.array(z.object({ q: z.string(), a: z.string() }).strict()).optional(),
    // Bölümün altında küçük not (kaynak, sınırlama).
    note: z.string().optional(),
  })
  .strict();
export type ProductSection = z.infer<typeof productSectionSchema>;

const productCopySchema = z
  .object({
    name: z.string(),
    // Adın altındaki kısa tür satırı (ör. "Dijital Patoloji Yazılımı").
    subtitle: z.string().optional(),
    tagline: z.string(),
    // Ürün sayfasının arama sonucu: başlık (yoksa ad) ve açıklama (yoksa tagline).
    metaTitle: z.string().optional(),
    metaDescription: z.string().optional(),
    // Paragraflar.
    description: z.array(z.string()).min(1),
    // Özellik listesinin başlığı ürüne göre değişebilir (yoksa product.featuresHeading).
    featuresHeading: z.string().optional(),
    // TODO(mock-data): gerçek spesifikasyon değil, nitel özellikler.
    features: z.array(z.string()),
    // Etkileşimin (simülatör, görüntüleyici) hemen üstünde, nasıl kullanılacağını söyleyen tek satır.
    interactionNote: z.string().optional(),
    // Ana metinden ayrı bilgilendirme kutusu (ör. tanısal kullanım sınırı).
    notice: z.string().optional(),
    // assets.gallery ile aynı sırada, görsel başına bir açıklama.
    screens: z.array(z.string()),
    // assets.compare varsa: mikroskop ↔ dijital karşılaştırmasının metinleri.
    compare: z
      .object({
        heading: z.string(),
        caption: z.string(),
        microscopeLabel: z.string(),
        digitalLabel: z.string(),
        microscopeAlt: z.string(),
        digitalAlt: z.string(),
        handle: z.string(),
      })
      .strict()
      .optional(),
    // Ürün sayfasında sergiden sonra gelen düz metin bölümleri (arama motoru ve okuyucu için).
    // Her bölüm bir h2; içinde paragraf, madde, sıralı adım, özellik tablosu ya da SSS olabilir.
    sections: z.array(productSectionSchema).optional(),
  })
  .strict();

const legalPageSchema = z
  .object({
    title: z.string(),
    legalReviewNote: z.string(),
    body: z.array(z.string()),
  })
  .strict();

export const localeContentSchema = z
  .object({
    // homeTitle: ana sayfanın arama sonucundaki başlığı (marka + ne yaptığı).
    // knowsAbout: yapılandırılmış verideki uzmanlık konuları (sayfada görünmez).
    meta: z
      .object({
        siteTitle: z.string(),
        homeTitle: z.string(),
        siteDescription: z.string(),
        // /llms.txt (yapay zekâ asistanları için özet) başlıkları.
        llms: z.object({ pages: z.string(), fullText: z.string() }).strict(),
        knowsAbout: z.array(z.string()),
      })
      .strict(),
    company: z
      .object({
        legalName: z.string(),
        shortName: z.string(),
        // Logoda "Ahtapot" yazısının altındaki küçük satır.
        brandSub: z.string(),
        // Satır satır (sokak, blok/kapı, posta kodu ve il).
        address: z.array(z.string()).min(1),
        // TODO: gerçek e-posta / telefon — boşsa render edilmez.
        email: z.string(),
        phone: z.string(),
        // Şirketi anlatan başka sitelerdeki sayfalar (yapılandırılmış veri sameAs; sayfada görünmez).
        sameAs: z.array(z.string().url()),
      })
      .strict(),
    nav: z
      .object({
        kabiliyet: z.string(),
        urunler: z.string(),
        hakkimizda: z.string(),
        iletisim: z.string(),
        cta: z.string(),
        menu: z.string(),
        close: z.string(),
        skip: z.string(),
        home: z.string(),
        localeLabel: z.string(),
        localeName: z.string(),
        themeToLight: z.string(),
        themeToDark: z.string(),
        navLabel: z.string(),
      })
      .strict(),
    hero: z
      .object({
        title: z.string(),
        lead: z.string(),
        primaryCta: z.string(),
        secondaryCta: z.string(),
        visualAlt: z.string(),
        callouts: productLayerRecord(z.string()),
      })
      .strict(),
    layers: byLayer(z.string()),
    capability: z
      .object({
        heading: z.string(),
        progressLabel: z.string(),
        // Sahnelerdeki araç arayüzlerinin (CAD, PCB, IDE, saha) etiketleri.
        visuals: z
          .object({
            cad: z
              .object({ tree: z.string(), parts: z.array(z.string()), commands: z.array(z.string()), units: z.string(), view: z.string() })
              .strict(),
            pcb: z
              .object({
                layers: z.string(),
                layerNames: z.array(z.string()),
                nets: z.array(z.string()),
                net: z.string(),
                drc: z.string(),
                drcRunning: z.string(),
                board: z.string(),
              })
              .strict(),
            ide: z
              .object({
                files: z.array(z.string()),
                watch: z.string(),
                terminal: z.string(),
                plot: z.string(),
                build: z.string(),
                flash: z.string(),
                running: z.string(),
                ok: z.string(),
              })
              .strict(),
            field: z
              .object({
                center: z.string(),
                devices: z.array(z.string()),
                online: z.string(),
                installing: z.string(),
                installed: z.string(),
                training: z.string(),
                trained: z.string(),
                calibrating: z.string(),
                calibrated: z.string(),
                updating: z.string(),
                updated: z.string(),
              })
              .strict(),
          })
          .strict(),
        items: byLayer(
          z
            .object({
              title: z.string(),
              sentence: z.string(),
              // TODO(mock-data): genel yetkinlik başlıkları, onay bekliyor.
              deliverables: z.array(z.string()),
              caption: z.string(),
              alt: z.string(),
            })
            .strict()
        ),
      })
      .strict(),
    // Ürüne özel olmayan, paylaşılan ürün arayüzü metinleri.
    product: z
      .object({
        heading: z.string(),
        statusAvailable: z.string(),
        // Bu rozet gizlenemez, küçültülemez, opsiyonel değildir.
        inDevelopmentBadge: z.string(),
        detailsCta: z.string(),
        // Satıştaki ürün: distribütör listesi (content/distributors.json) ya da boşsa iletişim formu.
        distributorCta: z.string(),
        demoCta: z.string(),
        // Ürün sayfasında: satışın distribütörler aracılığıyla yapıldığı notu.
        supply: z.object({ heading: z.string(), body: z.string() }).strict(),
        // Distribütör paneli etiketleri.
        distributors: z
          .object({ heading: z.string(), close: z.string(), phone: z.string(), email: z.string(), website: z.string() })
          .strict(),
        dragHint: z.string(),
        featuresHeading: z.string(),
        backToProducts: z.string(),
        screensHeading: z.string(),
        modelAlt: z.string(),
        viewer: strings(VIEWER_KEYS),
        simulator: strings(SIMULATOR_KEYS),
      })
      .strict(),
    // slug -> ürün metni. Yapısal alanlar content/products/*.json'da.
    products: z.record(z.string(), productCopySchema),
    about: z
      .object({
        heading: z.string(),
        // Okudukça yanan ilk paragraf; body onu izleyen paragraflar.
        lead: z.string(),
        body: z.array(z.string()),
        facts: z.array(z.object({ label: z.string(), value: z.string() }).strict()),
        pillars: z.array(z.object({ title: z.string(), text: z.string() }).strict()),
        founder: z
          .object({
            label: z.string(),
            name: z.string(),
            role: z.string(),
            bio: z.array(z.string()).min(1),
          })
          .strict(),
      })
      .strict(),
    contact: z
      .object({
        heading: z.string(),
        prompt: z.string(),
        next: z.string(),
        detailsHeading: z.string(),
        addressLabel: z.string(),
        emailLabel: z.string(),
        phoneLabel: z.string(),
        fields: z
          .object({
            name: z.string(),
            email: z.string(),
            organization: z.string(),
            requestType: z.string(),
            message: z.string(),
          })
          .strict(),
        requestTypes: requestTypeRecord,
        // Tek, sabit gönderim düğmesi (kullanıcı kararı 2026-12-23).
        submit: z.string(),
        consent: z.object({ label: z.string(), linkText: z.string() }).strict(),
        submitting: z.string(),
        // Yanıt süresi taahhüdü yok (2026-12-23); body boş kalabilir.
        success: z.object({ title: z.string(), body: z.string().optional() }).strict(),
        errors: z
          .object({
            nameRequired: z.string(),
            emailRequired: z.string(),
            emailInvalid: z.string(),
            messageRequired: z.string(),
            messageTooShort: z.string(),
            consentRequired: z.string(),
            rateLimited: z.string(),
            sendFailed: z.string(),
            generic: z.string(),
          })
          .strict(),
      })
      .strict(),
    footer: z
      .object({
        tagline: z.string(),
        kvkk: z.string(),
        privacy: z.string(),
        credits: z.string(),
        backToTop: z.string(),
        // Footer'daki belge/program logoları (media.json anahtarı). award: yapılandırılmış veride ödül/belge.
        badges: z.array(z.object({ image: z.string(), alt: z.string(), award: z.string().optional() }).strict()),
      })
      .strict(),
    // Açık lisanslı fotoğrafların atıf sayfası (footer'dan bağlantı).
    credits: z.object({ title: z.string(), intro: z.string() }).strict(),
    kvkk: legalPageSchema,
    privacy: legalPageSchema,
  })
  .strict();

export type LocaleContent = z.infer<typeof localeContentSchema>;

// ---------------------------------------------------------------------------
// content/media.json — dilden bağımsız görsel varlıkları. Alt metinler dil
// dosyalarında.
// ---------------------------------------------------------------------------

const imageSchema = z
  .object({
    src: z.string(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    // Koyu zemin sürümü (başka kurumların logoları: lacivert/siyah kısımlar açık); açık temada src.
    darkSrc: z.string().optional(),
    // Mikroskopi görüntülerinde bir pikselin fiziksel boyutu (ölçek çubuğu için).
    umPerPx: z.number().positive().optional(),
  })
  .strict();
export type MediaImage = z.infer<typeof imageSchema>;

export const mediaSchema = z
  .object({
    images: z.record(z.string(), imageSchema),
    // Tek görsel ya da ekran görüntüsü dizisi (dizi → üst üste pencereler).
    capability: byLayer(z.union([z.string(), z.array(z.string())]).nullable()),
    credits: z.array(
      z
        .object({
          title: z.string(),
          creator: z.string().nullable(),
          license: z.string(),
          licenseUrl: z.string(),
          page: z.string(),
          via: z.string(),
        })
        .strict()
    ),
  })
  .strict();
export type Media = z.infer<typeof mediaSchema>;

// ---------------------------------------------------------------------------
// content/products/*.json şeması
// ---------------------------------------------------------------------------

export const productStatusSchema = z.enum(["available", "in-development"]);
export type ProductStatus = z.infer<typeof productStatusSchema>;

// `interaction` bilinçli olarak gevşek: bilinmeyen değer build'i kırmaz,
// render katmanında gallery'ye düşer.
export const productInteractionSchema = z.string();
export type ProductInteraction = "simulator" | "turntable" | "deepzoom" | "gallery";

export const productLayerSchema = z.enum(PRODUCT_LAYERS);

const productAssetsSchema = z
  .object({
    // Ek ekran görüntüleri; açıklamaları products.<slug>.screens'te aynı sırada.
    gallery: z.array(imageSchema),
    turntable: z
      .object({
        // Gerçek 360° fotoğraf kareleri geldiğinde: framesPath + frameCount.
        framesPath: z.string().optional(),
        frameCount: z.number().int().positive().optional(),
        // Kare yokken kullanılan çizim modeli (bkz. components/device).
        model: z.string().optional(),
      })
      .strict()
      .optional(),
    // Çalışma prensibini gösteren etkileşimli simülasyon. `kind` hangi fizik
    // modelinin ve çizimin kullanılacağını seçer (bkz. products/simulator).
    // TODO(mock-data): params gerçek ürün değerleri değil, temsili.
    simulator: z
      .object({
        kind: z.string(),
        model: z.string(),
        params: z.record(z.string(), z.number()),
        // Hazır ayar: sıcaklık + simülatör metinlerindeki etiket anahtarı.
        presets: z.array(z.object({ setC: z.number(), label: z.string() }).strict()),
        // Gerçek CAD modeli (tools/cad ile SolidWorks montajından üretilir).
        // Verilirse simülatör WebGL'de bu modeli gösterir; WebGL yoksa çizim modeline düşer.
        model3d: z
          .object({
            src: z.string(),
            anchors: z.string(),
            // Yüklenirken gösterilen statik görüntü (aynı kameradan; tools/cad/README.md).
            // box: kadraj merkezine göre konum ve boyut, kap yüksekliği biriminde.
            poster: z
              .object({
                src: z.string(),
                box: z.object({ left: z.number(), top: z.number(), width: z.number(), height: z.number() }).strict(),
              })
              .strict()
              .optional(),
            parts: z.array(
              z
                .object({
                  // Parçanın web kimliğinde geçen metin (tools/cad → WEB_PARTS; ör. "govde", "dugme")
                  match: z.string(),
                  color: z.string().regex(/^#[0-9a-f]{6}$/i),
                  finish: z.enum(["paint", "metal", "plastic", "teflon", "glass", "rubber"]).default("paint"),
                  layer: z.enum(PRODUCT_LAYERS).optional(),
                  // "İçini gösterin"de parçanın kayacağı yön ve mesafe (m, Y yukarı)
                  explode: z.tuple([z.number(), z.number(), z.number()]).optional(),
                  role: z.enum(["controller", "button", "ledGlass", "heater", "container"]).optional(),
                })
                .strict()
            ),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
    deepzoom: z
      .object({
        dziPath: z.string(),
        posterPath: z.string(),
        // Gerçek slayt metadata'sı (openslide ile okundu).
        nativeObjective: z.number().positive(),
        nativeMpp: z.number().positive(),
      })
      .strict()
      .optional(),
    // Mikroskop (oküler) ↔ dijital slayt karşılaştırması: aynı kesitin
    // küçük bir görüntüsü ve gerçek piksel boyutu (ölçek çubuğu için).
    compare: imageSchema.optional(),
  })
  .strict();

export const productSchema = z
  .object({
    slug: z.string(),
    order: z.number(),
    status: productStatusSchema,
    interaction: productInteractionSchema,
    layers: z.array(productLayerSchema).min(1),
    assets: productAssetsSchema,
  })
  .strict();

export type Product = z.infer<typeof productSchema>;

// ---------------------------------------------------------------------------
// content/distributors.json — ürün başına distribütörler. Liste boşsa ürünün
// "Distribütör Bilgisi" düğmesi iletişim formunu "Ürün temini" konusuyla açar;
// bir ürüne eşleşen kayıt varsa aynı düğme listeyi panelde gösterir.
// Gerçek olmayan kayıt eklenmez.
// ---------------------------------------------------------------------------

export const distributorSchema = z
  .object({
    name: z.string().min(1),
    country: z.string().min(1),
    region: z.string().optional(),
    phone: z.string().optional(),
    email: z.string().email().optional(),
    website: z.string().url().optional(),
    // Ürün slug'ları (content/products/<slug>.json).
    products: z.array(z.string()).min(1),
  })
  .strict();
export const distributorsSchema = z.array(distributorSchema);
export type Distributor = z.infer<typeof distributorSchema>;
