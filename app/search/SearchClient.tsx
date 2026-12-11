
'use client';

// ✅ UPDATED: categories-clean-selection-v3

import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useUser } from '@/user/UserContext';
import { getOrCreateEventsSessionId, trackShopEvent } from '@/lib/events-client';
import { getOptimizedImageUrl, shouldBypassNextImageOptimization, toProxiedImageUrl } from '@/lib/media';
import { productPath } from '@/lib/product-url';
import { canUseOptionalClientData } from '@/lib/privacy-consent';
import { COMPANY } from '@/lib/company';
import { useTrackSearch } from "@/hooks/useTrackBehavior";

// -------------------- Data models --------------------

type ResultItem = {
  id: string;
  name: string;
  price: number | null;
  brandName: string | null;
  brandSlug?: string | null;
  brandLogo?: string | null;
  imageUrl: string | null;
  images?: string[];
};

type BrandHit = {
  name: string;
  slug?: string | null;
  logoUrl?: string | null;
  count?: number;
};


type HistoryItem = { q: string; ts: number };

type FacetSubcategory = { name: string; count: number };
type FacetCategory = { name: string; slug?: string; count: number };

// «Найдено: 1 товар / 3 товара / 12 товаров»
function formatFoundCount(n: number) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  const word = mod10 === 1 && mod100 !== 11 ? 'товар' : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'товара' : 'товаров';
  return `Найдено: ${n} ${word}`;
}

const ResultGrid = memo(function ResultGrid({ items }: { items: ResultItem[] }) {
  return (
    // Компактная сетка: на компьютере до 6 карточек в ряд, фото целиком (раньше 4 огромные обрезанные).
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
      {items.map((p) => {
        const src = p.imageUrl ? getOptimizedImageUrl(p.imageUrl, { width: 480, quality: 78 }) : null;
        return (
          <Link
            key={p.id}
            href={productPath({ id: p.id, name: p.name, brandName: p.brandName })}
            className="group overflow-hidden rounded-2xl border border-black/10 bg-white transition hover:shadow-[0_12px_32px_rgba(0,0,0,0.08)]"
          >
            <div className="relative aspect-square bg-white">
              {src ? (
                <Image
                  src={src}
                  alt={p.name}
                  fill
                  sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 18vw"
                  unoptimized={shouldBypassNextImageOptimization(src)}
                  className="object-contain p-3 transition group-hover:scale-[1.03]"
                />
              ) : null}
            </div>
            <div className="px-3 pb-3 pt-1">
              {p.brandName ? <div className="truncate text-[11px] text-black/50">{p.brandName}</div> : null}
              <div className="mt-0.5 line-clamp-2 text-[13px] font-semibold leading-snug">{p.name}</div>
              {typeof p.price === 'number' && p.price > 0 ? (
                <div className="mt-1.5 text-[13px] font-bold">от {p.price.toLocaleString('ru-RU')} ₽</div>
              ) : (
                <div className="mt-1.5 text-xs text-black/50">Цена по запросу</div>
              )}
            </div>
          </Link>
        );
      })}
    </div>
  );
});

