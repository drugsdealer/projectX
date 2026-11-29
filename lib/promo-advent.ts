/**
 * Новогодняя подборка «Адвент-календари».
 *
 * Все тексты и сроки — здесь: страница /advent, слайд в баннере главной и лента в ленте главной
 * читают их отсюда. После endsAt баннер и лента на главной пропадают сами, страница остаётся.
 *
 * Товары попадают в подборку по подкатегории «advent» (в админке: Косметика → «Адвент-календари»).
 */

export const ADVENT_PROMO = {
  path: "/advent",
  subcategory: "advent",
  /** Пометка (badge) товаров для раздела «Новогодние подарки» на странице — ставится в админке. */
  giftBadge: "Новогодний подарок",
  title: "Адвент-календари",
  /** До какого дня (включительно, по Москве) показывать баннер и ленту на главной. */
  endsAt: "2027-01-10",
  /** Главное обещание — крупно на баннере и странице. */
  delivery: "Очень быстрая доставка",
  deliveryNote: "Привезём как можно быстрее, чтобы подарок успел к празднику",
  /** Фото для баннера и обложки страницы (наш ImageKit). */
  heroPhotos: [
    "https://ik.imagekit.io/qowmy92ny/stage/products/gallery/chanel-2025_1_zyIeVOgc5.jpg",
    "https://ik.imagekit.io/qowmy92ny/stage/products/gallery/dior-jadore-montaigne-2026_1_kp15F82e-.jpg",
    "https://ik.imagekit.io/qowmy92ny/stage/products/gallery/ysl-2025_2__3WJP00WC.jpg",
  ],
} as const;

/** Праздничная палитра подборки. */
export const ADVENT_COLORS = {
  pine: "#0F3B2E",
  pineDeep: "#071F18",
  berry: "#7A1626",
  gold: "#E2BC72",
  goldSoft: "#F3DFAE",
  cream: "#FBF6EA",
  ink: "#1B1410",
};

export function isAdventPromoActive(now: Date = new Date()) {
  const end = new Date(`${ADVENT_PROMO.endsAt}T23:59:59+03:00`);
  return now.getTime() <= end.getTime();
}

/** Сколько дней осталось до Нового года (по Москве). 0 — если праздник уже наступил. */
export function daysUntilNewYear(now: Date = new Date()) {
  const msk = new Date(now.getTime() + 3 * 3600_000);
  const year = msk.getUTCMonth() === 0 && msk.getUTCDate() <= 10 ? msk.getUTCFullYear() : msk.getUTCFullYear() + 1;
  const ny = Date.UTC(year, 0, 1) - 3 * 3600_000;
  return Math.max(0, Math.ceil((ny - now.getTime()) / 86_400_000));
}

export function pluralDays(n: number) {
  const a = n % 10, b = n % 100;
  if (a === 1 && b !== 11) return "день";
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return "дня";
  return "дней";
}

export function isAdventItem(p: { subcategory?: string | null; subCategorySlug?: string | null }) {
  return p?.subcategory === ADVENT_PROMO.subcategory || p?.subCategorySlug === ADVENT_PROMO.subcategory;
}
