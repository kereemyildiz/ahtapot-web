import "server-only";
import { getTranslations } from "next-intl/server";
import type { Product } from "@/content/schema";
import type { ExhibitCopy, ExhibitUi } from "./ProductExhibit";
import type { InteractionLabels } from "./ProductInteractionView";

/** Ürün sergisinin ihtiyaç duyduğu tüm metinleri içerikten toplar. */
export async function getExhibitUi(): Promise<ExhibitUi> {
  const t = await getTranslations("product");

  return {
    statusAvailable: t("statusAvailable"),
    inDevelopmentBadge: t("inDevelopmentBadge"),
    detailsCta: t("detailsCta"),
    distributorCta: t("distributorCta"),
    demoCta: t("demoCta"),
    featuresHeading: t("featuresHeading"),
    supply: t.raw("supply") as ExhibitUi["supply"],
    distributors: t.raw("distributors") as ExhibitUi["distributors"],
    interaction: {
      dragHint: t("dragHint"),
      modelAlt: t("modelAlt"),
      screens: [],
      viewer: t.raw("viewer") as InteractionLabels["viewer"],
      simulator: t.raw("simulator") as InteractionLabels["simulator"],
    },
  };
}

export async function getExhibitCopy(product: Product): Promise<ExhibitCopy & { screens: string[] }> {
  const t = await getTranslations("products");
  const opt = (key: string) => (t.has(`${product.slug}.${key}`) ? t(`${product.slug}.${key}`) : undefined);
  return {
    name: t(`${product.slug}.name`),
    subtitle: opt("subtitle"),
    tagline: t(`${product.slug}.tagline`),
    description: t.raw(`${product.slug}.description`) as string[],
    featuresHeading: opt("featuresHeading"),
    features: t.raw(`${product.slug}.features`) as string[],
    interactionNote: opt("interactionNote"),
    notice: opt("notice"),
    screens: t.raw(`${product.slug}.screens`) as string[],
    compare: t.has(`${product.slug}.compare`) ? (t.raw(`${product.slug}.compare`) as ExhibitCopy["compare"]) : undefined,
  };
}