// Нет нужной вещи — привозим под заказ (выкупаем у официальных продавцов, как и остальной каталог).
function OrderOnRequest({ query, compact = false }: { query: string; compact?: boolean }) {
  return (
    <div className={`${compact ? 'mt-6' : 'mt-4'} flex flex-col gap-3 rounded-2xl bg-black/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between`}>
      <div className="text-sm leading-snug text-black/70">
        <span className="font-semibold text-black">Не нашли нужное?</span> Привезём под заказ — напишите, что ищете{query ? ` («${query}»)` : ''}, подберём и назовём цену.
      </div>
      <a
        href={COMPANY.telegramUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-black px-5 text-sm font-semibold text-white transition hover:bg-black/85"
      >
        Написать в Telegram
      </a>
    </div>
  );
}

// -------------------- Constants --------------------

type Category = { title: string; subtitle: string; href: string; key?: string };
const CATEGORIES: Category[] = [
  { title: 'Обувь', subtitle: 'Sneakers · Boots · Loafers', href: '/category/footwear' },
  { title: 'Одежда', subtitle: 'Outerwear · Knit · Denim', href: '/category/clothes' },
  { title: 'Сумки', subtitle: 'Totes · Crossbody · Clutches', href: '/category/bags' },
  { title: 'Аксессуары', subtitle: 'Jewelry · Belts · Glasses', href: '/category/accessories' },
  { title: 'Парфюм', subtitle: 'EDP · EDT · Niche', href: '/category/fragrance' },
  { title: 'Головные уборы', subtitle: 'Caps · Beanies · Hats', href: '/category/headwear' },
];

const GHOST_QUERIES = [
  'Nike Air Force 1',
  'Jordan 4 Retro',
  'Кроссовки New Balance 530',
  'Лоферы Gucci',
  'Сумка Jacquemus',
  'Пальто Max Mara',
  "Джинсы Levi's 501",
  'Очки Ray-Ban',
  'Парфюм Byredo',
  'Худи Fear of God',
  'Кепка Supreme',
  'Ботинки Dr. Martens',
  'Рюкзак Nike ACG',
  'Браслет Cartier',
  'Кардхолдер Bottega',
  'Кроссовки Salomon XT-6',
  'Свитер Acne Studios',
];

type Promo = { title: string; desc: string; href: string; tag: string };
const PROMOS: Promo[] = [
  { title: 'Sale до -30%', desc: 'Подборка недели — успей забрать размер.', href: '/sale', tag: 'SALE' },
  { title: 'Premium selection', desc: 'Капсульные вещи и редкие позиции.', href: '/premium', tag: 'PREMIUM' },
  { title: 'Новинки', desc: 'Только что добавили — свежие релизы.', href: '/search?tag=new', tag: 'NEW' },
  { title: 'Топ недели', desc: 'Самое популярное — по просмотрам и покупкам.', href: '/search?tag=top', tag: 'TOP' },
  { title: 'Редкие размеры', desc: 'Собрали позиции, которые редко появляются.', href: '/search?tag=rare', tag: 'RARE' },
  { title: 'Подарки', desc: 'Аксессуары и идеи для подарка — быстро и красиво.', href: '/search?tag=gifts', tag: 'GIFT' },
  { title: 'Дропы', desc: 'Подборка по свежим релизам и лимиткам.', href: '/search?tag=drops', tag: 'DROP' },
];

const CATEGORY_VISUALS: Record<string, { icon: string; helper: string; image?: string; imageMen?: string; imageWomen?: string; gradient: string }> = {
  обувь: {
    icon: 'SH',
    helper: 'Кроссовки, ботинки, лоферы',
    image: 'https://ik.imagekit.io/qowmy92ny/2026-05-21%2013.44.01%20(1).png',
    imageMen: 'https://ik.imagekit.io/qowmy92ny/Maison_Margiela_Replica_German_Army_Trainer_GATs_3.png',
    imageWomen: 'https://ik.imagekit.io/qowmy92ny/1183C102_701_SR_LT_GLB_mzfg0G0_B.webp',
    gradient: 'from-amber-500 to-orange-600',
  },
  одежда: {
    icon: 'CL',
    helper: 'Худи, трикотаж, верхняя одежда',
    image: 'https://ik.imagekit.io/qowmy92ny/2026-05-21%2017.16.01.jpg?updatedAt=1779373031270',
    imageMen: 'https://ik.imagekit.io/qowmy92ny/stage/products/0256699_mountain-hoodie_fIsJ0LTYG.webp',
    imageWomen: 'https://ik.imagekit.io/qowmy92ny/stage/products/RP01F6701_LSV_09_01_5xDciTCyu.webp',
    gradient: 'from-slate-700 to-slate-900',
  },
  сумки: {
    icon: 'BG',
    helper: 'Tote, crossbody, shoulder bags',
    image: 'https://ik.imagekit.io/qowmy92ny/2026-05-21%2013.43.43.jpg',
    imageMen: 'https://ik.imagekit.io/qowmy92ny/stage/products/Y-3_Nylon_Sacoche_Black_JI9153_01_standard-no-bg_knvVzCcMM.png',
    imageWomen: 'https://ik.imagekit.io/qowmy92ny/stage/products/s54wd0043-p4313-t8013-0_3SGHrazEk.png',
    gradient: 'from-emerald-600 to-teal-800',
  },
  аксессуары: {
    icon: 'AC',
    helper: 'Очки, ремни, украшения',
    image: 'https://ik.imagekit.io/qowmy92ny/2026-05-21%2013.43.49.jpg',
    gradient: 'from-yellow-400 to-amber-600',
  },
  парфюм: {
    icon: 'PF',
    helper: 'Ниша, EDP, повседневные ароматы',
    image: 'https://ik.imagekit.io/qowmy92ny/2026-05-21%2013.43.55.png',
    gradient: 'from-rose-500 to-pink-700',
  },
  головные: {
    icon: 'HD',
    helper: 'Кепки, шапки, панамы',
    gradient: 'from-stone-600 to-stone-900',
  },
};

const DEFAULT_CATEGORY_VISUAL: { icon: string; helper: string; image?: string; imageMen?: string; imageWomen?: string; gradient: string } = {
  icon: 'ST',
  helper: 'Категория каталога',
  gradient: 'from-gray-700 to-gray-900',
};

// Subcategory-level overrides (more specific than main category)
const SUBCATEGORY_VISUALS: Record<string, { image: string; imageMen?: string; imageWomen?: string; gradient: string; objectPosition?: string; objectFit?: 'cover' | 'contain' }> = {
  туфли: {
    image: 'https://ik.imagekit.io/qowmy92ny/image_4_00daa105-9273-481f-9648-879cc34dcdd6.png',
    imageMen: 'https://ik.imagekit.io/qowmy92ny/image_4_00daa105-9273-481f-9648-879cc34dcdd6.png',
    gradient: 'from-amber-500 to-orange-600',
  },
  кроссовки: {
    image: 'https://ik.imagekit.io/qowmy92ny/2026-06-23%2017.56.16.png',
    imageMen: 'https://ik.imagekit.io/qowmy92ny/stage/products/0288766_jumbolace-sneaks_4XpcTe_Yi.webp',
    imageWomen: 'https://ik.imagekit.io/qowmy92ny/1183C102_701_SR_LT_GLB_mzfg0G0_B.webp',
    gradient: 'from-amber-500 to-orange-600',
  },
  худи: {
    image: 'https://ik.imagekit.io/qowmy92ny/fd9ec34849adf62b33e919768ce99812.png',
    imageMen: 'https://ik.imagekit.io/qowmy92ny/stage/products/0256699_mountain-hoodie_fIsJ0LTYG.webp',
    imageWomen: 'https://ik.imagekit.io/qowmy92ny/stage/products/DS01F4121_F_51_01_GnDMxWX-6.webp',
    gradient: 'from-slate-700 to-slate-900',
  },
  'дорожные сумки': {
    image: 'https://ik.imagekit.io/qowmy92ny/2026-06-24%2000.54.45.png',
    gradient: 'from-emerald-600 to-teal-800',
    objectFit: 'contain' as const,
  },
  футболки: {
    image: 'https://ik.imagekit.io/qowmy92ny/2026-06-23%2017.55.34.png',
    imageMen: 'https://ik.imagekit.io/qowmy92ny/stage/products/m_008496_DU01F4250_RNEP6P_0911_01_kMmVYQp8h.webp',
    imageWomen: 'https://ik.imagekit.io/qowmy92ny/stage/products/838874_01.jpg_IWdHMv5Z_.webp',
    gradient: 'from-slate-700 to-slate-900',
  },
  ремни: {
    image: 'https://ik.imagekit.io/qowmy92ny/2026-06-23%2017.56.06.png',
    gradient: 'from-yellow-400 to-amber-600',
  },
  свитшоты: {
    image: 'https://ik.imagekit.io/qowmy92ny/2026-06-24%2000.52.05.png',
    imageMen: 'https://ik.imagekit.io/qowmy92ny/stage/products/8_3dbb1ee0-9a4c-49de-914c-faf32289c9f1_i7RDauG5n.png',
    gradient: 'from-slate-700 to-slate-900',
  },
  шорты: {
    image: 'https://ik.imagekit.io/qowmy92ny/2026-06-24%2000.56.00.png',
    imageMen: 'https://ik.imagekit.io/qowmy92ny/stage/products/kuwrvrvidwg750zu5aizxij50atr6dvn_rcW2bPIXM.png',
    gradient: 'from-slate-700 to-slate-900',
  },
  джинсы: {
    image: 'https://ik.imagekit.io/qowmy92ny/7c0d6873b3bfca45fecdff62dbd215c7.png',
    gradient: 'from-slate-700 to-slate-900',
  },
  'сумки тоут': {
    image: 'https://ik.imagekit.io/qowmy92ny/1413ca036d0fefa6e9ddc8c292e6dd55.png',
    gradient: 'from-emerald-600 to-teal-800',
  },
  рубашки: {
    image: 'https://ik.imagekit.io/qowmy92ny/d75cea5af93946f8b420403e48f1ada0.png',
    imageMen: 'https://ik.imagekit.io/qowmy92ny/stage/products/51e3880bdb094236a99d35c64dc8bff9_ZA28ouWjP.png',
    gradient: 'from-slate-700 to-slate-900',
  },
  ботинки: {
    image: 'https://ik.imagekit.io/qowmy92ny/425079258558ed03a39b70afc2565cfa.png',
    imageMen: 'https://ik.imagekit.io/qowmy92ny/stage/products/0240916_1460-quad-sole-megalace-boot_a9192629-68e8-4b6a-920b-402ba7759023_QXVeMpybU.webp',
    imageWomen: 'https://ik.imagekit.io/qowmy92ny/stage/products/0291551_beatle-bogun_pM20BsDSI.webp',
    gradient: 'from-amber-500 to-orange-600',
  },
  свитеры: {
    image: 'https://ik.imagekit.io/qowmy92ny/4803a3273a3e4acf4fe0d9dd3fc5262d.png',
    gradient: 'from-slate-700 to-slate-900',
  },
  сумки: {
    image: 'https://ik.imagekit.io/qowmy92ny/a763c0ec6a9fa2f0e741d96acf747c22.png',
    imageMen: 'https://ik.imagekit.io/qowmy92ny/stage/products/Y-3_Nylon_Sacoche_Black_JI9153_01_standard-no-bg_knvVzCcMM.png',
    imageWomen: 'https://ik.imagekit.io/qowmy92ny/stage/products/s54wd0043-p4313-t8013-0_3SGHrazEk.png',
    gradient: 'from-emerald-600 to-teal-800',
  },
  украшения: {
    image: 'https://ik.imagekit.io/qowmy92ny/2026-06-24%2013.14.30.png?updatedAt=1782296163720',
    gradient: 'from-yellow-400 to-amber-600',
  },
  рюкзаки: {
    image: 'https://ik.imagekit.io/qowmy92ny/8236d4303138d7e6bf701c44b1618519.png',
    gradient: 'from-emerald-600 to-teal-800',
  },
  очки: {
    image: 'https://ik.imagekit.io/qowmy92ny/8b9532172a6799f079847f87467169c0.png',
    gradient: 'from-yellow-400 to-amber-600',
  },
  'поясные сумки': {
    image: 'https://ik.imagekit.io/qowmy92ny/2533a7e894be38730b6643888915b9e7.png',
    gradient: 'from-emerald-600 to-teal-800',
  },
  штаны: {
    image: 'https://ik.imagekit.io/qowmy92ny/43a81205665ec0e7e8540a22805aa1fd.png',
    imageMen: 'https://ik.imagekit.io/qowmy92ny/stage/products/DU02E7398_BW_99X_01_wgdu1S0_L.webp',
    gradient: 'from-slate-700 to-slate-900',
  },
  куртки: {
    image: 'https://ik.imagekit.io/qowmy92ny/2026-06-08%2012.09.18.png',
    imageMen: 'https://ik.imagekit.io/qowmy92ny/stage/products/______-______-2026-05-23-_-10.55.38_onl6q4e51.png',
    imageWomen: 'https://ik.imagekit.io/qowmy92ny/stage/products/RP01F6701_LSV_09_01_5xDciTCyu.webp',
    gradient: 'from-slate-700 to-slate-900',
  },
  кепки: {
    image: 'https://ik.imagekit.io/qowmy92ny/2026-06-08%2012.11.44.png',
    gradient: 'from-stone-600 to-stone-900',
  },
  подвески: {
    image: 'https://ik.imagekit.io/qowmy92ny/1b9de2a0abbcf2deb9ae9e9a40280194.jpg',
    gradient: 'from-yellow-400 to-amber-600',
  },
};

// Под мужскую и женскую селекцию показываем разные вещи: женская сумка на мужской
// витрине выглядит чужеродно и сбивает с толку. Где отдельного фото нет — общее.
type GenderKey = 'men' | 'women' | '';

function pickImage<T extends { image?: string; imageMen?: string; imageWomen?: string }>(
  v: T,
  gender: GenderKey
): T {
  if (gender === 'men' && v.imageMen) return { ...v, image: v.imageMen };
  if (gender === 'women' && v.imageWomen) return { ...v, image: v.imageWomen };
  return v;
}


function getCategoryVisual(title: string, gender: GenderKey = '') {
  const key = normalizeQuery(title).toLowerCase();

  // Check subcategory-specific images first (e.g. "Кроссовки", "Худи", "Дорожные сумки")
  const subOverride = SUBCATEGORY_VISUALS[key];
  if (subOverride) return pickImage({ ...DEFAULT_CATEGORY_VISUAL, ...subOverride }, gender);

  if (key.includes('обув') || key.includes('кросс') || key.includes('ботин') || key.includes('лофер') || key.includes('сандал') || key.includes('sneaker') || key.includes('boot') || key.includes('shoe')) return pickImage(CATEGORY_VISUALS.обувь, gender);
  if (key.includes('одеж') || key.includes('худ') || key.includes('свитш') || key.includes('куртк') || key.includes('пальт') || key.includes('рубаш') || key.includes('джинс') || key.includes('шорт') || key.includes('платье') || key.includes('юбк') || key.includes('hoodie') || key.includes('jacket') || key.includes('outerwear')) return pickImage(CATEGORY_VISUALS.одежда, gender);
  if (key.includes('сум') || key.includes('рюкзак') || key.includes('дорожн') || key.includes('bag') || key.includes('backpack')) return pickImage(CATEGORY_VISUALS.сумки, gender);
  if (key.includes('аксесс') || key.includes('очки') || key.includes('ремн') || key.includes('украш') || key.includes('jewelry') || key.includes('belt')) return pickImage(CATEGORY_VISUALS.аксессуары, gender);
  if (key.includes('парф') || key.includes('аромат') || key.includes('fragrance') || key.includes('perfume')) return pickImage(CATEGORY_VISUALS.парфюм, gender);
  if (key.includes('голов') || key.includes('кепк') || key.includes('шапк') || key.includes('панам') || key.includes('cap') || key.includes('hat') || key.includes('beanie')) return pickImage(CATEGORY_VISUALS.головные, gender);
  return pickImage(DEFAULT_CATEGORY_VISUAL, gender);
}

function getSelectionCopy(gender: string) {
  if (gender === 'men') {
    return {
      eyebrow: 'Men selection',
      title: 'Мужская селекция',
      desc: 'Категории и товары сейчас фильтруются под мужскую подборку.',
    };
  }
  if (gender === 'women') {
    return {
      eyebrow: 'Women selection',
      title: 'Женская селекция',
      desc: 'Категории и товары сейчас фильтруются под женскую подборку.',
    };
  }
  return {
    eyebrow: 'Full catalog',
    title: 'Вся витрина',
    desc: 'Показываем мужское, женское и унисекс без ограничения.',
  };
}

const HISTORY_KEY = 'stage.searchHistory.v2';
const HISTORY_TTL_MS = 1000 * 60 * 60 * 24 * 90; // 90 days
const HISTORY_MAX = 12;

function normalizeQuery(q: string) {
  return q.trim().replace(/\s+/g, ' ');
}

function capitalizeFirst(s: string) {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function prettySubcategory(raw: string) {
  const key = String(raw ?? '').trim();
  const low = key.toLowerCase();

  // All singular/plural forms map to the SAME Russian name so dedup works
  const dict: Record<string, string> = {
    sneaker: 'Кроссовки',
    sneakers: 'Кроссовки',
    boot: 'Ботинки',
    boots: 'Ботинки',
    loafer: 'Лоферы',
    loafers: 'Лоферы',
    dressshoes: 'Туфли',
    'dress-shoes': 'Туфли',
    derby: 'Туфли',
    derbies: 'Туфли',
    oxford: 'Туфли',
    oxfords: 'Туфли',
    туфли: 'Туфли',

    hoodie: 'Худи',
    hoodies: 'Худи',
    sweater: 'Свитеры',
    sweaters: 'Свитеры',
    knit: 'Трикотаж',
    denim: 'Деним',
    outerwear: 'Верхняя одежда',
    jacket: 'Куртки',
    jackets: 'Куртки',
    coat: 'Пальто',
    coats: 'Пальто',
    parka: 'Парки',
    parkas: 'Парки',
    anorak: 'Анораки',
    anoraks: 'Анораки',
    cardigan: 'Кардиганы',
    cardigans: 'Кардиганы',
    sweatshirt: 'Свитшоты',
    sweatshirts: 'Свитшоты',
    shirt: 'Рубашки',
    shirts: 'Рубашки',
    polo: 'Поло',
    suit: 'Костюмы',
    suits: 'Костюмы',
    vest: 'Жилеты',
    vests: 'Жилеты',
    dress: 'Платья',
    dresses: 'Платья',
    skirt: 'Юбки',
    skirts: 'Юбки',
    short: 'Шорты',
    shorts: 'Шорты',
    jean: 'Джинсы',
    jeans: 'Джинсы',

    fragrance: 'Парфюм',
    fragrances: 'Парфюм',
    perfume: 'Парфюм',

    jewelry: 'Украшения',
    jewellery: 'Украшения',

    belt: 'Ремни',
    belts: 'Ремни',

    cardholder: 'Кардхолдеры',
    cardholders: 'Кардхолдеры',

    waistbag: 'Поясные сумки',
    waistbags: 'Поясные сумки',

    bag: 'Сумки',
    bags: 'Сумки',

    backpack: 'Рюкзаки',
    backpacks: 'Рюкзаки',

    travelbag: 'Дорожные сумки',
    travelbags: 'Дорожные сумки',

    tote: 'Сумки тоут',
    totes: 'Сумки тоут',
    shoulderbag: 'Сумки через плечо',
    shoulderbags: 'Сумки через плечо',
    crossbody: 'Кроссбоди',
    crossbodybag: 'Кроссбоди',
    crossbodybags: 'Кроссбоди',
    hobo: 'Хобо',
    hobobag: 'Хобо',
    hobobags: 'Хобо',
    bucket: 'Бакет',
    bucketbag: 'Бакет',
    bucketbags: 'Бакет',
    handbag: 'Сумки в руки',
    handbags: 'Сумки в руки',
    minibag: 'Мини-сумки',
    minibags: 'Мини-сумки',

    pant: 'Штаны',
    pants: 'Штаны',
    trouser: 'Брюки',
    trousers: 'Брюки',
    sweatpants: 'Штаны',
    trackpants: 'Штаны',
    tracksuit: 'Спортивные костюмы',
    tracksuits: 'Спортивные костюмы',

    tshirt: 'Футболки',
    tshirts: 'Футболки',
    tee: 'Футболки',
    tees: 'Футболки',
    't-shirt': 'Футболки',
    top: 'Топы',
    tops: 'Топы',

    cap: 'Кепки',
    caps: 'Кепки',
    beanie: 'Шапки',
    beanies: 'Шапки',
    balaclavas: 'Балаклавы',
    earmuffs: 'Меховые наушники',
    advent: 'Адвент-календари',
    hat: 'Головные уборы',
    hats: 'Головные уборы',
    sandal: 'Сандалии',
    sandals: 'Сандалии',
    sock: 'Носки',
    socks: 'Носки',
    scarf: 'Шарфы',
    scarves: 'Шарфы',
    glove: 'Перчатки',
    gloves: 'Перчатки',

    accessories: 'Аксессуары',
    glass: 'Очки',
    glasses: 'Очки',
    wallet: 'Кошельки',
    wallets: 'Кошельки',
    keychain: 'Брелоки',
    keychains: 'Брелоки',
    ring: 'Кольца',
    rings: 'Кольца',
    earring: 'Серьги',
    earrings: 'Серьги',
    necklace: 'Подвески',
    necklaces: 'Подвески',
    bracelet: 'Браслеты',
    bracelets: 'Браслеты',
    watch: 'Часы',
    watches: 'Часы',
  };

  if (dict[low]) return dict[low];

  // fallback: decode, replace separators, and capitalize
  const cleaned = key
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return capitalizeFirst(cleaned);
}

function normalizeBrandKey(s: string) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^a-z0-9а-я]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function loadHistory(): HistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HistoryItem[];
    if (!Array.isArray(parsed)) return [];

    const now = Date.now();
    const cleaned = parsed
      .filter((x) => x && typeof x.q === 'string' && typeof x.ts === 'number')
      .map((x) => ({ q: normalizeQuery(x.q), ts: x.ts }))
      .filter((x) => x.q.length > 0)
      .filter((x) => now - x.ts <= HISTORY_TTL_MS)
      .sort((a, b) => b.ts - a.ts);

    const seen = new Set<string>();
    const out: HistoryItem[] = [];
    for (const item of cleaned) {
      const key = item.q.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
      if (out.length >= HISTORY_MAX) break;
    }
    return out;
  } catch {
    return [];
  }
}

