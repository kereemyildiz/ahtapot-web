"use client";

import type { MouseEvent } from "react";
import Link from "next/link";
import { Icon } from "@/components/brand/Icon";
import type { AppLocale } from "@/i18n/routing";
import { localeHref } from "@/i18n/href";
import type { Distributor, Product } from "@/content/schema";
import { ProductInteractionView, type InteractionLabels } from "./ProductInteractionView";
import { useLenisContext } from "@/components/providers/LenisContext";
import { selectContactType } from "@/lib/contact/request";
import type { RequestType } from "@/lib/contact/validate";
import { DistributorPanel, type DistributorLabels } from "./DistributorPanel";
import dynamic from "next/dynamic";
import type { CompareCopy } from "./ScopeCompare";

// Karşılaştırma ürünün altında: ilk yüklemeye girmesin.
const ScopeCompare = dynamic(() => import("./ScopeCompare").then((m) => m.ScopeCompare), {
  ssr: false,
  loading: () => <div className="aspect-[4/3] bg-black" />,
});

export type ExhibitCopy = {
  name: string;
  subtitle?: string;
  tagline: string;
  description: string[];
  featuresHeading?: string;
  features: string[];
  /** Etkileşimin üstünde, nasıl kullanılacağını söyleyen satır. */
  interactionNote?: string;
  /** Ana metinden ayrı bilgilendirme (ör. tanısal kullanım sınırı). */
  notice?: string;
  /** assets.compare varsa: mikroskop ↔ dijital karşılaştırmasının metinleri. */
  compare?: CompareCopy;
};

export type ExhibitUi = {
  statusAvailable: string;
  inDevelopmentBadge: string;
  detailsCta: string;
  distributorCta: string;
  demoCta: string;
  featuresHeading: string;
  supply: { heading: string; body: string };
  distributors: DistributorLabels;
  interaction: InteractionLabels;
};

type ProductExhibitProps = {
  locale: AppLocale;
  product: Product;
  copy: ExhibitCopy;
  ui: ExhibitUi;
  /** Bu ürünü satan distribütörler (content/distributors.json). */
  distributors: Distributor[];
  flip?: boolean;
  headingLevel?: "h1" | "h2" | "h3";
  showDetailsLink?: boolean;
};

/**
 * Tek ürün, ışıklı bir sergi objesi gibi. Her şey veriden türer: rozet ve
 * birincil düğme `status`'tan, etkileşim `interaction`'dan. Satıştaki ürünün
 * düğmesi "Distribütör Bilgisi": eşleşen distribütör varsa listeyi açar,
 * yoksa iletişim formunu "Ürün temini" konusuyla açar. Geliştirilen ürünün
 * düğmesi "Demo Talebi". (Katman çipleri 2026-12-23'te kaldırıldı; `layers`
 * verisi şemada duruyor.)
 */
