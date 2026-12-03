import { Suspense } from "react";
import type { Metadata } from "next";
import HomeClient from "./HomeClient";
import { safeJsonLd } from "@/lib/json-ld";
import { getActiveStories } from "@/lib/stories";
import { getHomeCatalog } from "@/lib/home-catalog";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://stagestore.app";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Stage Store — оригинальная брендовая одежда и обувь",
  description:
    "Оригинальные кроссовки, одежда, сумки, парфюм и аксессуары известных брендов. Проверяем подлинность, быстро доставляем по Москве и всей России.",
  alternates: {
    canonical: SITE_URL,
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    title: "Stage Store — оригинальная брендовая одежда и обувь",
    description:
      "Оригинальные кроссовки, одежда, сумки и парфюм известных брендов. Быстрая доставка по Москве и всей России.",
    images: [{ url: "/og-cat.png", width: 600, height: 600, alt: "Stage Store — логотип с котом" }],
  },
  twitter: {
    card: "summary",
    title: "Stage Store — оригинальная брендовая одежда и обувь",
    description: "Оригинальные кроссовки, одежда, сумки и парфюм известных брендов. Быстрая доставка по Москве и всей России.",
    images: ["/og-cat.png"],
  },
};

const homeJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${SITE_URL}/#homepage`,
  url: SITE_URL,
  name: "Stage Store — оригинальная брендовая одежда и обувь",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#organization` },
  description:
    "Интернет-магазин оригинальной брендовой одежды, обуви, сумок, парфюма и аксессуаров с доставкой по Москве и всей России.",
  hasPart: [
    { "@type": "CollectionPage", name: "Premium коллекция", url: `${SITE_URL}/premium` },
    { "@type": "CollectionPage", name: "Sale", url: `${SITE_URL}/sale` },
    { "@type": "CollectionPage", name: "Обувь", url: `${SITE_URL}/category/footwear` },
    { "@type": "CollectionPage", name: "Одежда", url: `${SITE_URL}/category/clothes` },
    { "@type": "CollectionPage", name: "Сумки", url: `${SITE_URL}/category/bags` },
    { "@type": "CollectionPage", name: "Аксессуары", url: `${SITE_URL}/category/accessories` },
    { "@type": "CollectionPage", name: "Парфюмерия", url: `${SITE_URL}/category/fragrance` },
  ],
  significantLink: [
    `${SITE_URL}/premium`,
    `${SITE_URL}/sale`,
    `${SITE_URL}/category/footwear`,
    `${SITE_URL}/category/clothes`,
    `${SITE_URL}/category/bags`,
    `${SITE_URL}/category/accessories`,
    `${SITE_URL}/category/fragrance`,
  ],
  breadcrumb: {
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Главная", item: SITE_URL },
    ],
  },
  mainEntity: {
    "@type": "ItemList",
    name: "Главные разделы Stage Store",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Premium", url: `${SITE_URL}/premium` },
      { "@type": "ListItem", position: 2, name: "Sale", url: `${SITE_URL}/sale` },
      { "@type": "ListItem", position: 3, name: "Обувь", url: `${SITE_URL}/category/footwear` },
      { "@type": "ListItem", position: 4, name: "Одежда", url: `${SITE_URL}/category/clothes` },
      { "@type": "ListItem", position: 5, name: "Сумки", url: `${SITE_URL}/category/bags` },
      { "@type": "ListItem", position: 6, name: "Аксессуары", url: `${SITE_URL}/category/accessories` },
      { "@type": "ListItem", position: 7, name: "Парфюмерия", url: `${SITE_URL}/category/fragrance` },
    ],
  },
};

export default async function Page() {
  // Каталог для подборок кладём прямо в страницу — главная не ждёт отдельной загрузки.
  const [initialStories, initialProducts] = await Promise.all([
    getActiveStories().catch(() => []),
    getHomeCatalog().catch(() => null),
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(homeJsonLd) }}
      />
      <Suspense
        fallback={
          <div className="hero-bleed-top min-h-[100svh] w-screen bg-black" aria-hidden="true" />
        }
      >
        <HomeClient initialStories={initialStories} initialProducts={initialProducts} />
      </Suspense>
    </>
  );
}