function saveHistory(items: HistoryItem[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, HISTORY_MAX)));
  } catch {}
}

// -------------------- Promo tiles (stable components) --------------------

const PickCell = memo(function PickCell({ p, className = '' }: { p: ResultItem; className?: string }) {
  return (
    <Link
      href={productPath({ id: p.id, name: p.name, brandName: p.brandName })}
      className={`group relative block h-full w-full overflow-hidden rounded-2xl border border-black/10 bg-transparent transition-colors duration-200 hover:border-black/20 ${className}`}
      aria-label={p.name}
    >
      {(() => {
        const all = [p.imageUrl, ...(Array.isArray(p.images) ? p.images : [])]
          .filter((x): x is string => typeof x === 'string' && x.length > 0);
        const uniq: string[] = [];
        for (const u of all) {
          if (!uniq.includes(u)) uniq.push(u);
        }
        const main = uniq[0] ?? null;
        const thumbs = uniq.slice(1, 3);

        return (
          <>
              {main ? (
                <>

                {/*
                  NOTE: avoid `filter: drop-shadow(...)` on the <Image/> itself.
                  It can cause repaint/flicker on frequent re-renders.
                  We wrap the image and use a normal box-shadow instead.
                */}
                  <div className="absolute inset-0">
                    <div className="relative h-full w-full bg-transparent">
                      <Image
                        src={toProxiedImageUrl(main)}
                        alt={p.name}
                        fill
                        sizes="(max-width: 1024px) 50vw, 560px"
                        className="object-contain select-none"
                        draggable={false}
                        unoptimized={shouldBypassNextImageOptimization(main)}
                      />
                    </div>
                  </div>
              </>
              ) : null}

            {thumbs.length > 0 ? (
              <div className="absolute top-2 right-2 flex -space-x-2">
                {thumbs.map((src) => (
                  <div
                    key={src}
                    className="relative h-7 w-7 sm:h-8 sm:w-8 overflow-hidden rounded-xl border border-white/60 bg-white shadow-sm"
                  >
                    <Image src={toProxiedImageUrl(src)} alt="" fill sizes="32px" className="object-cover" unoptimized={shouldBypassNextImageOptimization(src)} />
                  </div>
                ))}
              </div>
            ) : null}
          </>
        );
      })()}

      <div className="absolute inset-0 pointer-events-none opacity-0 md:opacity-0 transition-opacity duration-150 md:group-hover:opacity-100 bg-gradient-to-t from-black/[0.45] via-black/[0.08] to-transparent transform-gpu will-change-opacity" />

      <div className="absolute bottom-0 left-0 right-0 p-2.5 sm:p-3">
        <div className="pointer-events-none opacity-100 md:opacity-0 transition-opacity duration-150 md:group-hover:opacity-100">
          <div className="md:hidden rounded-xl bg-white/95 border border-white/40 px-2 py-1.5 shadow-[0_10px_24px_rgba(0,0,0,0.18)]">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1 text-[11px] font-semibold truncate">{p.name}</div>
              <div className="shrink-0 text-[11px] font-bold">{Number(p.price ?? 0).toLocaleString('ru-RU')} ₽</div>
            </div>
          </div>
          <div className="hidden md:block rounded-2xl bg-white border border-white/50 px-2.5 py-2.5 sm:px-3 sm:py-3 shadow-[0_18px_40px_rgba(0,0,0,0.18)]">
            <div className="text-[12px] sm:text-[13px] font-semibold leading-tight line-clamp-2">{p.name}</div>
            <div className="mt-1 text-[12px] sm:text-[13px] font-bold">{Number(p.price ?? 0).toLocaleString('ru-RU')} ₽</div>
          </div>
        </div>
      </div>
    </Link>
  );
});

