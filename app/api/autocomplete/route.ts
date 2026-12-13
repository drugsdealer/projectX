import { NextRequest, NextResponse } from "next/server";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
import { getSearchCatalog } from "@/lib/search/catalog";
import { searchCatalog, suggestBrands } from "@/lib/search/engine";

const CACHE_HEADERS = {
  "Cache-Control": "public, max-age=15, s-maxage=60, stale-while-revalidate=120",
};

// Подсказки под строкой поиска: тот же поиск, что и на странице /search (lib/search/engine),
// только первые 6 товаров. Последнее слово может быть недописанным («пухо» → пуховики).
export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = await rateLimit(`autocomplete:${ip}`, 60, 60_000);
  if (!rl.ok) {
    return NextResponse.json({ products: [], brands: [], suggestions: [] }, { status: 429 });
  }

  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  if (q.length < 2) {
    return NextResponse.json({ products: [], brands: [], suggestions: [] });
  }

  try {
    const catalog = await getSearchCatalog();
    const result = searchCatalog(catalog, q, { take: 6, relatedTake: 6, partial: true });
    const list = result.items.length ? result.items : result.related;

    const products = list.slice(0, 6).map((d) => {
      const p = d.raw;
      const images = Array.isArray(p.images) ? p.images.filter(Boolean) : [];
      return {
        id: String(p.id),
        name: p.name,
        price: p.price ?? null,
        brandName: p.Brand?.name ?? null,
        imageUrl: (typeof p.imageUrl === "string" && p.imageUrl) || images[0] || null,
      };
    });

    const brandRows = [...(result.brand ? [result.brand] : []), ...suggestBrands(catalog, q, 3)];
    const brands = brandRows
      .filter((b, i) => brandRows.findIndex((x) => x.id === b.id) === i)
      .slice(0, 3)
      .map((b) => ({ name: b.name, slug: b.slug, logoUrl: b.logoUrl ?? null }));

    const suggestions: Array<{ label: string; query: string }> = [];
    if (result.corrected) suggestions.push({ label: `Искать: ${result.corrected}`, query: result.corrected });
    if (!result.items.length && result.related.length && result.note) {
      suggestions.push({ label: `${result.note} Показать похожее`, query: q });
    }
    if (!products.length) suggestions.push({ label: `Все результаты для «${q}»`, query: q });

    return NextResponse.json({ products, brands, suggestions }, { headers: CACHE_HEADERS });
  } catch {
    console.error("GET /api/autocomplete failed");
    return NextResponse.json({ products: [], brands: [], suggestions: [] }, { status: 500 });
  }
}
