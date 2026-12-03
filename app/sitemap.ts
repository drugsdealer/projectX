import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { productPath } from "@/lib/product-url";

export const revalidate = 3600; // regenerate sitemap every hour

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://stagestore.app";

  // Main navigation pages — high priority for sitelinks
  const mainSections: MetadataRoute.Sitemap = [
    { url: siteUrl, lastModified: new Date(), changeFrequency: "daily", priority: 1.0 },
    { url: `${siteUrl}/premium`, lastModified: new Date(), changeFrequency: "daily", priority: 0.74 },
    { url: `${siteUrl}/sale`, lastModified: new Date(), changeFrequency: "daily", priority: 0.73 },
    { url: `${siteUrl}/category/footwear`, lastModified: new Date(), changeFrequency: "daily", priority: 0.72 },
    { url: `${siteUrl}/category/clothes`, lastModified: new Date(), changeFrequency: "daily", priority: 0.72 },
    { url: `${siteUrl}/category/bags`, lastModified: new Date(), changeFrequency: "daily", priority: 0.7 },
    { url: `${siteUrl}/category/accessories`, lastModified: new Date(), changeFrequency: "daily", priority: 0.7 },
    { url: `${siteUrl}/category/fragrance`, lastModified: new Date(), changeFrequency: "daily", priority: 0.68 },
    { url: `${siteUrl}/category/cosmetics`, lastModified: new Date(), changeFrequency: "daily", priority: 0.68 },
    { url: `${siteUrl}/category/headwear`, lastModified: new Date(), changeFrequency: "daily", priority: 0.66 },
  ];

  const staticPages: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/brands`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.7 },
    { url: `${siteUrl}/concierge`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.5 },
    { url: `${siteUrl}/premium/why`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.5 },
    { url: `${siteUrl}/shipping`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.4 },
    { url: `${siteUrl}/returns`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.4 },
    { url: `${siteUrl}/contacts`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.4 },
    { url: `${siteUrl}/about`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.4 },
    { url: `${siteUrl}/size-guide`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.3 },
    { url: `${siteUrl}/rimowa-x-maison-margiela`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.6 },
    { url: `${siteUrl}/stone-island`, lastModified: new Date(), changeFrequency: "daily", priority: 0.7 },
    { url: `${siteUrl}/beauty-week`, lastModified: new Date(), changeFrequency: "daily", priority: 0.7 },
    { url: `${siteUrl}/advent`, lastModified: new Date(), changeFrequency: "daily", priority: 0.7 },
  ];

  // Products
  let productPages: MetadataRoute.Sitemap = [];
  try {
    const products = await prisma.product.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, updatedAt: true, premium: true, imageUrl: true, Brand: { select: { name: true } } },
      orderBy: { updatedAt: "desc" },
      take: 5000,
    });
    productPages = products.flatMap((p) => {
      return [{
        url: `${siteUrl}${productPath({ id: p.id, name: p.name, brandName: p.Brand?.name })}`,
        lastModified: p.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.55,
        // Фото товара — для поиска по картинкам Google и Яндекса
        ...(p.imageUrl && /^https?:\/\//.test(p.imageUrl) ? { images: [p.imageUrl] } : {}),
      }];
    });
  } catch {}

  // Brands
  let brandPages: MetadataRoute.Sitemap = [];
  try {
    const brands = await prisma.brand.findMany({
      where: { deletedAt: null },
      select: { slug: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: 500,
    });
    brandPages = brands.map((b) => ({
      url: `${siteUrl}/brand/${b.slug}`,
      lastModified: b.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.46,
    }));
  } catch {}

  // Categories (exclude ones already in mainSections)
  const mainCategorySlugs = new Set(["footwear", "clothes", "bags", "accessories", "fragrance", "headwear"]);
  let categoryPages: MetadataRoute.Sitemap = [];
  try {
    const categories = await prisma.category.findMany({
      select: { slug: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: 200,
    });
    categoryPages = categories
      .filter((c) => !mainCategorySlugs.has(c.slug))
      .map((c) => ({
        url: `${siteUrl}/category/${c.slug}`,
        lastModified: c.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.42,
      }));
  } catch {}

  return [...mainSections, ...staticPages, ...productPages, ...brandPages, ...categoryPages];
}