export function ProductExhibit({
  locale,
  product,
  copy,
  ui,
  distributors,
  flip = false,
  headingLevel: Heading = "h3",
  showDetailsLink = true,
}: ProductExhibitProps) {
  const inDevelopment = product.status === "in-development";
  const requestType: RequestType = inDevelopment ? "demo" : "urun-temini";
  const showPanel = !inDevelopment && distributors.length > 0;
  const showSupply = !showDetailsLink && !inDevelopment;
  const { scrollToId } = useLenisContext();

  // Ana sayfada form aynı sayfada: konuyu seç, forma kaydır. Detay
  // sayfasında bağlantı ana sayfaya ?tur= ile gider.
  const onRequest = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!document.getElementById("iletisim")) return;
    e.preventDefault();
    selectContactType(requestType);
    scrollToId("iletisim");
  };

  return (
    <article id={`urun-${product.slug}`}>
      <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
        <div data-reveal="" className={`lg:col-span-7 ${flip ? "lg:order-2" : ""}`}>
          {copy.interactionNote && <p className="mb-4 max-w-[60ch] text-body text-ink/90">{copy.interactionNote}</p>}
          <ProductInteractionView product={product} labels={ui.interaction} />
        </div>

        <div className={`lg:sticky lg:top-[calc(var(--header-h)+2.5rem)] lg:col-span-5 ${flip ? "lg:order-1" : ""}`}>
          <div data-reveal="">
            {inDevelopment ? (
              // Gizlenemez, küçültülemez, opsiyonel değildir.
              <span className="inline-flex items-center gap-2 bg-field px-3 py-1.5 text-small font-semibold text-field-ink shadow-[inset_0_0_0_1px_var(--color-field-line)]">
                <span className="size-2 bg-eosin" aria-hidden="true" />
                {ui.inDevelopmentBadge}
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 bg-surface-2 px-3 py-1.5 text-small font-semibold text-ink">
                <span className="size-2 bg-accent" aria-hidden="true" />
                {ui.statusAvailable}
              </span>
            )}
            <div className="mt-6 border-l-[3px] border-brand pl-5">
              <Heading className="font-display text-[clamp(2.1rem,1.4rem+2vw,3.25rem)] font-semibold leading-[1.02] tracking-[-0.035em] text-balance">
                {copy.name}
              </Heading>
              {copy.subtitle && <p className="mt-3 text-body font-medium text-ink/90">{copy.subtitle}</p>}
              <p className="mt-4 text-lead leading-snug text-muted">{copy.tagline}</p>
            </div>
          </div>

          <div data-reveal="" className="mt-8 space-y-4">
            {copy.description.map((p) => (
              <p key={p} className="text-body text-ink/90">
                {p}
              </p>
            ))}
          </div>

          {copy.notice && (
            <p data-reveal="" role="note" className="mt-6 border-l-2 border-periwinkle/40 pl-4 text-small text-muted">
              {copy.notice}
            </p>
          )}

          <div data-reveal="" className="mt-8">
            <p className="text-small text-muted">{copy.featuresHeading ?? ui.featuresHeading}</p>
            <ul className="mt-3 grid gap-2">
              {copy.features.map((f) => (
                <li key={f} className="flex gap-3 text-body">
                  <span className="mt-[0.6em] size-1.5 shrink-0 bg-accent" aria-hidden="true" />
                  {f}
                </li>
              ))}
            </ul>
          </div>

          {/* Ürün sayfasında: satış distribütörler aracılığıyla (yalnız satıştaki ürün). */}
          {showSupply && (
            <div data-reveal="" className="mt-10">
              <p className="font-display text-[1.25rem] font-medium tracking-[-0.02em]">{ui.supply.heading}</p>
              <p className="mt-2 max-w-[44ch] text-body text-ink/90">{ui.supply.body}</p>
            </div>
          )}

          <div data-reveal="" className={`${showSupply ? "mt-6" : "mt-10"} flex flex-wrap gap-3`}>
            {showPanel ? (
              <DistributorPanel label={ui.distributorCta} productName={copy.name} distributors={distributors} labels={ui.distributors} />
            ) : (
              <Link
                href={localeHref(locale, `/?tur=${requestType}#iletisim`)}
                onClick={onRequest}
                className="btn btn-primary group"
              >
                {inDevelopment ? ui.demoCta : ui.distributorCta}
                <Icon name="arrowRight" className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={2} />
              </Link>
            )}
            {showDetailsLink && (
              <Link href={localeHref(locale, `/urunler/${product.slug}`)} className="btn btn-quiet">
                {ui.detailsCta}
                {/* Bağlantı metni ürünün adını da taşısın: ekran okuyucu ve arama motoru "Ürünü İncele" değil, hangi ürün olduğunu okur. */}
                <span className="sr-only">: {copy.name}</span>
                <Icon name="arrowUpRight" className="size-4" strokeWidth={2} />
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Ürün verisinde karşılaştırma varsa (assets.compare): mikroskop ↔ dijital. */}
      {product.assets.compare && copy.compare ? (
        <div className="mt-[clamp(4rem,8vw,7rem)] grid gap-6 lg:grid-cols-12 lg:items-end lg:gap-12">
          <div data-reveal="" className={`lg:col-span-7 ${flip ? "lg:order-2" : ""}`}>
            <ScopeCompare image={product.assets.compare} copy={copy.compare} />
          </div>
          <div data-reveal="" className={`lg:col-span-4 ${flip ? "lg:order-1" : "lg:col-start-9"}`}>
            <p className="font-display text-[clamp(1.5rem,1.1rem+1.2vw,2.25rem)] font-medium leading-[1.1] tracking-[-0.03em]">
              {copy.compare.heading}
            </p>
            <p className="mt-4 max-w-[38ch] text-body leading-relaxed text-ink/90">{copy.compare.caption}</p>
          </div>
        </div>
      ) : null}
    </article>
  );
}