const PromoTile = ({ promo, className = '' }: { promo: Promo; className?: string }) => (
  <Link
    href={promo.href}
    className={`group rounded-2xl border border-black/10 bg-black/[0.02] hover:bg-black/[0.04] transition p-3 sm:p-4 flex flex-col justify-between ${className}`}
  >
    <div className="flex items-center justify-between gap-3">
      <div className="text-[10px] uppercase tracking-[0.18em] text-black/60">{promo.tag}</div>
      <div className="text-black/50 group-hover:text-black transition">→</div>
    </div>
    <div>
      <div className="mt-2 text-[13px] sm:text-sm font-extrabold tracking-tight">{promo.title}</div>
      <div className="mt-1 text-[11px] sm:text-xs text-black/55 leading-relaxed line-clamp-2">{promo.desc}</div>
    </div>
  </Link>
);

const DiscountTile = ({ className = '' }: { className?: string }) => (
  <Link
    href="/sale"
    className={`group rounded-2xl border border-black/10 bg-gradient-to-br from-black/[0.06] to-black/[0.02] hover:from-black/[0.08] hover:to-black/[0.03] transition p-3 sm:p-4 flex flex-col justify-between ${className}`}
  >
    <div className="flex items-center justify-between">
      <div className="text-[10px] uppercase tracking-[0.18em] text-black/60">DISCOUNT</div>
      <div className="text-black/50 group-hover:text-black transition">→</div>
    </div>
    <div>
      <div className="mt-2 text-base sm:text-lg font-extrabold tracking-tight">Скидки сегодня</div>
      <div className="mt-1 text-[11px] sm:text-xs text-black/55 leading-relaxed">Подборка со снижением цены и редкими размерами.</div>
      <div className="mt-3 inline-flex items-center gap-2 text-[13px] sm:text-sm font-semibold">
        Открыть <span className="opacity-70">•</span> -15%
      </div>
    </div>
  </Link>
);

