// Каталог для поиска: все товары держим в памяти сервера и обновляем раз в 2 минуты.
// Товаров сотни — загрузка занимает доли секунды, а поиск по памяти мгновенный.

import { prisma } from "@/lib/prisma";
import { buildSearchCatalog, type RawSearchProduct, type SearchCatalog } from "./engine";

const TTL_MS = 120_000;

let cached: SearchCatalog | null = null;
let loading: Promise<SearchCatalog> | null = null;

async function loadCatalog(): Promise<SearchCatalog> {
  const [products, brands] = await Promise.all([
    prisma.product.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        price: true,
        oldPrice: true,
        imageUrl: true,
        images: true,
        description: true,
        available: true,
        premium: true,
        badge: true,
        gender: true,
        subcategory: true,
        sizeType: true,
        article: true,
        collabBrandIds: true,
        createdAt: true,
        brandId: true,
        Brand: { select: { id: true, name: true, slug: true, logoUrl: true } },
        Category: { select: { name: true, slug: true } },
        Color: { select: { name: true } },
      },
    }),
    prisma.brand.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, slug: true, logoUrl: true },
    }),
  ]);
  return buildSearchCatalog(products as unknown as RawSearchProduct[], brands);
}

function refresh(): Promise<SearchCatalog> {
  if (!loading) {
    loading = loadCatalog()
      .then((catalog) => {
        cached = catalog;
        return catalog;
      })
      .finally(() => {
        loading = null;
      });
  }
  return loading;
}

export async function getSearchCatalog(): Promise<SearchCatalog> {
  if (cached) {
    if (Date.now() - cached.builtAt > TTL_MS) refresh().catch(() => {}); // старый каталог отдаём сразу, новый — в фоне
    return cached;
  }
  return refresh();
}
