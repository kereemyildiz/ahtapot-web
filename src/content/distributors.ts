import "server-only";
import raw from "../../content/distributors.json";
import { distributorsSchema, type Distributor } from "./schema";
import { getProducts } from "./products";

/**
 * content/distributors.json: ürün başına distribütörler. Yeni distribütör =
 * dosyaya bir kayıt (bkz. schema.ts → distributorSchema); kod değişikliği yok.
 * Bilinmeyen ürün slug'ı build'i kırar (yazım hatası sessizce kaybolmasın).
 */
const distributors: Distributor[] = distributorsSchema.parse(raw);

const slugs = new Set(getProducts().map((p) => p.slug));
for (const d of distributors) {
  const unknown = d.products.filter((s) => !slugs.has(s));
  if (unknown.length > 0) {
    throw new Error(`content/distributors.json: "${d.name}" bilinmeyen ürüne bağlı: ${unknown.join(", ")}`);
  }
}

/** Bir ürünü satan distribütörler (yoksa boş dizi). */
export function getDistributorsFor(slug: string): Distributor[] {
  return distributors.filter((d) => d.products.includes(slug));
}