const SidebarPromos = memo(function SidebarPromos({
  picks,
  picksLoading,
  onRefresh,
}: {
  picks: ResultItem[];
  picksLoading: boolean;
  onRefresh: () => void;
}) {
  const promoA = PROMOS[0];
  const promoB = PROMOS[1];
  const promoC = PROMOS[2];
  const promoD = PROMOS[3];
  const promoE = PROMOS[4];
  const promoF = PROMOS[5];
  const promoG = PROMOS[6];

  return (
    <div className="rounded-2xl sm:rounded-3xl border border-black/10 bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <div className="text-sm font-semibold">Промо и подборки</div>
        <button
          type="button"
          onClick={onRefresh}
          className="text-xs font-semibold text-black/60 hover:text-black transition"
        >
          Обновить
        </button>
      </div>

      {/* bricks */}
      <div className="mt-4 grid grid-cols-2 xl:grid-cols-3 gap-2 sm:gap-3 auto-rows-[72px] sm:auto-rows-[88px] md:auto-rows-[92px]">
        {picksLoading ? (
          Array.from({ length: 14 }).map((_, i) => (
            <div
              key={i}
              className={`rounded-2xl border border-black/10 bg-black/[0.04] animate-pulse ${i % 3 === 0 ? 'row-span-3' : i % 4 === 0 ? 'row-span-2' : 'row-span-2'}`}
            />
          ))
        ) : (
          <>
            {/* row 1 */}
            {picks[0] ? <PickCell p={picks[0]} className="row-span-3" /> : null}
            {promoA ? <PromoTile promo={promoA} className="row-span-2" /> : null}
            {picks[1] ? <PickCell p={picks[1]} className="row-span-2" /> : null}

            {/* row 2 */}
            <DiscountTile className="row-span-3" />
            {picks[2] ? <PickCell p={picks[2]} className="row-span-3" /> : null}
            {promoB ? <PromoTile promo={promoB} className="row-span-2" /> : null}

            {/* row 3 */}
            {picks[3] ? <PickCell p={picks[3]} className="row-span-2" /> : null}
            {promoC ? <PromoTile promo={promoC} className="col-span-2 xl:col-span-3 row-span-2" /> : null}

            {/* more */}
            {picks[4] ? <PickCell p={picks[4]} className="row-span-2" /> : null}
            {promoD ? <PromoTile promo={promoD} className="row-span-2" /> : null}
            {picks[5] ? <PickCell p={picks[5]} className="row-span-3" /> : null}

            {promoE ? <PromoTile promo={promoE} className="row-span-2" /> : null}
            {picks[6] ? <PickCell p={picks[6]} className="row-span-2" /> : null}
            {promoF ? <PromoTile promo={promoF} className="row-span-2" /> : null}

            {picks[7] ? <PickCell p={picks[7]} className="row-span-3" /> : null}
            {promoG ? <PromoTile promo={promoG} className="row-span-2" /> : null}
            {picks[8] ? <PickCell p={picks[8]} className="row-span-2" /> : null}

            {picks[9] ? <PickCell p={picks[9]} className="col-span-2 xl:col-span-3 row-span-2" /> : null}

            {!picks?.length ? (
              <div className="col-span-2 xl:col-span-3 rounded-2xl border border-black/10 p-4 text-xs text-black/55">
                Не удалось загрузить подборку. Нажми «Обновить».
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
});

// -------------------- Stable category components (outside SearchPage to avoid remount on re-render) --------------------

const CategoryCard = memo(function CategoryCard({
  c,
  meta,
  genderSuffix = '',
  index = 0,
}: { c: Category; meta?: string; genderSuffix?: string; index?: number }) {
  const visual = getCategoryVisual(c.title, genderSuffix as GenderKey);
  const href = genderSuffix
    ? `${c.href}${c.href.includes('?') ? '&' : '?'}gender=${encodeURIComponent(genderSuffix)}`
    : c.href;
  const num = String(index + 1).padStart(2, '0');

  // Категории держатся на типографике, а не на фото: не нужно подбирать снимок
  // под каждый раздел и следить, чтобы женская вещь не попала в мужскую витрину.
  return (
    <Link
      href={href}
      className="group relative flex h-52 flex-col justify-between overflow-hidden rounded-3xl border border-black/10 bg-[#f3f1ed] p-5 transition duration-300 hover:-translate-y-1 hover:border-black/25 hover:bg-[#eceae5] sm:h-64 sm:p-6"
    >
      <div className="flex items-start justify-between">
        <span className="text-[11px] font-semibold tracking-[0.24em] text-black/30">{num}</span>
        {genderSuffix ? (
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-black/25">
            {genderSuffix === 'men' ? 'М' : 'Ж'}
          </span>
        ) : null}
      </div>

      <div>
        <h3 className="text-2xl font-black leading-[1.05] tracking-[-0.045em] text-black sm:text-3xl">
          {c.title}
        </h3>
        <div className="mt-3 flex items-end justify-between gap-3">
          <p className="text-xs font-semibold leading-snug text-black/40">{meta || visual.helper}</p>
          <span className="shrink-0 text-lg text-black/30 transition-transform duration-300 group-hover:translate-x-1 group-hover:text-black">
            →
          </span>
        </div>
      </div>
    </Link>
  );
});

const SubcategoryTile = memo(function SubcategoryTile({
  name,
  count,
  genderSuffix = '',
}: { name: string; count?: number; genderSuffix?: string }) {
  const pretty = prettySubcategory(name);
  const href = genderSuffix
    ? `/category/${encodeURIComponent(name)}?gender=${encodeURIComponent(genderSuffix)}`
    : `/category/${encodeURIComponent(name)}`;

  return (
    <Link
      href={href}
      title={name}
      className="group flex items-center justify-between gap-3 rounded-2xl border border-black/10 bg-[#f3f1ed] px-4 py-3.5 transition duration-200 hover:border-black/25 hover:bg-[#eceae5]"
    >
      <div className="min-w-0">
        <div className="truncate text-sm font-extrabold leading-snug tracking-[-0.02em] text-black">
          {pretty}
        </div>
        {typeof count === 'number' ? (
          <div className="mt-0.5 text-[11px] font-semibold text-black/35">{count}</div>
        ) : null}
      </div>
      <span className="shrink-0 text-black/25 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:text-black">
        →
      </span>
    </Link>
  );
});

// -------------------- Page --------------------

export default function SearchPage() {
  const router = useRouter();
  const sp = useSearchParams();

  const qFromUrl = sp.get('q') || '';
  const activeQuery = normalizeQuery(qFromUrl);
  const activeTag = sp.get('tag');
  const categoryFromUrl = sp.get('category') || '';
  const activeCategory = normalizeQuery(categoryFromUrl);
  const activeCategoryParam = categoryFromUrl || '';
  const genderFromUrl = sp.get('gender') || '';

  const buildSearchUrl = (params: { q?: string; category?: string; tag?: string; gender?: string }) => {
    const next = new URLSearchParams();
    if (params.q) next.set('q', params.q);
    if (params.category) next.set('category', params.category);
    if (params.tag) next.set('tag', params.tag);
    if (params.gender) next.set('gender', params.gender);
    const qs = next.toString();
    return qs ? `/search?${qs}` : '/search';
  };

  const inputRef = useRef<HTMLInputElement | null>(null);

  const { user } = useUser();

  const profileGender = useMemo(() => {
    if (user?.gender === 'male') return 'men';
    if (user?.gender === 'female') return 'women';
    return '';
  }, [user?.gender]);

  const [activeGender, setActiveGender] = useState(genderFromUrl);
  const selectionCopy = getSelectionCopy(activeGender);

  // keep gender in sync when URL changes (back/forward navigation)
  useEffect(() => { setActiveGender(genderFromUrl); }, [genderFromUrl]);

  // apply profile gender as default when no URL param
  useEffect(() => {
    if (!genderFromUrl && profileGender) setActiveGender(profileGender);
  }, [profileGender]);

  // input state (what user is typing)
  const [q, setQ] = useState(activeQuery);

  // Запросы покупателя — сигнал для персональных подборок
  const trackSearch = useTrackSearch();
  useEffect(() => {
    const term = (activeQuery || "").trim();
    if (term.length >= 2) trackSearch(term);
  }, [activeQuery, trackSearch]);

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [panelOpen, setPanelOpen] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [ghostPlaceholder, setGhostPlaceholder] = useState('');
  const [subsOpen, setSubsOpen] = useState(false);

  const [results, setResults] = useState<ResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [brandHit, setBrandHit] = useState<BrandHit | null>(null);
  // Ответ умного поиска: «сейчас нет в наличии», похожие товары, исправленный запрос.
  const [searchMeta, setSearchMeta] = useState<{
    total: number | null;
    note: string | null;
    corrected: string | null;
    suggestion: string | null;
    related: ResultItem[];
    relatedTitle: string | null;
  }>({ total: null, note: null, corrected: null, suggestion: null, related: [], relatedTitle: null });

  // DB-driven facets (active subcategories)
  const [facetSubs, setFacetSubs] = useState<FacetSubcategory[]>([]);
  const [facetCats, setFacetCats] = useState<FacetCategory[]>([]);
  const [facetLoading, setFacetLoading] = useState(false);

  // random promo picks
  const [picks, setPicks] = useState<ResultItem[]>([]);
  const [picksLoading, setPicksLoading] = useState(false);
  const seenPickIdsRef = useRef<Set<string>>(new Set());

  // load history
  useEffect(() => {
    const h = loadHistory();
    setHistory(h);
    saveHistory(h);
  }, []);

  // keep input in sync when user navigates by back/forward or lands on /search?q=...
  useEffect(() => {
    setQ(activeQuery);
  }, [activeQuery]);

  useEffect(() => {
    if (activeCategory && !activeQuery) setQ('');
  }, [activeCategory, activeQuery]);

  // close history panel on outside click
  useEffect(() => {
    if (!panelOpen) return;
    const onDown = (e: MouseEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el) return;
      const root = document.getElementById('menu-search-root');
      if (root && !root.contains(el)) setPanelOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [panelOpen]);

  const filteredHistory = useMemo(() => {
    const nq = normalizeQuery(q).toLowerCase();
    if (!nq) return history;
    return history.filter((x) => x.q.toLowerCase().includes(nq));
  }, [q, history]);

  // Add to history ONLY on explicit action (Enter / button / click)
  const pushSearch = (raw: string) => {
    const next = normalizeQuery(raw);
    if (!next) return;

    const now = Date.now();
    const merged: HistoryItem[] = [
      { q: next, ts: now },
      ...history.filter((x) => x.q.toLowerCase() !== next.toLowerCase()),
    ].slice(0, HISTORY_MAX);

    setHistory(merged);
    saveHistory(merged);
    setPanelOpen(false);

    void trackShopEvent({
      eventType: "SEARCH",
      metadata: {
        query: next,
        category: activeCategoryParam || null,
      },
    }).catch(() => {});

    router.push(
      buildSearchUrl({
        q: next,
        category: activeCategoryParam || undefined,
        tag: activeTag || undefined,
      })
    );
  };

  const removeHistoryItem = (query: string) => {
    const next = history.filter((x) => x.q.toLowerCase() !== query.toLowerCase());
    setHistory(next);
    saveHistory(next);
  };

  const clearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {}
  };

  // -------------------- FACETS (active categories/subcategories from DB) --------------------
  const fetchFacets = useCallback(async (gender?: string) => {
    setFacetLoading(true);
    try {
      const qs = gender ? `?facets=1&gender=${encodeURIComponent(gender)}` : '?facets=1';
      const res = await fetch(`/api/search${qs}`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) throw new Error('facets');
      const data = (await res.json()) as { subcategories?: FacetSubcategory[]; categories?: FacetCategory[] };
      const subs = Array.isArray(data.subcategories) ? data.subcategories : [];
      const cats = Array.isArray(data.categories) ? data.categories : [];
      setFacetSubs(
        subs
          .map((x) => ({ name: String(x.name ?? '').trim(), count: Number(x.count ?? 0) }))
          .filter((x) => x.name.length > 0)
          .sort((a, b) => b.count - a.count)
      );
      setFacetCats(
        cats
          .map((x) => ({
            name: String(x.name ?? '').trim(),
            slug: String(x.slug ?? '').trim(),
            count: Number(x.count ?? 0),
          }))
          .filter((x) => x.name.length > 0 && x.count > 0)
          .sort((a, b) => b.count - a.count)
      );
    } catch {
      setFacetSubs([]);
      setFacetCats([]);
    } finally {
      setFacetLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchFacets(activeGender || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGender]);

  // -------------------- RANDOM PICKS (кирпичики) --------------------
  const fetchPicks = useCallback(async () => {
    setPicksLoading(true);
    try {
      if (!canUseOptionalClientData()) {
        const res = await fetch(`/api/recommendations/bestsellers?limit=12&days=90&seed=${encodeURIComponent(String(Date.now()))}`, {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' },
        });
        const data = await res.json().catch(() => ({} as any));
        setPicks(Array.isArray(data?.items) ? data.items.slice(0, 12) : []);
        return;
      }

      const seed = String(Date.now());
      const sessionId = getOrCreateEventsSessionId();
      const excludeCsv = Array.from(seenPickIdsRef.current).join(",");
      const qs = new URLSearchParams({
        limit: "12",
        seed,
        sessionId,
      });
      if (excludeCsv) qs.set("exclude", excludeCsv);

      const res = await fetch(`/api/recommendations/personal?${qs.toString()}`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) throw new Error('picks');
      const data = (await res.json()) as { items?: ResultItem[] };
      let items = Array.isArray(data.items) ? data.items.slice(0, 12) : [];

      // Если закончились "новые" товары, сбрасываем seen-пул и берём ротацию заново.
      if (!items.length && seenPickIdsRef.current.size) {
        seenPickIdsRef.current = new Set();
        const retry = await fetch(`/api/recommendations/personal?limit=12&seed=${encodeURIComponent(seed)}&sessionId=${encodeURIComponent(sessionId)}`, {
          method: "GET",
          headers: { "Content-Type": "application/json" },
        });
        const retryData = await retry.json().catch(() => ({} as any));
        items = Array.isArray(retryData?.items) ? retryData.items.slice(0, 12) : [];
      }

      setPicks(items);
      if (items.length) {
        for (const item of items) {
          seenPickIdsRef.current.add(String(item.id));
        }
      }
    } catch {
      setPicks([]);
    } finally {
      setPicksLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPicks();
  }, [fetchPicks]);

  const showGhost = normalizeQuery(q).length === 0 && !inputFocused;

  useEffect(() => {
    if (!showGhost) {
      setGhostPlaceholder('');
      return;
    }

    let wordIndex = 0;
    let charIndex = 0;
    let deleting = false;
    let timer: number | undefined;
    let canceled = false;

    const tick = () => {
      if (canceled) return;
      const word = GHOST_QUERIES[wordIndex % GHOST_QUERIES.length];

      if (!deleting) {
        charIndex += 1;
        setGhostPlaceholder(word.slice(0, charIndex));
        if (charIndex >= word.length) {
          deleting = true;
          timer = window.setTimeout(tick, 1100);
          return;
        }
        timer = window.setTimeout(tick, 70 + Math.random() * 40);
        return;
      }

      charIndex -= 1;
      setGhostPlaceholder(word.slice(0, Math.max(charIndex, 0)));
      if (charIndex <= 0) {
        deleting = false;
        wordIndex += 1;
        timer = window.setTimeout(tick, 60);
        return;
      }
      timer = window.setTimeout(tick, 35 + Math.random() * 30);
    };

    timer = window.setTimeout(tick, 500);

    return () => {
      canceled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [showGhost]);

  // CategoryCard and SubcategoryTile are now defined at module level (above SearchPage)
  // to prevent remounting on every re-render, which was causing lost touch events on mobile.

  // -------------------- Computed categories/cards (DB facets first, fallback to hardcoded) --------------------

  // Deduplicate facets that map to the same pretty name (e.g. "sweater" + "sweaters" → one entry)
  const facetSubsDeduped = useMemo(() => {
    const seen = new Map<string, FacetSubcategory>();
    for (const s of facetSubs) {
      const pretty = prettySubcategory(s.name).toLowerCase();
      const existing = seen.get(pretty);
      if (existing) {
        existing.count += s.count;
      } else {
        seen.set(pretty, { ...s });
      }
    }
    return Array.from(seen.values()).sort((a, b) => b.count - a.count);
  }, [facetSubs]);

  const categoryCards: Category[] = useMemo(() => {
    if (facetSubsDeduped.length) {
      return facetSubsDeduped.map((s) => ({
        key: s.name,
        title: prettySubcategory(s.name),
        subtitle: '',
        href: `/category/${encodeURIComponent(s.name)}`,
      }));
    }
    return CATEGORIES;
  }, [facetSubsDeduped]);

  const categoryMetaByTitle = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of facetSubsDeduped) m.set(s.name, `${s.count} товаров`);
    return m;
  }, [facetSubsDeduped]);

  const mainCategoryMeta = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of facetCats) {
      const nameKey = normalizeQuery(c.name).toLowerCase();
      const slugKey = normalizeQuery(c.slug ?? '').toLowerCase();
      if (nameKey) m.set(nameKey, `${c.count} товаров`);
      if (slugKey) m.set(slugKey, `${c.count} товаров`);
    }
    return m;
  }, [facetCats]);

  // -------------------- LIVE SEARCH --------------------
  const liveQuery = normalizeQuery(q);
  const hasQuery = liveQuery.length > 0;
  const hasCategory = activeCategory.length > 0;
  const hasGender = activeGender !== '';
  const showResults = hasQuery || hasCategory;

  const brandSuggestion = useMemo(() => {
    if (brandHit?.name && brandHit?.slug) {
      return {
        name: brandHit.name,
        slug: brandHit.slug,
        logo: brandHit.logoUrl ?? null,
        count: brandHit.count ?? 0,
        key: normalizeBrandKey(brandHit.name),
      };
    }
    const qKey = normalizeBrandKey(liveQuery);
    if (!qKey) return null;
    const map = new Map<string, { name: string; slug?: string | null; logo?: string | null; count: number; key: string }>();
    for (const p of results) {
      if (!p.brandName) continue;
      const key = normalizeBrandKey(p.brandName);
      if (!key) continue;
      const prev = map.get(key);
      if (prev) {
        prev.count += 1;
        if (!prev.logo && p.brandLogo) prev.logo = p.brandLogo;
        if (!prev.slug && p.brandSlug) prev.slug = p.brandSlug;
      } else {
        map.set(key, {
          name: p.brandName,
          slug: p.brandSlug ?? null,
          logo: p.brandLogo ?? null,
          count: 1,
          key,
        });
      }
    }
    if (!map.size) return null;
    let best: { name: string; slug?: string | null; logo?: string | null; count: number; key: string } | null = null;
    const mapValues = Array.from(map.values());
    for (const item of mapValues) {
      const match =
        item.key === qKey || item.key.includes(qKey) || qKey.includes(item.key);
      if (!match) continue;
      if (!best || item.key.length > best.key.length) best = item;
    }
    return best;
  }, [results, liveQuery, brandHit]);

  useEffect(() => {
    if (!hasQuery && !hasCategory) {
      setResults([]);
      setBrandHit(null);
      setErrorMsg(null);
      setLoading(false);
      if (qFromUrl) router.replace('/search');
      return;
    }

    if (hasQuery && liveQuery !== activeQuery) {
      router.replace(
        buildSearchUrl({
          q: liveQuery,
          category: activeCategoryParam || undefined,
          gender: activeGender || undefined,
        })
      );
    }

    const controller = new AbortController();
    const t = window.setTimeout(async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const genderSuffix = activeGender ? `&gender=${encodeURIComponent(activeGender)}` : '';
        const url = hasQuery
          ? `/api/search?q=${encodeURIComponent(liveQuery)}&take=96${genderSuffix}`
          : `/api/search?category=${encodeURIComponent(activeCategory)}${genderSuffix}`;
        const res = await fetch(url, { signal: controller.signal });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          items?: ResultItem[];
          brand?: BrandHit | null;
          total?: number;
          note?: string | null;
          corrected?: string | null;
          suggestion?: string | null;
          related?: ResultItem[];
          relatedTitle?: string | null;
        };
        setResults(Array.isArray(data.items) ? data.items : []);
        setBrandHit(data?.brand ?? null);
        setSearchMeta({
          total: typeof data.total === 'number' ? data.total : null,
          note: data.note ?? null,
          corrected: data.corrected ?? null,
          suggestion: data.suggestion ?? null,
          related: Array.isArray(data.related) ? data.related : [],
          relatedTitle: data.relatedTitle ?? null,
        });
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
        setResults([]);
        setBrandHit(null);
        setSearchMeta({ total: null, note: null, corrected: null, suggestion: null, related: [], relatedTitle: null });
        setErrorMsg('Не удалось загрузить результаты.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 220);

    return () => {
      controller.abort();
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveQuery, activeCategory, hasQuery, hasCategory, activeGender]);

  return (
    <div className="min-h-screen bg-white text-black">
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-black/10">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 py-4">
            <div className="flex-1 w-full" id="menu-search-root">
              <div className="relative">
                <input
                  ref={inputRef}
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPanelOpen(true);
                  }}
                  onFocus={() => {
                    setPanelOpen(true);
                    setInputFocused(true);
                  }}
                  onBlur={() => {
                    setInputFocused(false);
                    // Close panel after a short delay (allows clicks on panel items to register first)
                    setTimeout(() => setPanelOpen(false), 200);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      pushSearch(q);
                    }
                    if (e.key === 'Escape') {
                      setPanelOpen(false);
                      inputRef.current?.blur();
                    }
                  }}
                  placeholder={showGhost ? ghostPlaceholder : 'Поиск товаров, брендов…'}
                  className="w-full h-11 sm:h-12 rounded-2xl sm:rounded-full px-4 sm:px-5 pr-4 sm:pr-[120px] bg-black/[0.04] outline-none border border-transparent focus:border-black/15 focus:bg-white transition"
                />

                <button
                  type="button"
                  onClick={() => pushSearch(q)}
                  className="hidden sm:inline-flex absolute right-2 top-1/2 -translate-y-1/2 h-10 px-5 rounded-full bg-black text-white text-sm font-semibold leading-none items-center justify-center hover:opacity-90 transition"
                >
                  Искать
                </button>

                {panelOpen && (
                  <div
                    className="absolute left-0 right-0 mt-2 z-20 rounded-2xl border border-black/10 bg-white shadow-[0_20px_70px_rgba(0,0,0,0.12)] overflow-hidden"
                    onMouseDown={(e) => {
                      // Prevent input blur on desktop only; on touch devices this blocks taps
                      if (window.matchMedia('(pointer: fine)').matches) e.preventDefault();
                    }}
                  >
                    <div className="flex items-center justify-between px-4 py-3 bg-black/[0.02]">
                      <div className="text-xs font-semibold text-black/60">История поиска</div>
                      <button
                        type="button"
                        onClick={clearHistory}
                        className="text-xs font-semibold text-black/60 hover:text-black transition"
                      >
                        Очистить
                      </button>
                    </div>

                    <div className="max-h-[42vh] sm:max-h-[340px] overflow-auto">
                      {normalizeQuery(q).length > 0 && (
                        <div className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-black/[0.03] transition">
                          <button
                            type="button"
                            className="flex-1 text-left text-sm font-semibold"
                            onClick={() => pushSearch(q)}
                          >
                            Искать «{normalizeQuery(q)}»
                          </button>
                          <div className="text-xs text-black/45">Enter</div>
                        </div>
                      )}

                      {filteredHistory.length === 0 ? (
                        <div className="px-4 py-4 text-sm text-black/50">История пока пустая.</div>
                      ) : (
                        filteredHistory.map((item) => (
                          <div
                            key={item.q}
                            className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-black/[0.03] transition"
                          >
                            <button
                              type="button"
                              className="flex-1 text-left text-sm font-medium"
                              onClick={() => pushSearch(item.q)}
                            >
                              {item.q}
                            </button>
                            <button
                              type="button"
                              aria-label="Удалить"
                              className="h-8 w-8 rounded-full hover:bg-black/[0.06] transition flex items-center justify-center text-black/60"
                              onClick={() => removeHistoryItem(item.q)}
                            >
                              ×
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {!panelOpen && (
                <button
                  type="button"
                  onClick={() => pushSearch(q)}
                  className="mt-2 w-full sm:hidden h-10 rounded-full bg-black text-white text-sm font-semibold hover:opacity-90 transition"
                >
                  Искать
                </button>
              )}
              {/* Gender selector */}
              {!panelOpen && (
                <div className="mt-3 rounded-3xl border border-black/10 bg-white p-2 shadow-[0_10px_30px_rgba(0,0,0,0.035)] sm:flex sm:items-center sm:justify-between sm:gap-4">
                  <div className="grid grid-cols-3 rounded-2xl bg-black/[0.035] p-1 sm:flex sm:w-auto">
                    {(['', 'men', 'women'] as const).map((g) => {
                      const label = g === '' ? 'Все' : g === 'men' ? 'Мужское' : 'Женское';
                      const isActive = activeGender === g;
                      return (
                        <button
                          key={g}
                          onClick={() => {
                            setActiveGender(g);
                            router.replace(buildSearchUrl({
                              q: liveQuery || undefined,
                              category: activeCategoryParam || undefined,
                              gender: g || undefined,
                            }));
                          }}
                          className="relative h-10 rounded-[14px] px-4 text-sm font-bold text-black/45 transition-colors duration-150 whitespace-nowrap sm:min-w-[112px]"
                          style={{ color: isActive ? 'rgba(0,0,0,0.92)' : 'rgba(0,0,0,0.45)' }}
                        >
                          {isActive && (
                            <motion.span
                              layoutId="search-gender-pill"
                              className="absolute inset-0 rounded-[14px] border border-black/10 bg-white shadow-[0_6px_18px_rgba(0,0,0,0.08)]"
                              transition={{ type: 'spring', stiffness: 500, damping: 42 }}
                            />
                          )}
                          <span className="relative z-10">{label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2 flex items-start gap-2 rounded-2xl bg-black/[0.025] px-3 py-3 text-xs leading-relaxed text-black/55 sm:mt-0 sm:flex-1 sm:items-center sm:bg-transparent sm:px-0 sm:py-0">
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-black/70 sm:mt-0" />
                    <div>
                      <span className="font-extrabold text-black/80">{selectionCopy.title}</span>
                      <span className="mx-1 text-black/30">·</span>
                      <span>{selectionCopy.desc}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <Link
              href="/"
              className="hidden sm:inline-flex h-10 px-4 rounded-full bg-black text-white items-center justify-center text-sm font-semibold hover:opacity-90 transition shrink-0"
            >
              На главную
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 sm:py-8">
        {showResults ? (
          <section>
            <div className="mb-4 sm:mb-6 rounded-3xl border border-black/10 bg-black/[0.02] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-xs uppercase tracking-[0.18em] text-black/50">Результаты</div>
                  <div className="mt-1 text-lg sm:text-xl font-extrabold tracking-tight truncate">
                    {hasQuery
                      ? `Поиск: «${liveQuery}»`
                      : hasCategory
                        ? `Категория: «${prettySubcategory(activeCategory)}»`
                        : activeGender === 'men' ? 'Мужское' : 'Женское'}
                  </div>
                  <div className="mt-1 text-sm text-black/55">
                    {loading ? 'Загрузка…' : formatFoundCount(searchMeta.total ?? results.length)}
                  </div>
                  {!loading && hasQuery && searchMeta.corrected ? (
                    <div className="mt-1 text-xs text-black/50">
                      Показаны результаты для «{searchMeta.corrected}»
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            {errorMsg ? (
              <div className="rounded-3xl border border-black/10 p-4 sm:p-6 text-sm text-black/60">{errorMsg}</div>
            ) : loading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div key={i} className="rounded-2xl border border-black/10 overflow-hidden">
                    <div className="aspect-square bg-black/[0.04] animate-pulse" />
                    <div className="p-3">
                      <div className="h-3 w-20 bg-black/[0.06] rounded animate-pulse" />
                      <div className="mt-2 h-4 w-40 bg-black/[0.06] rounded animate-pulse" />
                      <div className="mt-3 h-4 w-24 bg-black/[0.06] rounded animate-pulse" />
                    </div>
                  </div>
                ))}
              </div>
            ) : results.length === 0 ? (
              <div className="rounded-3xl border border-black/10 p-4 sm:p-6">
                <div className="text-base sm:text-lg font-bold">{searchMeta.note || 'Ничего не найдено'}</div>
                {searchMeta.suggestion ? (
                  <div className="mt-2 text-sm text-black/70">
                    Возможно, вы искали:{' '}
                    <Link href={`/search?q=${encodeURIComponent(searchMeta.suggestion)}`} className="font-semibold underline underline-offset-4">
                      {searchMeta.suggestion}
                    </Link>
                  </div>
                ) : null}
                <OrderOnRequest query={liveQuery} />
                <div className="mt-4 flex gap-2 flex-wrap">
                  <Link href="/search?tag=new" className="px-3 py-2 rounded-full border border-black/10 hover:bg-black/[0.03] transition text-xs sm:text-sm">Новинки</Link>
                  <Link href="/sale" className="px-3 py-2 rounded-full border border-black/10 hover:bg-black/[0.03] transition text-xs sm:text-sm">Sale</Link>
                  <Link href="/premium" className="px-3 py-2 rounded-full border border-black/10 hover:bg-black/[0.03] transition text-xs sm:text-sm">Premium</Link>
                </div>
              </div>
            ) : (
              <>
                {brandSuggestion?.slug && (
                  <Link
                    href={`/brand/${brandSuggestion.slug}`}
                    className="mb-4 sm:mb-5 flex items-center gap-3 rounded-3xl border border-black/10 bg-white px-4 sm:px-5 py-3 sm:py-4 hover:shadow-[0_20px_60px_rgba(0,0,0,0.08)] transition"
                  >
                    {brandSuggestion.logo ? (
                      <Image src={toProxiedImageUrl(brandSuggestion.logo)} alt={brandSuggestion.name} width={56} height={56} unoptimized={shouldBypassNextImageOptimization(brandSuggestion.logo)} className="h-12 w-12 sm:h-14 sm:w-14 object-contain" />
                    ) : null}
                    <div className="flex-1">
                      <div className="text-[10px] uppercase tracking-[0.2em] text-black/45">Бренд</div>
                      <div className="text-base sm:text-lg font-extrabold">{brandSuggestion.name}</div>
                      <div className="text-xs text-black/55">Все товары бренда · {brandSuggestion.count}</div>
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-black/70">Смотреть →</div>
                  </Link>
                )}

                <ResultGrid items={results} />
              </>
            )}

            {!loading && !errorMsg && searchMeta.related.length > 0 ? (
              <section className="mt-8">
                <h2 className="mb-3 text-lg font-extrabold tracking-tight sm:text-xl">{searchMeta.relatedTitle || 'Похожее'}</h2>
                <ResultGrid items={searchMeta.related} />
                {results.length > 0 ? <OrderOnRequest query={liveQuery} compact /> : null}
              </section>
            ) : null}


            <div className="mt-8 sm:mt-10 grid grid-cols-1 lg:grid-cols-[1fr_560px] gap-6 sm:gap-8">
              <section>
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-black/45">Быстрый переход</div>
                    <h2 className="mt-1 text-2xl font-extrabold tracking-[-0.04em] sm:text-3xl">Категории</h2>
                  </div>
                  <span className="hidden rounded-full bg-black/[0.04] px-3 py-1.5 text-xs font-bold text-black/55 sm:inline-flex">
                    {selectionCopy.title}
                  </span>
                </div>
                <div className="mt-2 sm:mt-3">
                  <div className="grid grid-cols-1 gap-3 sm:hidden">
                    {CATEGORIES.map((c, i) => (
                      <CategoryCard key={c.href} c={c} index={i} meta={mainCategoryMeta.get(normalizeQuery(c.title).toLowerCase())} genderSuffix={activeGender} />
                    ))}
                  </div>

                  {facetLoading || facetSubsDeduped.length ? (
                    <div className="mt-3 sm:hidden">
                      <button
                        type="button"
                        onClick={() => setSubsOpen((v) => !v)}
                        className="w-full h-11 rounded-full border border-black/10 text-sm font-semibold hover:bg-black/[0.03] transition"
                      >
                        {subsOpen ? 'Скрыть подкатегории' : `Показать подкатегории${facetSubsDeduped.length ? ` (${facetSubsDeduped.length})` : ''}`}
                      </button>

                      {subsOpen ? (
                        <div className="mt-3 grid grid-cols-2 gap-3">
                          {facetLoading
                            ? Array.from({ length: 6 }).map((_, i) => (
                                <div key={i} className="rounded-2xl border border-black/10 bg-black/[0.03] h-[74px] animate-pulse" />
                              ))
                            : facetSubsDeduped.map((s) => <SubcategoryTile key={s.name} name={s.name} count={s.count} genderSuffix={activeGender} />)}
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="hidden sm:grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {facetLoading ? (
                      Array.from({ length: 6 }).map((_, i) => (
                        <div key={i} className="rounded-3xl border border-black/10 bg-black/[0.03] h-[132px] animate-pulse" />
                      ))
                    ) : (
                      categoryCards.map((c, i) => (
                        <CategoryCard key={c.href} c={c} index={i} meta={categoryMetaByTitle.get(c.key ?? c.title)} genderSuffix={activeGender} />
                      ))
                    )}
                  </div>
                </div>
              </section>
              <aside className="lg:sticky lg:top-[92px] self-start">
                <SidebarPromos picks={picks} picksLoading={picksLoading} onRefresh={fetchPicks} />
              </aside>
            </div>
          </section>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_560px] gap-6 sm:gap-8">
            <section>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-black/45">Быстрый переход</div>
                  <h2 className="mt-1 text-2xl font-extrabold tracking-[-0.04em] sm:text-3xl">Категории</h2>
                </div>
                <span className="hidden rounded-full bg-black/[0.04] px-3 py-1.5 text-xs font-bold text-black/55 sm:inline-flex">
                  {selectionCopy.title}
                </span>
              </div>

              <div className="mt-4 sm:mt-6">
                <div className="grid grid-cols-1 gap-3 sm:hidden">
                  {CATEGORIES.map((c, i) => (
                    <CategoryCard key={c.href} c={c} index={i} meta={mainCategoryMeta.get(normalizeQuery(c.title).toLowerCase())} genderSuffix={activeGender} />
                  ))}
                </div>

                {facetLoading || facetSubsDeduped.length ? (
                  <div className="mt-3 sm:hidden">
                    <button
                      type="button"
                      onClick={() => setSubsOpen((v) => !v)}
                      className="w-full h-11 rounded-full border border-black/10 text-sm font-semibold hover:bg-black/[0.03] transition"
                    >
                      {subsOpen ? 'Скрыть подкатегории' : `Показать подкатегории${facetSubsDeduped.length ? ` (${facetSubsDeduped.length})` : ''}`}
                    </button>

                    {subsOpen ? (
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        {facetLoading
                          ? Array.from({ length: 6 }).map((_, i) => (
                              <div key={i} className="rounded-2xl border border-black/10 bg-black/[0.03] h-[74px] animate-pulse" />
                            ))
                          : facetSubsDeduped.map((s) => <SubcategoryTile key={s.name} name={s.name} count={s.count} genderSuffix={activeGender} />)}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="hidden sm:grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {facetLoading ? (
                    Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="rounded-3xl border border-black/10 bg-black/[0.03] h-[132px] animate-pulse" />
                    ))
                  ) : (
                    categoryCards.map((c, i) => (
                      <CategoryCard key={c.href} c={c} index={i} meta={categoryMetaByTitle.get(c.key ?? c.title)} genderSuffix={activeGender} />
                    ))
                  )}
                </div>
              </div>

            </section>

            <aside className="lg:sticky lg:top-[92px] self-start">
              <SidebarPromos picks={picks} picksLoading={picksLoading} onRefresh={fetchPicks} />

              <div className="mt-5 sm:mt-6 rounded-3xl border border-black/10 bg-white p-4 sm:p-5">
                <div className="text-sm font-semibold">Скидки прямо сейчас</div>
                <div className="mt-3 rounded-2xl border border-black/10 bg-gradient-to-br from-black/[0.03] to-black/[0.01] p-3 sm:p-4">
                  <div className="text-sm sm:text-base font-bold">-15% на аксессуары</div>
                  <div className="mt-1 text-[11px] sm:text-xs text-black/55">По промо-подборке. Ограничено по времени.</div>
                  <Link
                    href="/search?category=%D0%B0%D0%BA%D1%81%D0%B5%D1%81%D1%81%D1%83%D0%B0%D1%80%D1%8B&tag=sale"
                    className="mt-3 inline-flex h-10 px-4 rounded-full bg-black text-white items-center justify-center text-xs sm:text-sm font-semibold hover:opacity-90 transition"
                  >
                    Открыть скидки
                  </Link>
                </div>
              </div>

              <div className="mt-4 text-[11px] sm:text-xs text-black/50 lg:hidden">
                Подсказка: открой категорию — там будут товары и фильтры (страница /category/[slug]).
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
