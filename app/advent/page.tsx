import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { withDbRetry } from "@/lib/db-retry";
import { safeJsonLd } from "@/lib/json-ld";
import { productPath } from "@/lib/product-url";
import { ADVENT_PROMO } from "@/lib/promo-advent";
import AdventClient, { type AdventItem } from "./AdventClient";

export const revalidate = 300;

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://stagestore.app";
const URL_PATH = ADVENT_PROMO.path;
const OG_IMAGE = "https://ik.imagekit.io/qowmy92ny/stage/products/gallery/loccitane-2025_2_ZYcEejgJe.jpg?tr=w-1200,h-630,c-at_max,f-jpg";
const TITLE = "Адвент-календари 2025 — купить оригинал с быстрой доставкой";
const DESCRIPTION =
  "Новогодние адвент-календари любимых брендов. Только оригинал, очень быстрая доставка по России, по Москве — бесплатно.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}${URL_PATH}` },
  openGraph: {
    type: "website",
    url: `${SITE_URL}${URL_PATH}`,
    title: "Адвент-календари — Stage Store",
    description: DESCRIPTION,
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: "Адвент-календари", type: "image/jpeg" }],
  },
  twitter: { card: "summary_large_image", title: "Адвент-календари — Stage Store", description: DESCRIPTION, images: [OG_IMAGE] },
  robots: { index: true, follow: true },
};

async function loadItems(where: Record<string, unknown>, label: string): Promise<AdventItem[]> {
  const rows = await withDbRetry(
    () =>
      prisma.product.findMany({
        where: { deletedAt: null, available: true, ...where },
        orderBy: [{ price: "asc" }, { id: "desc" }],
        select: {
          id: true,
          name: true,
          price: true,
          oldPrice: true,
          imageUrl: true,
          images: true,
          material: true,
          Brand: { select: { name: true } },
        },
      }),
    { retries: 2, timeoutMs: 10000, label }
  ).catch(() => []);

  return rows.map((p) => {
    const brand = p.Brand?.name ?? "";
    const price = Math.round(p.price ?? 0);
    return {
      id: p.id,
      name: p.name,
      brandName: brand,
      price,
      oldPrice: p.oldPrice && p.oldPrice > price ? Math.round(p.oldPrice) : null,
      images: Array.from(new Set([p.imageUrl, ...(p.images ?? [])].filter(Boolean) as string[])).slice(0, 2),
      inside: p.material ?? null,
      href: productPath({ id: p.id, name: p.name, brand }),
    };
  });
}

export default async function AdventPage() {
  const [items, gifts] = await Promise.all([
    loadItems({ subcategory: ADVENT_PROMO.subcategory }, "advent products"),
    loadItems({ badge: ADVENT_PROMO.giftBadge, NOT: { subcategory: ADVENT_PROMO.subcategory } }, "advent gifts"),
  ]);
  const all = [...items, ...gifts];
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${ADVENT_PROMO.title} — Stage Store`,
    url: `${SITE_URL}${URL_PATH}`,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: all.length,
      itemListElement: all.map((it, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE_URL}${it.href}`, name: it.name })),
    },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <AdventClient items={items} gifts={gifts} />
    </>
  );
}
