"use client";
import { Container } from "@/components/shared/container";
import { Title } from "@/components/shared/title";
import { TopBar } from "@/components/shared/top-bar";
import { ProductsGroupList } from "@/components/shared/products-group-list";
import { useState, useEffect, useRef, useMemo, useCallback, memo, Fragment, type MutableRefObject } from "react";
import SearchParamsWatcher from "@/components/shared/SearchParamsWatcher";
import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import TrustStrip from "@/components/shared/TrustStrip";
import { Stories } from "@/components/shared/stories";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import "swiper/css/pagination";
import { Autoplay, Pagination } from "swiper/modules";
import { useUser } from "@/user/UserContext";
import BannerMargiela from "@/components/shared/BannerMargiela";
import { getOrCreateEventsSessionId } from "@/lib/events-client";
import HomeFeedInsert from "@/components/home/HomeFeedInsert";
import HomePromoRail from "@/components/home/HomePromoRail";
import CmsPromoBlock from "@/components/home/promos/CmsPromoBlock";
import GentleMonsterBanner from "@/components/home/promos/GentleMonsterBanner";
import StoneIslandBanner from "@/components/promos/StoneIslandBanner";
import BeautyWeekBanner from "@/components/promos/beauty/BeautyWeekBanner";
import { BEAUTY_PROMO, beautyBrandOf, isBeautyPromoActive } from "@/lib/promo-beauty";
import AdventShelf, { type AdventShelfItem } from "@/components/promos/advent/AdventShelf";
import { isAdventItem, isAdventPromoActive } from "@/lib/promo-advent";
import { RepeatViewedSection } from "@/components/home/ForYouFeed";
import BrandSpotlightCard from "@/components/home/BrandSpotlightCard";
import { Sparkles } from "lucide-react";
import type { HomeCmsPromoConfig, HomePromoProduct } from "@/components/home/promos/types";
import { useMotionBudget, type MotionLevel } from "@/components/MotionBudgetProvider";
import { getOptimizedImageUrl, shouldBypassNextImageOptimization, toProxiedImageUrl } from "@/lib/media";
import { productPath } from "@/lib/product-url";
import { canUseOptionalClientData } from "@/lib/privacy-consent";
import { getTopBrands, getTopCategories, getRepeatViewedProducts, getInterestModel, type InterestModel } from "@/lib/user-behavior";
import { buildPersonalMix, categoryShares, orderSectionsByInterest, scoreProduct, PERSONAL_MIX_KEY } from "@/lib/personal-feed";
import type { ActiveStory } from "@/lib/stories";
import type { HomeCatalogItem } from "@/lib/home-catalog";
// Локальные подписи основных категорий
const LABELS: Record<string, string> = {
  footwear: 'Обувь',
  clothes: 'Одежда',
  bags: 'Сумки',
  accessories: 'Аксессуары',
  fragrance: 'Парфюмерия',
  cosmetics: 'Косметика',
  headwear: 'Головные уборы',
  [PERSONAL_MIX_KEY]: 'Подобрано для вас',
};

// Короткие подборки над категориями: по 8 товаров, без повторов одной модели.
const TRENDING_KEY = '__trending';
const UNDER_KEY = '__under15';
const NEW_KEY = '__new';
const CURATED_KEYS = [TRENDING_KEY, UNDER_KEY, NEW_KEY] as const;
const UNDER_PRICE = 15000;
// Сколько товаров показывать в разделе главной до «Смотреть все»
const HOME_SECTION_COUNT = 8;
const CURATED_LABELS: Record<string, { title: string; eyebrow: string }> = {
  [TRENDING_KEY]: { title: 'Сейчас смотрят', eyebrow: 'Популярное за месяц' },
  [UNDER_KEY]: { title: 'До 15 000 ₽', eyebrow: 'Для первого заказа' },
  [NEW_KEY]: { title: 'Новинки', eyebrow: 'Недавно в каталоге' },
};
// Куда ведёт «Смотреть все» у категорий
const CATEGORY_PAGE: Record<string, string> = {
  footwear: '/category/footwear',
  clothes: '/category/clothes',
  bags: '/category/bags',
  accessories: '/category/accessories',
  fragrance: '/category/fragrance',
  cosmetics: '/category/cosmetics',
  headwear: '/category/headwear',
};

// Ключ модели: цветовые варианты одной модели (Nike Air Max 90 в пяти цветах) считаем одним.
const modelKeyOf = (p: any): string =>
  String(p?.modelKey || p?.name || p?.id || '').trim().toLowerCase();

/** Сначала по одному товару каждой модели (и не больше perBrand на бренд), затем остальные — порядок внутри сохраняется. */
function diversify<T>(list: T[], perBrand = Infinity): T[] {
  const first: T[] = [];
  const rest: T[] = [];
  const seen = new Set<string>();
  const brandCount = new Map<string, number>();
  for (const p of list) {
    const key = modelKeyOf(p);
    const brand = String((p as any)?.brand || (p as any)?.brandName || '').toLowerCase();
    const n = brandCount.get(brand) ?? 0;
    if (!seen.has(key) && (!brand || n < perBrand)) {
      seen.add(key);
      if (brand) brandCount.set(brand, n + 1);
      first.push(p);
    } else {
      rest.push(p);
    }
  }
  return [...first, ...rest];
}

const HOME_GATEWAYS = [
  {
    title: "Кураторская полка",
    text: "Редкие позиции, аккуратная проверка и вещи, которые не выглядят как массовая выдача каталога.",
    href: "/premium",
    cta: "Открыть Premium",
    className: "md:col-span-2 bg-black text-white",
  },
  {
    title: "Все бренды в одной витрине",
    text: "Автоматический индекс брендов с отдельными страницами, логотипами и визуальными обложками.",
    href: "/brands",
    cta: "Открыть бренды",
    className: "bg-[#e7ded0] text-black",
  },
  {
    title: "Консьерж-сервис",
    text: "Ищете конкретную вещь или размера нет в наличии? Найдём и привезём под вас.",
    href: "/concierge",
    cta: "Оставить запрос",
    className: "bg-[#141414] text-white",
  },
];

const HOME_CATEGORY_LINKS = [
  { label: "Обувь", href: "/category/footwear", image: "https://ik.imagekit.io/qowmy92ny/2026-05-21%2013.44.01.jpg" },
  { label: "Одежда", href: "/category/clothes", image: "https://ik.imagekit.io/qowmy92ny/2026-05-21%2017.16.01.jpg?updatedAt=1779373031270" },
  { label: "Сумки", href: "/category/bags", image: "https://ik.imagekit.io/qowmy92ny/2026-05-21%2013.43.43.jpg" },
  { label: "Аксессуары", href: "/category/accessories", image: "https://ik.imagekit.io/qowmy92ny/2026-05-21%2013.43.49.jpg" },
  { label: "Парфюм", href: "/category/fragrance", image: "https://ik.imagekit.io/qowmy92ny/2026-05-21%2013.43.55.jpg" },
  { label: "Косметика", href: "/category/cosmetics", image: "https://ik.imagekit.io/qowmy92ny/2026-11-27%2001.53.00.jpg" },
] as Array<{ label: string; href: string; image: string; light?: boolean }>;

const HOME_GENDER_SELECTIONS = [
  {
    title: "Мужская селекция",
    href: "/search?gender=men",
    image: "https://ik.imagekit.io/qowmy92ny/2026-07-29%2015.23.32.jpg",
    // Проценты вместо пикселей: кадр не выходит за края фото, поэтому чёрных полос не будет.
    // Больше процент → фото выше, меньше → ниже. 50% = центр.
    objectPosition: "center 60%",
  },
  {
    title: "Женская селекция",
    href: "/search?gender=women",
    image: "https://ik.imagekit.io/qowmy92ny/2026-05-29%2015.37.51.jpg",
    objectPosition: "center",
  },
];

type TopBrandSignal = {
  brandId: number;
  brandName: string;
  views: number;
  addToCart: number;
  purchases: number;
  brandClicks: number;
  weightedScore: number;
  slug?: string | null;
  logoUrl?: string | null;
};

type HomePromocodeSpacePayload = {
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  telegramUrl?: string;
  telegramText?: string;
  campaigns?: Array<{
    id: string;
    badge: string;
    title: string;
    subtitle: string;
    href: string;
    tone?: "sale" | "drop" | "base";
  }>;
};





// Desktop: clipPath reveal (GPU-accelerated on desktop browsers).
// Mobile/balanced: translateX slide (always GPU-accelerated, avoids Safari clipPath repaint bug).
const CARD_SWIPE_VARIANTS_DESKTOP = {
  enter: (dir: 'left' | 'right') => ({
    x: 0,
    clipPath: dir === 'left' ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)',
    opacity: 1,
    scale: 1.01,
    zIndex: 2,
  }),
  center: {
    x: 0,
    clipPath: 'inset(0 0 0 0)',
    opacity: 1,
    scale: 1,
    zIndex: 2,
  },
  exit: (_dir: 'left' | 'right') => ({
    x: 0,
    opacity: 0,
    scale: 0.995,
    zIndex: 1,
  }),
};

// Mobile: simple translateX — always hardware-accelerated on iOS Safari
const CARD_SWIPE_VARIANTS_MOBILE = {
  enter: (dir: 'left' | 'right') => ({
    x: dir === 'left' ? '100%' : '-100%',
    opacity: 1,
    scale: 1,
    zIndex: 2,
  }),
  center: {
    x: 0,
    opacity: 1,
    scale: 1,
    zIndex: 2,
  },
  exit: (dir: 'left' | 'right') => ({
    x: dir === 'left' ? '-40%' : '40%',
    opacity: 0,
    scale: 1,
    zIndex: 1,
  }),
};

const CARD_SWIPE_VARIANTS_REDUCED = {
  enter: {
    x: 0,
    opacity: 0,
    scale: 1,
    zIndex: 2,
  },
  center: {
    x: 0,
    opacity: 1,
    scale: 1,
    zIndex: 2,
  },
  exit: {
    x: 0,
    opacity: 0,
    scale: 1,
    zIndex: 1,
  },
};

const ProductCardImage = memo(function ProductCardImage({
  productId,
  imagesArr,
  alt,
  isTouchDevice,
  lastSwipeRef,
  motionLevel,
  gestures = true,
}: {
  productId: string;
  imagesArr: string[];
  alt: string;
  isTouchDevice: boolean;
  lastSwipeRef: MutableRefObject<{ id: string | null; ts: number }>;
  motionLevel: MotionLevel;
  /** false — в горизонтальной ленте: свайп должен прокручивать ленту, а не фото */
  gestures?: boolean;
}) {
  const reduceMotion = motionLevel === "reduced";
  const balancedMotion = motionLevel === "balanced";
  const [activeIdx, setActiveIdx] = useState(0);
  const [swipeDir, setSwipeDir] = useState<'left' | 'right'>('left');
  const [touchActionMode, setTouchActionMode] = useState<'pan-y' | 'none'>('pan-y');
  const [brokenSrcs, setBrokenSrcs] = useState<Set<string>>(() => new Set());
  const activeIdxRef = useRef(0);
  useEffect(() => {
    activeIdxRef.current = activeIdx;
  }, [activeIdx]);
  const swipeStateRef = useRef<{
    startX: number;
    startY: number;
    active: boolean;
    lastStepTs: number;
    pointerId: number | null;
    intent: 'h' | 'v' | null;
  }>({ startX: 0, startY: 0, active: false, lastStepTs: 0, pointerId: null, intent: null });

  // Stabilize array reference so useEffect doesn't fire on every parent render
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableImages = useMemo(() => imagesArr, [imagesArr.join('\0')]);

  // Clamp idx if images array changes, update ref when clamping
  useEffect(() => {
    setActiveIdx((prev) => {
      const max = Math.max(0, (stableImages?.length || 1) - 1);
      const next = Math.min(Math.max(prev, 0), max);
      activeIdxRef.current = next;
      return next;
    });
  }, [stableImages]);

  const activeSrc = stableImages?.[activeIdx] || stableImages?.[0] || "/img/placeholder.svg";
  const displaySrc = brokenSrcs.has(activeSrc) ? "/img/placeholder.svg" : activeSrc;
  const optimizedDisplaySrc = useMemo(
    () => getOptimizedImageUrl(displaySrc, { width: 600, quality: 78 }),
    [displaySrc]
  );

  const prefetchAround = useCallback(
    (idx: number) => {
      try {
        if (typeof window === 'undefined') return;
        if (!Array.isArray(stableImages) || stableImages.length <= 1) return;
        if (reduceMotion) return;
        const nextSrc = getOptimizedImageUrl(stableImages[Math.min(idx + 1, stableImages.length - 1)], { width: 600, quality: 78 });
        const prevSrc = getOptimizedImageUrl(stableImages[Math.max(idx - 1, 0)], { width: 600, quality: 78 });
        const pool = balancedMotion ? [nextSrc] : [nextSrc, prevSrc];
        pool.forEach((src) => {
          if (!src) return;
          const img = new window.Image();
          img.src = toProxiedImageUrl(src);
        });
      } catch {}
    },
    [balancedMotion, stableImages, reduceMotion]
  );

  return (
    <div
      className="relative w-full aspect-[1/1] sm:aspect-[4/3] bg-white overflow-hidden"
      style={{ touchAction: isTouchDevice && gestures ? touchActionMode : undefined, WebkitUserSelect: 'none', userSelect: 'none' }}
      onMouseMove={(e) => {
        if (isTouchDevice || !gestures) return;
        if (!stableImages?.length || stableImages.length === 1) return;
        const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
        const x = e.clientX - rect.left;
        const ratio = rect.width > 0 ? x / rect.width : 0;
        let idx = Math.floor(ratio * stableImages.length);
        if (idx < 0) idx = 0;
        if (idx >= stableImages.length) idx = stableImages.length - 1;
        if (idx === activeIdx) return;
        setSwipeDir(idx > activeIdx ? 'left' : 'right');
        setActiveIdx(idx);
      }}
      onMouseLeave={() => {
        if (isTouchDevice || !gestures) return;
        if (!stableImages?.length || stableImages.length === 1) return;
        if (activeIdx === 0) return;
        setSwipeDir('right');
        setActiveIdx(0);
      }}
      onPointerDown={(e) => {
        if (!isTouchDevice || !gestures) return;
        if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
        if (!stableImages?.length || stableImages.length === 1) return;
        setTouchActionMode('pan-y');
        try {
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
        } catch {}

        swipeStateRef.current = {
          startX: e.clientX,
          startY: e.clientY,
          active: true,
          lastStepTs: 0,
          pointerId: e.pointerId,
          intent: null,
        };
        prefetchAround(activeIdx);
      }}
      onPointerMove={(e) => {
        if (!isTouchDevice || !gestures) return;
        const st = swipeStateRef.current;
        if (!st.active) return;
        if (st.pointerId !== null && e.pointerId !== st.pointerId) return;
        if (!stableImages?.length || stableImages.length === 1) return;

        const dx = e.clientX - st.startX;
        const dy = e.clientY - st.startY;

        // Decide intent once (fixes iOS “scroll steals gesture”)
        if (st.intent === null) {
          const SLOP = 10;
          if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
          st.intent = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
          if (st.intent === 'h') setTouchActionMode('none');
        }

        if (st.intent === 'v') {
          // User is scrolling vertically; do not interfere.
          return;
        }

        // Horizontal swipe: prevent page scroll + keep pointer stream
        e.preventDefault();
        e.stopPropagation();

        // Bigger threshold = less sensitivity
        const THRESHOLD = 72;
        if (Math.abs(dx) < THRESHOLD) return;

        // Cooldown between steps (prevents blasting through)
        const now = Date.now();
        if (st.lastStepTs && now - st.lastStepTs < 160) return;

        const dir: 'left' | 'right' = dx < 0 ? 'left' : 'right';
        const delta = dir === 'left' ? 1 : -1;

        const maxIdx = stableImages.length - 1;
        let nextIdx = activeIdxRef.current + delta;
        if (nextIdx < 0) nextIdx = 0;
        if (nextIdx > maxIdx) nextIdx = maxIdx;

        if (nextIdx !== activeIdxRef.current) {
          activeIdxRef.current = nextIdx;
          setSwipeDir(dir);
          setActiveIdx(nextIdx);
          prefetchAround(nextIdx);
          lastSwipeRef.current = { id: productId, ts: Date.now() };
        }

        // Reset baseline so another step needs another intentional move
        st.startX = e.clientX;
        st.startY = e.clientY;
        st.lastStepTs = now;
      }}
      onPointerUp={(e) => {
        try {
          if (swipeStateRef.current.pointerId !== null) {
            (e.currentTarget as HTMLDivElement).releasePointerCapture(swipeStateRef.current.pointerId);
          }
        } catch {}
        swipeStateRef.current.active = false;
        swipeStateRef.current.lastStepTs = 0;
        swipeStateRef.current.pointerId = null;
        swipeStateRef.current.intent = null;
        setTouchActionMode('pan-y');
      }}
      onPointerCancel={(e) => {
        try {
          if (swipeStateRef.current.pointerId !== null) {
            (e.currentTarget as HTMLDivElement).releasePointerCapture(swipeStateRef.current.pointerId);
          }
        } catch {}
        swipeStateRef.current.active = false;
        swipeStateRef.current.lastStepTs = 0;
        swipeStateRef.current.pointerId = null;
        swipeStateRef.current.intent = null;
        setTouchActionMode('pan-y');
      }}
      onLostPointerCapture={() => {
        swipeStateRef.current.active = false;
        swipeStateRef.current.lastStepTs = 0;
        swipeStateRef.current.pointerId = null;
        swipeStateRef.current.intent = null;
        setTouchActionMode('pan-y');
      }}
    >
      <AnimatePresence initial={false} mode={isTouchDevice ? "popLayout" : "sync"} custom={swipeDir}>
        <motion.div
          key={`${activeSrc}-${displaySrc}`}
          custom={swipeDir}
          variants={reduceMotion ? CARD_SWIPE_VARIANTS_REDUCED : isTouchDevice ? CARD_SWIPE_VARIANTS_MOBILE : CARD_SWIPE_VARIANTS_DESKTOP}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{
            duration: reduceMotion ? 0.14 : isTouchDevice ? 0.25 : balancedMotion ? 0.22 : 0.32,
            ease: [0.22, 1, 0.36, 1],
            opacity: { duration: reduceMotion ? 0.1 : 0.16, ease: "linear" },
            scale: { duration: reduceMotion || balancedMotion || isTouchDevice ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] },
          }}
          className="absolute inset-0 transform-gpu"
          style={{ willChange: reduceMotion ? "opacity" : isTouchDevice ? "transform, opacity" : "transform, clip-path" }}
        >
          <Image
            src={toProxiedImageUrl(optimizedDisplaySrc || "/img/placeholder.svg")}
            alt={alt}
            fill
            unoptimized={shouldBypassNextImageOptimization(optimizedDisplaySrc)}
            className="object-contain"
            sizes="(max-width: 768px) 46vw, (max-width: 1200px) 25vw, 20vw"
            priority={false}
            onError={() => {
              if (!activeSrc || activeSrc === "/img/placeholder.svg") return;
              setBrokenSrcs((prev) => {
                if (prev.has(activeSrc)) return prev;
                const next = new Set(prev);
                next.add(activeSrc);
                return next;
              });
            }}
          />
        </motion.div>
      </AnimatePresence>

      {stableImages.length > 1 && (
        <div className="absolute bottom-2 left-0 right-0 z-20 flex items-center justify-center gap-1.5 pointer-events-none">
          {stableImages.map((_: string, i: number) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${reduceMotion ? "duration-150" : balancedMotion ? "duration-200" : "duration-300"} ease-out ${
                i === activeIdx ? 'w-5 bg-black/50' : 'w-1.5 bg-black/20'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
});

export default function Home({
  initialStories,
  initialProducts,
}: {
  initialStories?: ActiveStory[];
  /** Облегчённый каталог с сервера (lib/home-catalog.ts) — подборки рисуются сразу. */
  initialProducts?: HomeCatalogItem[] | null;
}) {
  const { reduceMotion, motionLevel } = useMotionBudget();
  const balancedMotion = motionLevel === "balanced";
  const [isHydrated, setIsHydrated] = useState(false);
  useEffect(() => {
    setIsHydrated(true);
  }, []);
  // --- helpers: price format + dynamic badges
  const fmtPrice = (n: number | string | undefined) => {
    const num = Number(n ?? 0);
    return num.toLocaleString('ru-RU');
  };

  const getMinPrice = (p: any): number => {
    try {
      if (!p) return 0;
      const nums: number[] = [];
      const push = (v: any) => {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) nums.push(n);
      };

      // explicit fields
      push(p.minPrice);
      push(p.price);
      push(p.amount);

      // sizes: common patterns
      if (Array.isArray(p.sizes)) {
        for (const s of p.sizes) {
          if (!s) continue;
          if (s.price !== undefined) push(s.price);
          if (s.amount !== undefined) push(s.amount);
          if (s.value && typeof s.value === 'object' && s.value.price !== undefined) {
            push(s.value.price);
          }
        }
      }

      // variants: fallback
      if (Array.isArray(p.variants)) {
        for (const v of p.variants) {
          if (!v) continue;
          if (v.price !== undefined) push(v.price);
          if (v.amount !== undefined) push(v.amount);
        }
      }

      if (!nums.length) return 0;
      return Math.min(...nums);
    } catch {
      return 0;
    }
  };

  const computeBadges = (it: any): string[] => {
    const res: string[] = [];
    // explicit badge from data (e.g., EXCLUSIVE/HIT)
    if (typeof it?.badge === 'string' && it.badge.trim()) res.push(it.badge.trim());
    // discount
    if (it?.oldPrice && it?.price && Number(it.oldPrice) > Number(it.price)) {
      const pct = Math.max(1, Math.round((1 - Number(it.price) / Number(it.oldPrice)) * 100));
      res.push(`-${pct}%`);
    }
    // new (by flag or recent createdAt)
    if (it?.isNew === true) res.push('NEW');
    if (isHydrated && it?.createdAt) {
      const createdDays = (Date.now() - new Date(it.createdAt).getTime()) / 86400000;
      if (createdDays <= 30) res.push('NEW');
    }
    // low stock
    if (typeof it?.stock === 'number' && it.stock > 0 && it.stock <= 2) res.push('Последние 2 шт.');
    return res;
  };

  // Take the first sentence from a plain‑text description
  const firstSentence = (txt: any): string => {
    try {
      if (!txt) return '';
      const s = String(txt)
        .replace(/<[^>]*>/g, ' ')      // strip potential HTML
        .replace(/\s+/g, ' ')
        .trim();
      const m = s.match(/(.+?[.!?])(\s|$)/);
      const head = m ? m[1] : s;
      return head.slice(0, 160);
    } catch { 
      return ''; 
    }
  };

  // Prefer the first non-empty description-like field from the product object
  const pickDescription = (p: any): string => {
    try {
      const cands = [
        p?.description,
        p?.desc,
        p?.shortDescription,
        p?.summary,
        p?.about,
        p?.details,
        p?.text,
      ];
      for (const v of cands) {
        if (typeof v === 'string' && v.trim()) return v;
      }
      return '';
    } catch {
      return '';
    }
  };

  // Extract brand name from different shapes (string, relation, array)
  const extractBrand = useCallback((p: any): string => {
    try {
      if (!p) return '';

      const fromString = (v: any) => (typeof v === 'string' ? v.trim() : '');
      const fromObj = (o: any) => {
        if (!o || typeof o !== 'object') return '';
        return (
          fromString(o.name) ||
          fromString(o.title) ||
          fromString(o.label) ||
          fromString(o.slug) ||
          ''
        );
      };

      // 1) Direct fields / relations / arrays
      const direct =
        fromString(p.brand) ||
        fromString(p.brandName) ||
        fromObj(p.brand) ||
        fromObj(p.Brand) ||
        (Array.isArray(p.brands) && p.brands.length ? fromString(p.brands[0]) : '');

      if (direct) return direct;

      // 2) Heuristics: derive brand from name/title/description
      const hay = `${p?.name || ''} ${p?.title || ''} ${p?.description || ''}`.toLowerCase();

      // Known brands map (add here if появятся новые)
      const KNOWN: Record<string, string> = {
        'nike': 'Nike',
        'adidas': 'Adidas',
        'reebok': 'Reebok',
        'new balance': 'New Balance',
        'converse': 'Converse',
        'supreme': 'Supreme',
        'off white': 'Off-White',
        'off-white': 'Off-White',
        'yeezy': 'Yeezy',
        'puma': 'Puma',
        'chrome hearts': 'Chrome Hearts',
        'louis vuitton': 'Louis Vuitton',
        'stone island': 'Stone Island',
        'asics': 'ASICS',
        'vans': 'Vans',
        'balenciaga': 'Balenciaga',
        'salomon': 'Salomon',
        'birkenstock': 'Birkenstock',
        'dr. martens': 'Dr. Martens',
        'the north face': 'The North Face',
        'north face': 'The North Face',
        'new era': 'New Era',
        'stussy': 'Stüssy',
      };

      // Collab patterns: "Brand x Brand" or "Brand × Brand"
      const collabMatch = hay.match(/(.+?)\s*[x×]\s*(.+)/i);
      if (collabMatch) {
        const left = collabMatch[1].trim();
        const right = collabMatch[2].trim();
        for (const key of Object.keys(KNOWN)) {
          if (left.includes(key)) return KNOWN[key];
        }
        for (const key of Object.keys(KNOWN)) {
          if (right.includes(key)) return KNOWN[key];
        }
      }

      for (const key of Object.keys(KNOWN)) {
        if (hay.includes(key)) return KNOWN[key];
      }

      // 3) Fallback: first 1–2 capitalized tokens from product name
      const name = String(p?.name || '').trim();
      const m = name.match(/^[A-ZА-ЯЁ][\w.'-]*(?:\s+[A-ZА-ЯЁ][\w.'-]*)?/);
      if (m) return m[0].trim();

      return '';
    } catch {
      return '';
    }
  }, []);
  // Products from API (DB) with manual fetch + normalization
  const normalizeCatalog = useCallback(
    (arr: any[]) =>
      arr.map((p: any) => ({
        ...p,
        images: Array.isArray(p?.images) && p.images.length
          ? p.images
          : (p?.imageUrl ? [p.imageUrl] : []),
        price: p?.price ?? p?.minPrice ?? p?.amount ?? 0,
        brand: (() => {
          const str = (v: any) =>
            typeof v === "string" ? v.trim() : "";
          const fromObj = (o: any) =>
            o && typeof o === "object"
              ? (str(o.name) || str(o.title) || str(o.label) || str(o.slug))
              : "";

          const val =
            str(p?.brand) ||
            str(p?.brandName) ||
            fromObj(p?.brand) ||
            fromObj(p?.Brand) ||
            (Array.isArray(p?.brands) && p.brands.length
              ? str(p.brands[0])
              : "");

          return val || extractBrand(p) || "";
        })(),
      })),
    [extractBrand]
  );
  const hasInitialProducts = Array.isArray(initialProducts) && initialProducts.length > 0;
  const [products, setProducts] = useState<any[]>(() =>
    hasInitialProducts ? normalizeCatalog(initialProducts as any[]) : []
  );
  const [isProductsLoading, setIsProductsLoading] = useState<boolean>(!hasInitialProducts);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [productsReloadKey, setProductsReloadKey] = useState(0);
  const [personalizedHomeItems, setPersonalizedHomeItems] = useState<any[]>([]);
  const [bestsellerHomeItems, setBestsellerHomeItems] = useState<any[]>([]);
  const [trendingIds, setTrendingIds] = useState<number[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetch('/api/home/trending')
      .then((r) => (r.ok ? r.json() : { ids: [] }))
      .then((d) => {
        if (!cancelled && Array.isArray(d?.ids)) setTrendingIds(d.ids.map(Number).filter(Number.isFinite));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  const [topBrandSignals, setTopBrandSignals] = useState<TopBrandSignal[]>([]);
  // Локальный профиль интересов (для персонализации ОСНОВНОЙ ленты: порядок секций + порядок товаров)
  const [affinity, setAffinity] = useState<{
    catSlugs: string[];             // топ-категории пользователя (сырые слуги, в порядке интереса)
    brandRank: Map<number, number>; // brandId -> ранг (0 = самый любимый)
    brandNames: Map<string, number>;// brandName(lowercase) -> ранг (на случай, если в товаре нет brandId)
    repeatIds: Set<number>;         // товары, что смотрел повторно и не купил
    interest: InterestModel | null; // доли интереса по категориям/подкатегориям/брендам (с затуханием)
  } | null>(null);
  // Своё случайное зерно на каждое открытие страницы: лента немного меняется от захода к заходу,
  // но не «прыгает» во время просмотра.
  const [feedSeed] = useState(() => Math.floor(Math.random() * 1e9));
  // Форма консьерж-сервиса открывается прямо с главной
  const [cmsPromos, setCmsPromos] = useState<HomeCmsPromoConfig[]>([]);
  const [publicPromoCodes, setPublicPromoCodes] = useState<any[]>([]);
  const [promocodeSpace, setPromocodeSpace] = useState<HomePromocodeSpacePayload | null>(null);
  const [restoredHomeProductId, setRestoredHomeProductId] = useState<string | null>(null);
  const [isHomeRecsLoading, setIsHomeRecsLoading] = useState(false);
  const homeSeenRecommendationIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    let cancelled = false;
    let attempts = 0;
    let retryTimer: any = null;

    const sleep = (ms: number) =>
      new Promise((resolve) => setTimeout(resolve, ms));

    const fetchProducts = async () => {
      try {
        attempts += 1;
        const res = await fetch("/api/products?includePremium=1&take=1000&lite=1");
        if (!res.ok) {
          throw new Error(`Failed to load products: ${res.status}`);
        }
        const json = await res.json();
        const arr = Array.isArray(json?.products) ? json.products : [];
        const normalized = normalizeCatalog(arr);

        if (!cancelled) {
          setProducts(normalized);
          setProductsError(null);
          setIsProductsLoading(false);
        }
      } catch (err) {
        if (cancelled) return;
        // Retry a few times to avoid "empty first load" in dev
        if (attempts < 4) {
          const delay = attempts === 1 ? 350 : attempts === 2 ? 700 : 1200;
          retryTimer = setTimeout(fetchProducts, delay);
          return;
        }
        console.error("[home] failed to load products", err);
        setProducts([]);
        setProductsError("Не удалось загрузить товары. Попробуйте ещё раз.");
        setIsProductsLoading(false);
      }
    };

    // Каталог уже пришёл со страницей — первый раз не качаем (повтор только по кнопке «Обновить»).
    if (hasInitialProducts && productsReloadKey === 0) {
      return () => {
        cancelled = true;
      };
    }

    setIsProductsLoading(true);
    fetchProducts();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [normalizeCatalog, productsReloadKey]);

  const fetchHomeRecommendations = useCallback(async (rotate = false) => {
    setIsHomeRecsLoading(true);
    const canPersonalize = canUseOptionalClientData();
    const sessionId = canPersonalize ? getOrCreateEventsSessionId() : "";
    const excludeCsv = rotate
      ? Array.from(homeSeenRecommendationIdsRef.current).join(",")
      : "";

    try {
      const params = new URLSearchParams({ limit: "16", seed: String(Date.now()) });
      if (canPersonalize) params.set("sessionId", sessionId);
      if (canPersonalize && excludeCsv) params.set("exclude", excludeCsv);

      const [personalData, bestsellerRes] = await Promise.all([
        canPersonalize
          ? fetch(`/api/recommendations/personal?${params.toString()}`, {
              cache: "no-store",
              credentials: "include",
            }).then((res) => res.json().catch(() => ({} as any)))
          : Promise.resolve({ items: [], topBrands: [] } as any),
        fetch(`/api/recommendations/bestsellers?limit=12&days=90`, {
          cache: "no-store",
          credentials: "include",
        }),
      ]);

      const bestsellerData = await bestsellerRes.json().catch(() => ({} as any));

      let personalItems = Array.isArray(personalData?.items) ? personalData.items : [];
      if (canPersonalize && !personalItems.length && excludeCsv) {
        homeSeenRecommendationIdsRef.current = new Set();
        const retry = await fetch(
          `/api/recommendations/personal?limit=16&seed=${encodeURIComponent(String(Date.now()))}&sessionId=${encodeURIComponent(sessionId)}`,
          { cache: "no-store", credentials: "include" }
        );
        const retryData = await retry.json().catch(() => ({} as any));
        personalItems = Array.isArray(retryData?.items) ? retryData.items : [];
      }

      if (Array.isArray(personalItems) && personalItems.length) {
        for (const item of personalItems) {
          const id = Number(item?.id);
          if (Number.isFinite(id) && id > 0) homeSeenRecommendationIdsRef.current.add(id);
        }
      }

      setPersonalizedHomeItems(personalItems.slice(0, 16));
      setTopBrandSignals(
        Array.isArray(personalData?.topBrands)
          ? personalData.topBrands.slice(0, 12)
          : []
      );
      setBestsellerHomeItems(Array.isArray(bestsellerData?.items) ? bestsellerData.items.slice(0, 12) : []);
    } catch {
      setPersonalizedHomeItems([]);
      setTopBrandSignals([]);
      setBestsellerHomeItems([]);
    } finally {
      setIsHomeRecsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHomeRecommendations(false);
  }, [fetchHomeRecommendations]);

  // Считаем профиль интересов (локальный + серверные топ-бренды) для персонализации основной ленты.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!canUseOptionalClientData()) { setAffinity(null); return; }
    try {
      const interest = getInterestModel();
      // Категории по актуальному интересу (с затуханием), а не по накопленным счётчикам.
      const catSlugs = Object.entries(interest.categories)
        .sort(([, a], [, b]) => b - a)
        .map(([slug]) => slug);
      if (!catSlugs.length) {
        for (const c of getTopCategories(8)) if (c?.slug) catSlugs.push(String(c.slug).toLowerCase());
      }

      const brandRank = new Map<number, number>();
      const brandNames = new Map<string, number>();
      let rank = 0;
      const addBrand = (id: any, name: any) => {
        const nid = Number(id);
        const nm = typeof name === "string" ? name.trim().toLowerCase() : "";
        const hasId = Number.isFinite(nid) && nid > 0 && !brandRank.has(nid);
        const hasName = nm && !brandNames.has(nm);
        if (!hasId && !hasName) return;
        const r = rank++;
        if (hasId) brandRank.set(nid, r);
        if (hasName) brandNames.set(nm, r);
      };
      for (const b of getTopBrands(8)) addBrand(b?.brandId, b?.brandName);
      // докидываем серверные топ-бренды (из /api/recommendations/personal)
      for (const b of topBrandSignals) addBrand((b as any)?.brandId, (b as any)?.brandName);

      const repeatIds = new Set<number>(
        getRepeatViewedProducts(16)
          .map((p) => Number(p?.productId))
          .filter((n) => Number.isFinite(n) && n > 0)
      );

      if (catSlugs.length === 0 && brandRank.size === 0 && brandNames.size === 0 && repeatIds.size === 0) {
        setAffinity(null);
      } else {
        setAffinity({ catSlugs, brandRank, brandNames, repeatIds, interest });
      }
    } catch {
      setAffinity(null);
    }
  }, [topBrandSignals]);

  useEffect(() => {
    let cancelled = false;

    const loadCmsPromos = async () => {
      try {
        const res = await fetch("/api/home/promos", {
          cache: "no-store",
          credentials: "include",
        });
        const data = await res.json().catch(() => ({} as any));
        if (cancelled) return;
        setCmsPromos(Array.isArray(data?.promos) ? data.promos : []);
      } catch {
        if (!cancelled) setCmsPromos([]);
      }
    };

    loadCmsPromos();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const extractPromosFromPayload = (payload: any): any[] => {
      if (Array.isArray(payload?.promoCodes)) return payload.promoCodes;
      if (Array.isArray(payload?.items)) return payload.items;
      if (Array.isArray(payload?.space?.promoCodes)) return payload.space.promoCodes;
      if (Array.isArray(payload?.space?.items)) return payload.space.items;
      return [];
    };

    const normalizePublicUnlimitedPromos = (rows: any[]): any[] => {
      const now = Date.now();
      return (Array.isArray(rows) ? rows : []).filter((row: any) => {
        const isPublic = row?.userId == null;
        const unlimited = row?.maxRedemptions == null;
        const isActive = row?.isActive !== false;
        const startsAt = row?.startsAt ? new Date(row.startsAt).getTime() : null;
        const endsAt = row?.endsAt ? new Date(row.endsAt).getTime() : null;
        const startsOk = startsAt == null || Number.isNaN(startsAt) || startsAt <= now;
        const endsOk = endsAt == null || Number.isNaN(endsAt) || endsAt >= now;
        return isPublic && unlimited && isActive && startsOk && endsOk;
      });
    };

    const loadPromocodeSpace = async () => {
      try {
        const bust = `t=${encodeURIComponent(String(Date.now()))}`;
        const spaceRes = await fetch(`/api/home/promocode-space?${bust}`, {
          cache: "no-store",
          credentials: "include",
        });
        const data = await spaceRes.json().catch(() => ({} as any));
        if (cancelled) return;

        const fromSpace = extractPromosFromPayload(data);
        const normalizedFromSpace = normalizePublicUnlimitedPromos(fromSpace);
        setPromocodeSpace(data?.space && typeof data.space === "object" ? data.space : null);

        if (normalizedFromSpace.length) {
          setPublicPromoCodes(normalizedFromSpace);
          return;
        }

        const fallbackPromosRes = await fetch(`/api/promocodes?${bust}`, {
          cache: "no-store",
          credentials: "include",
        });
        const fallbackData = await fallbackPromosRes.json().catch(() => ({} as any));
        if (cancelled) return;

        const fallbackFiltered = normalizePublicUnlimitedPromos(
          extractPromosFromPayload(fallbackData)
        );
        setPublicPromoCodes(fallbackFiltered);
      } catch {
        if (!cancelled) {
          setPublicPromoCodes([]);
          setPromocodeSpace(null);
        }
      }
    };

    loadPromocodeSpace();
    return () => {
      cancelled = true;
    };
  }, []);

  const gentleMonsterItems = useMemo(() => {
    const key = (v: any) => String(v || "").toLowerCase();
    const isGM = (p: any) => {
      const brand = key(p?.brand || p?.brandName || extractBrand(p));
      const name = key(p?.name || "");
      return brand.includes("gentle monster") || name.includes("gentle monster");
    };
    const seen = new Set<number>();
    const rows: { id: number; name: string; price: number | null; imageUrl: string | null; brandName: string } [] = [];
    for (const item of products.filter(isGM)) {
      const id = Number(item?.id);
      if (!Number.isFinite(id) || id <= 0 || seen.has(id)) continue;
      seen.add(id);
      rows.push({
        id,
        name: String(item?.name || ""),
        price: Number(item?.price) > 0 ? Number(item?.price) : null,
        imageUrl: Array.isArray(item?.images) && item.images.length ? String(item.images[0]) : (item?.imageUrl ? String(item.imageUrl) : null),
        brandName: "Gentle Monster",
      });
      if (rows.length >= 4) break;
    }
    return rows;
  }, [products, extractBrand]);

  // Новогодние адвент-календари — лента в ленте главной (пропадает после ADVENT_PROMO.endsAt).
  const adventItems = useMemo<AdventShelfItem[]>(() => {
    if (!isAdventPromoActive()) return [];
    const seen = new Set<number>();
    const rows: AdventShelfItem[] = [];
    for (const item of products) {
      if (!isAdventItem(item)) continue;
      const id = Number(item?.id);
      if (!Number.isFinite(id) || id <= 0 || seen.has(id)) continue;
      seen.add(id);
      rows.push({
        id,
        name: String(item?.name || ""),
        brandName: String(item?.brandName || item?.brand || ""),
        price: Number(item?.price) > 0 ? Number(item.price) : null,
        imageUrl: Array.isArray(item?.images) && item.images.length ? String(item.images[0]) : (item?.imageUrl ? String(item.imageUrl) : null),
      });
    }
    // сначала доступные по цене — так лента выглядит приветливее
    return rows.sort((a, b) => (a.price ?? 0) - (b.price ?? 0)).slice(0, 12);
  }, [products]);

  const youMayLikeItems = useMemo(() => {
    const rankedBrandIds = new Map<number, number>();
    for (let i = 0; i < topBrandSignals.length; i += 1) {
      const id = Number(topBrandSignals[i]?.brandId);
      if (!Number.isFinite(id) || id <= 0) continue;
      rankedBrandIds.set(id, i);
    }

    const scored = personalizedHomeItems
      .map((item: any, index: number) => {
        const brandId = Number(item?.brandId);
        const brandRank = rankedBrandIds.has(brandId) ? rankedBrandIds.get(brandId)! : 99;
        const brandBoost = Math.max(0, 60 - brandRank * 8);
        const recScore = Number(item?.recommendation?.score ?? 0) * 100;
        const freshBoost = Math.max(0, 25 - index);
        return { item, score: recScore + brandBoost + freshBoost };
      })
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.item);

    if (scored.length) return scored.slice(0, 8);
    return bestsellerHomeItems.slice(0, 8);
  }, [personalizedHomeItems, bestsellerHomeItems, topBrandSignals]);

  const promoSourceItems = useMemo(() => {
    const merged = [...products, ...personalizedHomeItems, ...bestsellerHomeItems];
    const seen = new Set<number>();
    const rows: any[] = [];
    for (const item of merged) {
      const id = Number(item?.id);
      if (!Number.isFinite(id) || id <= 0 || seen.has(id)) continue;
      seen.add(id);
      rows.push(item);
    }
    return rows;
  }, [products, personalizedHomeItems, bestsellerHomeItems]);


  const cmsPromoItemsById = useMemo<Record<string, HomePromoProduct[]>>(() => {
    const result: Record<string, HomePromoProduct[]> = {};
    const key = (v: any) => String(v || "").toLowerCase();

    const toPromoItem = (item: any): HomePromoProduct => ({
      id: Number(item?.id),
      name: String(item?.name || "Товар"),
      price:
        Number(item?.price) > 0
          ? Number(item?.price)
          : Number(item?.minPrice) > 0
          ? Number(item?.minPrice)
          : Number(item?.amount) > 0
          ? Number(item?.amount)
          : null,
      imageUrl:
        (Array.isArray(item?.images) && item.images.length
          ? String(item.images[0] || "")
          : String(item?.imageUrl || "")) || null,
      brandName: String(item?.brandName || item?.brand || extractBrand(item) || "") || null,
    });

    const sourceById = new Map<number, any>();
    for (const item of promoSourceItems) {
      const id = Number(item?.id);
      if (!Number.isFinite(id) || id <= 0 || sourceById.has(id)) continue;
      sourceById.set(id, item);
    }

    for (const promo of cmsPromos) {
      const seen = new Set<number>();
      const rows: HomePromoProduct[] = [];

      if (Array.isArray(promo.productIds) && promo.productIds.length) {
        for (const pid of promo.productIds) {
          const item = sourceById.get(Number(pid));
          if (!item) continue;
          const id = Number(item?.id);
          if (!Number.isFinite(id) || id <= 0 || seen.has(id)) continue;
          seen.add(id);
          rows.push(toPromoItem(item));
        }
      }

      if (rows.length < promo.maxItems && Array.isArray(promo.brandQueries) && promo.brandQueries.length) {
        const needles = promo.brandQueries.map((v) => key(v)).filter(Boolean);
        for (const item of promoSourceItems) {
          if (rows.length >= promo.maxItems) break;
          const id = Number(item?.id);
          if (!Number.isFinite(id) || id <= 0 || seen.has(id)) continue;

          const brand = key(item?.brand || item?.brandName || extractBrand(item));
          const name = key(item?.name);
          const hit = needles.some((needle) => brand.includes(needle) || name.includes(needle));
          if (!hit) continue;

          seen.add(id);
          rows.push(toPromoItem(item));
        }
      }

      result[promo.id] = rows.slice(0, Math.max(1, promo.maxItems || 8));
    }

    return result;
  }, [cmsPromos, promoSourceItems, extractBrand]);

  const cmsPromosByPosition = useMemo<Record<number, HomeCmsPromoConfig[]>>(() => {
    const grouped: Record<number, HomeCmsPromoConfig[]> = {};
    for (const promo of cmsPromos) {
      const pos = Number.isFinite(Number(promo?.position)) ? Math.max(0, Number(promo.position)) : 0;
      (grouped[pos] ||= []).push(promo);
    }
    return grouped;
  }, [cmsPromos]);
  // URL search params (must be hoisted for sortKey). Читаются через SearchParamsWatcher,
  // чтобы главная рендерилась на сервере.
  const [searchParams, setSearchParams] = useState<URLSearchParams>(() => new URLSearchParams());
  // --- НОРМАЛИЗАЦИЯ КАТЕГОРИЙ / ПОРЯДОК (hoisted, used below) ---
  const ORDER = ["footwear", "clothes", "bags", "accessories", "fragrance", "cosmetics", "headwear"] as const;

  // Источник «сырой» категории из товара: сначала slug из БД/АПИ, затем поле-объект и прочие устаревшие поля
  const getRawCategory = useCallback((p: any) => {
    return (
      p?.categorySlug ??
      p?.category?.slug ??
      p?.main ??
      p?.category ??
      p?.type ??
      p?.categoryId
    );
  }, []);

  const normalizeCategory = useCallback((raw: any): string => {
    if (raw === undefined || raw === null) return "other";
    const vOrig = String(raw).trim();
    if (!vOrig) return "other";

    // приведение: нижний регистр + унификация дефисов
    const v0 = vOrig.toLowerCase().replace(/[—–−]/g, "-");
    const v = v0.replace(/\s+/g, " ");

    // numeric ids from backend (Neon/Prisma)
    const num = Number(v);
    if (!Number.isNaN(num)) {
      const byId: Record<number, string> = {
        1: "footwear",   // обувь
        2: "clothes",    // одежда
        3: "headwear",   // головные уборы
        4: "fragrance",  // парфюмерия
        5: "bags",       // сумки и рюкзаки
        6: "accessories" // аксессуары
      };
      return byId[num] ?? "other";
    }

    // canonical dictionary (включая сами слуги)
    const map: Record<string, string> = {
      // canonical slugs
      footwear: "footwear",
      clothes: "clothes",
      bags: "bags",
      accessories: "accessories",
      fragrance: "fragrance",
      headwear: "headwear",

      // EN — clothes
      clothing: "clothes",
      garments: "clothes",
      apparel: "clothes",
      // RU — clothes
      "одежда": "clothes",

      // EN — footwear
      shoes: "footwear",
      shoe: "footwear",
      sneakers: "footwear",
      sneaker: "footwear",
      boots: "footwear",
      boot: "footwear",
      sandals: "footwear",
      sandal: "footwear",
      // RU — footwear
      "обувь": "footwear",
      "кроссовки": "footwear",

      // accessories (no duplicate "accessories" key)
      accessory: "accessories",
      "аксессуары": "accessories",
      "аксессуар": "accessories",

      // bags (no duplicate "bags" key)
      bag: "bags",
      backpack: "bags",
      "рюкзак": "bags",
      "сумки": "bags",
      "сумка": "bags",
      "сумки-и-рюкзаки": "bags",

      // fragrance (no duplicate "fragrance" key)
      fragrances: "fragrance",
      perfume: "fragrance",
      perfumes: "fragrance",
      "парфюмерия": "fragrance",

      // headwear (no duplicate "headwear" key)
      hats: "headwear",
      hat: "headwear",
      caps: "headwear",
      cap: "headwear",
      beanie: "headwear",
      "шапки": "headwear",
      "головные уборы": "headwear",
      "головные-уборы": "headwear",

      // cosmetics
      cosmetics: "cosmetics",
      cosmetic: "cosmetics",
      beauty: "cosmetics",
      makeup: "cosmetics",
      "косметика": "cosmetics",
    };
    if (map[v]) return map[v];

    // heuristic fallbacks — ОБУВЬ проверяем раньше одежды, а у одежды убрали общий шаблон "wear"
    if (/(shoe|sneak|foot|boot|sand)/.test(v)) return "footwear";
    if (/(bag|pack|рюкзак|сумк)/.test(v)) return "bags";
    if (/(accessor|аксесс)/.test(v)) return "accessories";
    if (/(perf|fragr|парф)/.test(v)) return "fragrance";
    if (/(cosmet|космет|beauty|makeup)/.test(v)) return "cosmetics";
    if (/(hat|cap|beanie|head|шапк|кепк)/.test(v)) return "headwear";
    if (/\b(cloth|apparel|garment)s?\b/.test(v)) return "clothes";

    return "other";
  }, []);

  // Бренды акции «Бьюти-неделя», косметика которых есть в каталоге (нет товаров — нет баннера).
  const beautyBrands = useMemo(() => {
    if (!isBeautyPromoActive()) return [];
    const found = new Set<string>();
    for (const p of products) {
      if (normalizeCategory(getRawCategory(p)) !== "cosmetics") continue;
      const b = beautyBrandOf((p as any)?.brand || (p as any)?.brandName || extractBrand(p));
      if (b) found.add(b.key);
    }
    return BEAUTY_PROMO.brands.filter((b) => found.has(b.key));
  }, [products, extractBrand, normalizeCategory, getRawCategory]);


  // Каталог главной: исключаем premium-товары, но в промо-источниках они доступны.
  const catalog = useMemo(
    () => products.filter((item: any) => !Boolean(item?.premium)),
    [products]
  );
  
  // --- Sorting helpers (hoisted) ---
  const sortKey = (searchParams.get('sort') || 'popular') as 'popular' | 'price-asc' | 'price-desc';
  const sortItems = (list: any[], key: 'popular' | 'price-asc' | 'price-desc') => {
    const copy = [...list];
    if (key === 'price-asc') {
      copy.sort((a, b) => (Number(a?.price) || 0) - (Number(b?.price) || 0));
    } else if (key === 'price-desc') {
      copy.sort((a, b) => (Number(b?.price) || 0) - (Number(a?.price) || 0));
    } else {
      // 'popular' — если есть поле popularity, сортируем, иначе оставляем исходный порядок
      if (copy.length && typeof copy[0]?.popularity === 'number') {
        copy.sort((a, b) => (Number(b?.popularity) || 0) - (Number(a?.popularity) || 0));
      }
    }
    return copy;
  };
  // Синонимы подкатегорий
  const SUB_ALIASES: Record<string, string> = {
    tee: 'tshirts', tees: 'tshirts', tshirt: 'tshirts', tshirts: 'tshirts',
    sneaker: 'sneakers', sneakers: 'sneakers',
    boot: 'boots', boots: 'boots',
    sandal: 'sandals', sandals: 'sandals',
  };

  const normalizeSub = useCallback((raw: any): string | null => {
    if (raw === undefined || raw === null) return null;
    const v = String(raw).trim().toLowerCase();
    if (!v) return null;
    return SUB_ALIASES[v] ?? v;
  }, []);

  // Достаём подкатегорию из товара + нормализуем
  const getProductSubRaw = useCallback((p: any): any => {
    return (
      p?.subCategorySlug ??
      p?.subcategory ??
      p?.subCategory ??
      p?.sub ??
      null
    );
  }, []);

  const productSubNormalized = useCallback((p: any): string | null => {
    // сначала пробуем явные поля
    let s = normalizeSub(getProductSubRaw(p));
    if (s) return s;

    // эвристика из имени/описания, если явного поля нет
    try {
      const hay = `${p?.name || ''} ${p?.description || ''}`.toLowerCase();
      if (/(boot|ботинк)/.test(hay)) return 'boots';
      if (/(sneak|кроссовк|yeezy|dunk)/.test(hay)) return 'sneakers';
      if (/(tee|t-shirt|футболк)/.test(hay)) return 'tshirts';
      if (/(hood|худи|толстовк)/.test(hay)) return 'hoodies';
      if (/(bag|сумк|рюкзак)/.test(hay)) return 'bags';
    } catch {}
    return null;
  }, [normalizeSub, getProductSubRaw]);

  const filtered = useMemo(() => catalog, [catalog]);

  // Сортировка поверх фильтра
  const visibleProducts = useMemo(() => sortItems(filtered, sortKey), [filtered, sortKey]);

  // Смешанная персональная лента: категории вперемешку, пропорционально интересу.
  // Только при сортировке «популярное» — если человек сам выбрал сортировку по цене, не вмешиваемся.
  const personalMix = useMemo(() => {
    const interest = affinity?.interest;
    if (!interest || sortKey !== "popular" || !catalog.length) return [] as any[];
    return buildPersonalMix(
      catalog as any[],
      interest,
      {
        categoryOf: (p: any) => normalizeCategory(getRawCategory(p)),
        subcategoryOf: (p: any) => productSubNormalized(p),
        normalizeCategory: (slug: string) => normalizeCategory(slug),
      },
      { limit: 60, seed: feedSeed }
    );
  }, [affinity, sortKey, catalog, normalizeCategory, getRawCategory, productSubNormalized, feedSeed]);

  // Подпись к ленте: 1–2 главные категории интереса.
  const mixTopLabels = useMemo(() => {
    const interest = affinity?.interest;
    if (!interest || !personalMix.length) return [] as string[];
    return Object.entries(categoryShares(interest, normalizeCategory))
      .filter(([k, w]) => w >= 0.2 && LABELS[k])
      .sort(([, a], [, b]) => b - a)
      .slice(0, 2)
      .map(([k]) => LABELS[k].toLowerCase());
  }, [affinity, personalMix, normalizeCategory]);

  // Группировка отфильтрованных товаров по основным категориям
  const groupedVisible = useMemo(() => {
    const result: Record<string, any[]> = {};
    for (const p of visibleProducts) {
      const main = normalizeCategory(getRawCategory(p as any));
      (result[main] ||= []).push(p);
    }

    // Персонализация порядка товаров внутри секций — только для дефолтной сортировки «популярное».
    // При явном выборе сортировки по цене уважаем выбор пользователя и не вмешиваемся.
    if (affinity && sortKey === "popular") {
      const interest = affinity.interest;
      const helpers = {
        categoryOf: (p: any) => normalizeCategory(getRawCategory(p)),
        subcategoryOf: (p: any) => productSubNormalized(p),
      };
      const scoreOf = (p: any): number => {
        if (interest && interest.signalCount > 0) {
          // Та же оценка, что у персональной ленты (без случайной добавки) + повторные просмотры наверх.
          const pid = Number(p?.id);
          return scoreProduct(p, interest, helpers) + (affinity.repeatIds.has(pid) ? 5 : 0);
        }
        let s = 0;
        const bid = Number(p?.brandId);
        if (Number.isFinite(bid) && affinity.brandRank.has(bid)) {
          s += 200 - affinity.brandRank.get(bid)! * 12;
        } else {
          const bn = typeof p?.brand === "string" ? p.brand.trim().toLowerCase() : "";
          if (bn && affinity.brandNames.has(bn)) s += 200 - affinity.brandNames.get(bn)! * 12;
        }
        const pid = Number(p?.id);
        if (Number.isFinite(pid) && affinity.repeatIds.has(pid)) s += 500; // «хочет, но не купил» — выше всего
        return s;
      };
      for (const key of Object.keys(result)) {
        result[key] = result[key]
          .map((p, idx) => ({ p, idx, s: scoreOf(p) }))
          .sort((a, b) => b.s - a.s || a.idx - b.idx) // стабильно: при равенстве — исходный порядок
          .map((x) => x.p);
      }
    }

    // Одинаковые модели разных цветов не ставим подряд: сначала по одной каждой модели.
    if (sortKey === "popular") {
      for (const key of Object.keys(result)) result[key] = diversify(result[key]);
    }

    // Персональная лента «Подобрано для вас» — отдельным разделом над категориями.
    if (personalMix.length) result[PERSONAL_MIX_KEY] = personalMix;

    // Подборки над категориями — только при обычной сортировке.
    if (sortKey === "popular" && catalog.length) {
      const priceOf = (p: any) => getMinPrice(p) || Number(p?.price) || 0;
      const byId = new Map<number, any>(catalog.map((p: any) => [Number(p.id), p]));
      const byPopularity = [...catalog].sort(
        (a: any, b: any) => (Number(b?.popularity) || 0) - (Number(a?.popularity) || 0)
      );
      // «Сейчас смотрят»: реальные просмотры за месяц, добор — по популярности
      const trending = diversify(
        [...trendingIds.map((id) => byId.get(id)).filter(Boolean), ...byPopularity],
        2
      ).slice(0, 24);
      // Что уже видно в первой восьмёрке соседней подборки — во второй не повторяем
      const shown = new Set<number>(trending.slice(0, HOME_SECTION_COUNT).map((p: any) => Number(p.id)));
      // «До 15 000 ₽»: вперемешку по категориям, чтобы были не только помады
      const cheap = byPopularity.filter((p: any) => {
        const price = priceOf(p);
        return price > 0 && price <= UNDER_PRICE && !shown.has(Number(p.id));
      });
      const cheapByCat = new Map<string, any[]>();
      for (const p of diversify(cheap, 3)) {
        const c = normalizeCategory(getRawCategory(p));
        (cheapByCat.get(c) ?? cheapByCat.set(c, []).get(c)!).push(p);
      }
      const cheapMixed: any[] = [];
      const lists = [...cheapByCat.values()];
      for (let i = 0; cheapMixed.length < 24 && lists.some((l) => l[i]); i++) {
        for (const l of lists) if (l[i] && cheapMixed.length < 24) cheapMixed.push(l[i]);
      }
      for (const p of cheapMixed.slice(0, HOME_SECTION_COUNT)) shown.add(Number(p.id));
      // «Новинки»: по дате добавления
      const fresh = diversify(
        [...catalog].filter((p: any) => !shown.has(Number(p.id))).sort(
          (a: any, b: any) => new Date(b?.createdAt || 0).getTime() - new Date(a?.createdAt || 0).getTime()
        ),
        2
      ).slice(0, 24);
      if (trending.length >= 4) result[TRENDING_KEY] = trending;
      if (cheapMixed.length >= 4) result[UNDER_KEY] = cheapMixed;
      if (fresh.length >= 4) result[NEW_KEY] = fresh;
    }

    return result;
    // getMinPrice — обычная функция компонента, на результат не влияет между рендерами
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleProducts, normalizeCategory, getRawCategory, productSubNormalized, affinity, sortKey, personalMix, catalog, trendingIds]);

  // Порядок секций на странице (из ORDER, затем остальные по алфавиту)
  const sectionOrder = useMemo(() => {
    const curated = CURATED_KEYS.filter((k) => groupedVisible[k]?.length);
    const present = Object.keys(groupedVisible).filter(
      (k) => k !== PERSONAL_MIX_KEY && !(CURATED_KEYS as readonly string[]).includes(k)
    );
    const known = ORDER.filter((k) => present.includes(k as string)) as string[];
    const rest = present.filter((k) => !(ORDER as readonly string[]).includes(k)).sort();
    const base = [...known, ...rest];
    const mixFirst = [
      ...(groupedVisible[PERSONAL_MIX_KEY]?.length ? [PERSONAL_MIX_KEY] : []),
      ...curated,
    ];

    // Персонализация порядка СЕКЦИЙ: категории с заметным интересом — наверх, по силе интереса.
    const interest = affinity?.interest;
    if (interest && Object.keys(interest.categories).length) {
      return [...mixFirst, ...orderSectionsByInterest(base, categoryShares(interest, normalizeCategory))];
    }
    if (affinity && affinity.catSlugs.length) {
      const prefKeys: string[] = [];
      for (const slug of affinity.catSlugs) {
        const key = normalizeCategory(slug);
        if (base.includes(key) && !prefKeys.includes(key)) prefKeys.push(key);
      }
      if (prefKeys.length) {
        return [...mixFirst, ...prefKeys, ...base.filter((k) => !prefKeys.includes(k))];
      }
    }
    return [...mixFirst, ...base];
  }, [groupedVisible, affinity, normalizeCategory]);

  // --- "Показать больше" per category ---
  const DEFAULT_COUNT = HOME_SECTION_COUNT; // остальное — «Смотреть все» / «Показать ещё»
  const LOAD_STEP = 30;          // items to add on each "Показать больше"
  const [visibleByCat, setVisibleByCat] = useState<Record<string, number>>({});

  // Ensure visible counts exist and never exceed actual totals; drop stale categories
  useEffect(() => {
    setVisibleByCat((prev) => {
      const next: Record<string, number> = { ...prev };
      let changed = false;

      sectionOrder.forEach((cat) => {
        const total = (groupedVisible[cat] || []).length;
        const minDefault = Math.min(DEFAULT_COUNT, total);
        const current = next[cat]; // may be undefined
        // Clamp down to total when filters narrow results,
        // and clamp up to at least DEFAULT_COUNT when filters are cleared.
        const normalized = Math.min(Math.max((current ?? minDefault), minDefault), total);
        if (next[cat] !== normalized) { next[cat] = normalized; changed = true; }
      });

      // remove categories no longer present
      Object.keys(next).forEach((k) => {
        if (!sectionOrder.includes(k)) { delete next[k]; changed = true; }
      });

      return changed ? next : prev;
    });
  }, [sectionOrder, groupedVisible]);

  // Счетчик активных фильтров
  

  const [showAnimation, setShowAnimation] = useState(false);
  const [heroFade, setHeroFade] = useState(0); // 0..1 based on scrollY
  const heroFadeRef = useRef(0);
  const [isHeroInView, setIsHeroInView] = useState(true);
  const { user } = useUser();
  const [isScrollingProgrammatically, setIsScrollingProgrammatically] = useState(false);
  // Touch-only: swipe preview on product cards (do not block normal click on desktop)
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const lastSwipeRef = useRef<{ id: string | null; ts: number }>({ id: null, ts: 0 });
  // На телефоне подборки — горизонтальные ленты (раньше каждая занимала почти два экрана).
  const [isNarrow, setIsNarrow] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(max-width: 767px)');
    const update = () => setIsNarrow(mql.matches);
    update();
    try {
      mql.addEventListener('change', update);
      return () => mql.removeEventListener('change', update);
    } catch {
      return;
    }
  }, []);

  // Detect touch / coarse pointer (enable swipe preview only there)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const compute = () => {
      const coarse =
        (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) ||
        (typeof window.matchMedia === 'function' && window.matchMedia('(hover: none)').matches) ||
        (navigator as any)?.maxTouchPoints > 0 ||
        ('ontouchstart' in window);
      setIsTouchDevice(!!coarse);
    };
    compute();
    try {
      const mql = window.matchMedia('(pointer: coarse)');
      const onChange = () => compute();
      if (mql?.addEventListener) mql.addEventListener('change', onChange);
      else if ((mql as any)?.addListener) (mql as any).addListener(onChange);
      return () => {
        if (mql?.removeEventListener) mql.removeEventListener('change', onChange);
        else if ((mql as any)?.removeListener) (mql as any).removeListener(onChange);
      };
    } catch {
      return;
    }
  }, []);

  // Маркируем текущий раздел как обычный и отключаем премиум-интро при возврате по логотипу
  useEffect(() => {
    try {
      sessionStorage.setItem('lastSection', 'default');
      sessionStorage.setItem('premiumEntry', 'default');
    } catch {}
  }, []);

  // Возврат к карточке на главной: скроллим к последнему товару (или к сохранённой позиции)
  useEffect(() => {
    try {
      const shouldRestore = sessionStorage.getItem('restoreScroll') === '1';
      if (!shouldRestore) return;

      // Сбрасываем флаг всегда, чтобы он не зависал между сессиями
      sessionStorage.removeItem('restoreScroll');
      const tsRaw = sessionStorage.getItem('restoreScrollAt');
      sessionStorage.removeItem('restoreScrollAt');

      const ts = tsRaw ? Number(tsRaw) : 0;
      if (ts && Date.now() - ts > 5 * 60 * 1000) return;

      const lastRoute = sessionStorage.getItem('lastListRoute');
      const lastProductId = sessionStorage.getItem('lastProductId');
      const lastScrollYRaw = sessionStorage.getItem('lastScrollY');
      const lastScrollY = lastScrollYRaw ? Number(lastScrollYRaw) : NaN;

      // Проверяем что возвращаемся именно на главную
      const isHomeRoute = !lastRoute || lastRoute.split('?')[0] === '/';
      if (!isHomeRoute) return;

      const highlight = (id: string) => {
        setRestoredHomeProductId(id);
        window.setTimeout(() => setRestoredHomeProductId((prev) => (prev === id ? null : prev)), 2200);
      };

      const tryRestore = (attempt = 0) => {
        if (lastProductId) {
          const el = document.getElementById(`product-${lastProductId}`);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            highlight(lastProductId);
            return;
          }
        }
        if (attempt < 24) {
          window.setTimeout(() => tryRestore(attempt + 1), 80);
          return;
        }
        if (!Number.isNaN(lastScrollY)) {
          window.scrollTo({ top: lastScrollY, behavior: 'smooth' });
        }
      };

      window.setTimeout(() => tryRestore(0), 0);
    } catch {}
  }, []);
  
  useEffect(() => {
    if (searchParams.get("premium") === "true") {
      if (reduceMotion || balancedMotion) {
        setShowAnimation(false);
        return;
      }
      setShowAnimation(true);
      const timeoutId = window.setTimeout(() => {
        setShowAnimation(false);
      }, 1500);
      return () => window.clearTimeout(timeoutId);
    }
    return;
  }, [searchParams, reduceMotion, balancedMotion]);

  // Products skeleton for loading state
  const ProductsSkeleton = () => {
    const items = Array.from({ length: 8 });
    return (
      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-3 gap-y-5 sm:gap-4 px-3 sm:px-0">
        {items.map((_, i) => (
          <div
            key={i}
            className="rounded-2xl bg-white/80 border border-black/5 shadow-sm overflow-hidden animate-pulse"
          >
            <div className="w-full aspect-[4/3] bg-gray-200/80" />
            <div className="p-3 space-y-2">
              <div className="h-3 w-16 bg-gray-200 rounded-full" />
              <div className="h-4 w-3/4 bg-gray-200 rounded-md" />
              <div className="h-3 w-1/2 bg-gray-200 rounded-md" />
              <div className="h-4 w-1/3 bg-gray-200 rounded-md" />
            </div>
          </div>
        ))}
      </div>
    );
  };

  // Parallax value computed only on client, also compute heroFade
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hero = document.getElementById("home-hero");
    if (!hero) return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsHeroInView(Boolean(entry?.isIntersecting)),
      { root: null, threshold: 0.01 }
    );
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  // Parallax value computed only while hero block is visible
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let raf: number | null = null;

    const compute = (force = false) => {
      if (!force && !isHeroInView) return;
      const y = window.scrollY || 0;

      // Stronger hero disappearance: 0..1 within first ~320px of scroll.
      const raw = Math.min(1, Math.max(0, y / 320));
      // Smoothstep easing for nicer feel
      const t = raw * raw * (3 - 2 * raw);
      const nextFade = reduceMotion ? t * 0.7 : balancedMotion ? t * 0.85 : t;
      // Avoid full Home rerender on every scroll tick.
      if (Math.abs(nextFade - heroFadeRef.current) > 0.018) {
        heroFadeRef.current = nextFade;
        setHeroFade(nextFade);
      }
    };

    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        compute();
        raf = null;
      });
    };
    const onPageShow = () => {
      setIsHeroInView(true);
      requestAnimationFrame(() => compute(true));
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        requestAnimationFrame(() => compute(true));
      }
    };

    // initial value
    compute(true);

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pageshow', onPageShow);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pageshow', onPageShow);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [reduceMotion, balancedMotion, isHeroInView]);

  // Для кнопки "Смотреть каталог"
  const [isHovered, setIsHovered] = useState(false);


  // --- Modal state for hero slides ---
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeSlide, setActiveSlide] = useState<number | null>(null);
  const openModal = (i: number) => { setActiveSlide(i); setIsModalOpen(true); };
  const closeModal = () => { setIsModalOpen(false); setActiveSlide(null); };

  // --- Modal state for product gallery preview ---
  const [productPreviewOpen, setProductPreviewOpen] = useState(false);
  const [previewProduct, setPreviewProduct] = useState<any>(null);
  const [previewImageIdx, setPreviewImageIdx] = useState(0);
  
  const openProductPreview = (product: any) => {
    setPreviewProduct(product);
    setPreviewImageIdx(0);
    setProductPreviewOpen(true);
  };
  
  const closeProductPreview = () => {
    setProductPreviewOpen(false);
    setPreviewProduct(null);
    setPreviewImageIdx(0);
  };

  // Close on ESC
  useEffect(() => {
    if (!isModalOpen && !productPreviewOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (productPreviewOpen) closeProductPreview();
        else if (isModalOpen) closeModal();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isModalOpen, productPreviewOpen]);

  // Lock body scroll when any modal is open.
  // Use a counter ref so nested open/close doesn't leave scroll permanently locked.
  const scrollLockCountRef = useRef(0);
  useEffect(() => {
    const shouldLock = isModalOpen || productPreviewOpen;
    if (shouldLock) {
      scrollLockCountRef.current += 1;
      if (scrollLockCountRef.current === 1) {
        document.body.style.overflow = 'hidden';
      }
      return () => {
        scrollLockCountRef.current = Math.max(0, scrollLockCountRef.current - 1);
        if (scrollLockCountRef.current === 0) {
          document.body.style.overflow = '';
        }
      };
    }
  }, [isModalOpen, productPreviewOpen]);
// Лочим скролл, пока открыт мобильный/планшетный Drawer фильтров
  
  // Плавный скролл к элементу с учётом высоты шапки
  const smoothScrollToElement = useCallback((element: HTMLElement) => {
    setIsScrollingProgrammatically(true);

    const getHeaderOffset = () => {
      try {
        const cs = getComputedStyle(document.documentElement);
        const h = parseFloat(cs.getPropertyValue('--header-h')) || 80;
        const safe = parseFloat(cs.getPropertyValue('--safe-top')) || 0;
        return h + safe + 10; // небольшой зазор
      } catch {
        return 90;
      }
    };

    const scrollNow = () => {
      const rect = element.getBoundingClientRect();
      const target = window.scrollY + rect.top - getHeaderOffset();
      window.scrollTo({ top: target, behavior: 'smooth' });

      // проверка через небольшой интервал и мягкая коррекция, если нужно
      window.setTimeout(() => {
        const rect2 = element.getBoundingClientRect();
        const target2 = window.scrollY + rect2.top - getHeaderOffset();
        if (Math.abs(target2 - window.scrollY) > 4) {
          window.scrollTo({ top: target2, behavior: 'smooth' });
        }
      }, 320);

      window.setTimeout(() => setIsScrollingProgrammatically(false), 1000);
    };

    // даём вначале примениться состояниям/оверлею
    requestAnimationFrame(scrollNow);
  }, []);

  const handleHeroCta = useCallback(
    (hash?: string) => {
      if (!hash) return;
      const key = hash.replace("#", "");
      const el = document.querySelector(`[data-anchor="${key}"]`) as HTMLElement | null;
      if (el) {
        smoothScrollToElement(el);
        return;
      }
      // fallback to hash navigation
      try {
        window.location.hash = hash;
      } catch {}
    },
    [smoothScrollToElement]
  );

  // Категории, порядок, соответствия
  const idMap: Record<string, number> = {
    footwear: 1,     // Обувь
    clothes: 2,      // Одежда
    headwear: 3,     // Головные уборы
    fragrance: 4,    // Парфюмерия
    bags: 5,         // Сумки и рюкзаки
    accessories: 6   // Аксессуары
  };

  // Группировка товаров по категориям
  const byMain = useMemo(() => {
    const result: Record<string, any[]> = {};
    for (const p of catalog) {
      const main = normalizeCategory(getRawCategory(p as any));
      (result[main] ||= []).push(p);
    }
    return result;
  }, [catalog, normalizeCategory, getRawCategory]);

  return (
    <>
      <SearchParamsWatcher onChange={setSearchParams} />
      {/* Главный заголовок страницы для поисковиков и экранных читалок; визуально его роль играет баннер */}
      <h1 className="sr-only">Stage Store — интернет-магазин оригинальной брендовой одежды, обуви, сумок и аксессуаров в Москве</h1>
      {/* Анимация Premium */}
      <AnimatePresence>
        {showAnimation && (
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "-100%" }}
            transition={{ duration: reduceMotion ? 0.25 : 1.5, ease: "easeInOut" }}
            className="fixed bottom-0 left-0 right-0 h-screen bg-black flex justify-center items-center text-white text-4xl font-bold z-50"
          >
            <motion.span
              initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.5 }}
              transition={{ duration: reduceMotion ? 0.2 : 1 }}
              className="relative"
            >
              Premium
              <Image
                src="/img/звезддочкиии.png"
                alt="Stars"
                width={40}
                height={40}
                className={`absolute -top-4 -right-4 ${reduceMotion ? "" : "animate-spin"}`}
              />
              <Image
                src="/img/звездочкиии.png"
                alt="Stars"
                width={40}
                height={40}
                className={`absolute -bottom-4 -left-4 ${reduceMotion ? "" : "animate-spin"}`}
              />
            </motion.span>
          </motion.div>
        )}
      </AnimatePresence>




      <motion.div
        id="home-hero"
        className="hero-bleed-top relative z-0 w-screen overflow-hidden bg-black transform-gpu will-change-transform"
        style={{
          height: '100svh', maxHeight: 820, minHeight: 560,
          opacity: 1 - heroFade * 0.92,
          filter: reduceMotion || balancedMotion ? "none" : `blur(${heroFade * 4}px)`,
          transform: reduceMotion
            ? `translateY(${-heroFade * 16}px) scale(${1 - heroFade * 0.02})`
            : balancedMotion
            ? `translateY(${-heroFade * 24}px) scale(${1 - heroFade * 0.04})`
            : `translateY(${-heroFade * 36}px) scale(${1 - heroFade * 0.06})`,
        }}
        aria-hidden={heroFade > 0.98}
      >
        <BannerMargiela />
        {/* HERO pagination bullets styling + animation */}
        <style jsx global>{`
          /* Hero slider pagination bullets */
          .hero-pagination {
            position: absolute !important;
            left: 0 !important;
            right: 0 !important;
            bottom: 18px !important;
            width: 100% !important;
            display: flex;
            justify-content: center;
            align-items: center;
            gap: 8px;
            z-index: 60;
            pointer-events: auto;
          }

          .swiper-pagination-bullet {
            width: 18px;
            height: 2px;
            border-radius: 9999px;
            background: #ffffff;
            opacity: 1;
            position: relative;
            overflow: hidden;
            transform: translateZ(0);
            transition:
              width 320ms cubic-bezier(0.2, 0.8, 0.2, 1),
              opacity 220ms ease,
              transform 320ms cubic-bezier(0.2, 0.8, 0.2, 1),
              background-color 320ms ease,
              box-shadow 320ms ease;
            /* Только черный/белый: белая полоска + черная обводка */
            box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.65), 0 2px 8px rgba(0, 0, 0, 0.22);
          }

          .swiper-pagination-bullet:hover {
            transform: scale(1.15);
            opacity: 0.9;
          }

          /* Active bullet becomes wider to indicate current slide */
          .swiper-pagination-bullet-active {
            width: 36px;
            transform: scale(1.05);
            background: #ffffff;
            box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.85), 0 10px 24px rgba(0, 0, 0, 0.28);
          }

          /* Respect reduced motion */
          @media (prefers-reduced-motion: reduce) {
            .swiper-pagination-bullet,
            .swiper-pagination-bullet-active {
              transition: none !important;
            }
          }
        `}</style>


      </motion.div>

      {/* Stories bar */}
      <div className="w-full">
        <Stories initialStories={initialStories} />
      </div>

      {/* Premium button under Stories (desktop + mobile) */}
      <div className="px-4 sm:px-6 mt-3">
        <div className="hidden sm:flex justify-center">
          <Link
            href="/premium"
            className="inline-flex items-center justify-center gap-5 rounded-[28px] bg-black text-white px-16 py-7 text-2xl font-semibold shadow-md hover:bg-white hover:text-black hover:shadow-lg transition"
            onClick={() => {
              try { sessionStorage.setItem("premiumEntry", "stories"); } catch {}
            }}
          >
            <span className="text-lg uppercase tracking-[0.18em] opacity-70">
              Premium
            </span>
            <span>Эксклюзивный раздел</span>
          </Link>
        </div>
        <div className="sm:hidden">
          <Link
            href="/premium"
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-black text-white px-5 py-4 text-sm font-semibold shadow-sm hover:bg-white hover:text-black hover:shadow-md transition"
            onClick={() => {
              try { sessionStorage.setItem("premiumEntry", "stories"); } catch {}
            }}
          >
            <span className="text-xs uppercase tracking-[0.16em] opacity-70">
              Premium
            </span>
            <span>Эксклюзивный раздел</span>
          </Link>
        </div>
      </div>

      <div className="h-4 sm:h-6" />
      <Container className="mt-6 pb-14">
        {/* Категории — главная навигация, сразу под сторис. На телефоне — компактная сетка 3×2. */}
        <nav aria-label="Категории" className="mb-8 px-3 sm:px-0">
          <div className="grid grid-cols-3 gap-2 sm:gap-3 xl:grid-cols-6">
            {HOME_CATEGORY_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group relative min-h-[104px] overflow-hidden rounded-2xl bg-black text-white shadow-sm sm:min-h-[160px] sm:rounded-[26px] sm:shadow-md"
              >
                <Image
                  src={getOptimizedImageUrl(item.image, { width: 480, quality: 72 })}
                  alt=""
                  fill
                  unoptimized
                  sizes="(max-width: 1280px) 33vw, 17vw"
                  className="object-cover opacity-80 transition duration-500 group-hover:scale-105 group-hover:opacity-100"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-2.5 sm:p-4">
                  <h3 className="text-sm font-black tracking-[-0.02em] drop-shadow-lg sm:text-lg">{item.label}</h3>
                </div>
              </Link>
            ))}
          </div>
        </nav>
        {/* Как проходит заказ: подлинность, сроки, доставка, возврат */}
        <TrustStrip className="mx-3 mb-10 sm:mx-0" />
        <section className="mb-14 px-3 sm:px-0">
          {/* Gateway grid: 2-col mobile (Premium full-width, Sale+Catalog side-by-side), 4-col desktop */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-4">
            {/* Premium — full width on all screens */}
            <Link
              href={HOME_GATEWAYS[0].href}
              className={[
                "group relative col-span-2 overflow-hidden rounded-[24px] sm:rounded-[32px] p-4 sm:p-6 shadow-sm transition duration-500 hover:-translate-y-1 hover:shadow-xl",
                HOME_GATEWAYS[0].className,
              ].join(" ")}
            >
              {/* Background photo */}
              <Image
                src="/ik/qowmy92ny/stage/products/gallery/2026-06-05%2017.18.55.jpg"
                alt=""
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover opacity-30 transition duration-500 group-hover:opacity-40 group-hover:scale-105"
                unoptimized
              />
              <div className="absolute right-[-42px] top-[-42px] h-28 w-28 rounded-full border border-current opacity-15 transition duration-500 group-hover:scale-125" />
              <h3 className="mt-4 sm:mt-8 max-w-sm text-xl sm:text-4xl font-black leading-none tracking-[-0.05em] relative">
                {HOME_GATEWAYS[0].title}
              </h3>
              <p className="mt-2 sm:mt-4 max-w-md text-xs sm:text-sm leading-5 sm:leading-6 opacity-65 line-clamp-2 sm:line-clamp-none relative">
                {HOME_GATEWAYS[0].text}
              </p>
              <span className="mt-4 sm:mt-8 inline-flex rounded-full border border-current px-3 sm:px-4 py-1.5 sm:py-2 text-[10px] sm:text-xs font-semibold uppercase tracking-[0.16em] opacity-80 transition group-hover:opacity-100 relative">
                {HOME_GATEWAYS[0].cta}
              </span>
            </Link>

            {/* Бренды + Консьерж — рядом на телефоне, по колонке на компьютере */}
            {HOME_GATEWAYS.slice(1).map((item) => {
              const isConcierge = item.href === "/concierge";
              const inner = (
                <>
                  <div className="absolute right-[-42px] top-[-42px] h-28 w-28 rounded-full border border-current opacity-15 transition duration-500 group-hover:scale-125" />
                  {isConcierge && (
                    <span className="relative mb-1 inline-flex w-fit items-center gap-1.5 rounded-full border border-current/30 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.18em] opacity-70">
                      <Sparkles size={10} /> Личный подбор
                    </span>
                  )}
                  <h3 className="mt-3 sm:mt-8 text-base sm:text-4xl font-black leading-tight sm:leading-none tracking-[-0.04em] sm:tracking-[-0.05em] relative">
                    {item.title}
                  </h3>
                  <p className="mt-2 sm:mt-4 text-[11px] sm:text-sm leading-5 sm:leading-6 opacity-65 line-clamp-3 sm:line-clamp-none hidden sm:block relative">
                    {item.text}
                  </p>
                  <span className="mt-4 sm:mt-8 w-fit inline-flex rounded-full border border-current px-3 sm:px-4 py-1.5 sm:py-2 text-[10px] sm:text-xs font-semibold uppercase tracking-[0.16em] opacity-80 transition group-hover:opacity-100 relative">
                    {item.cta}
                  </span>
                </>
              );

              const cls = [
                "group relative col-span-1 flex flex-col overflow-hidden rounded-[24px] sm:rounded-[32px] p-4 sm:p-6 shadow-sm transition duration-500 hover:-translate-y-1 hover:shadow-xl",
                item.className,
              ].join(" ");

              // Консьерж ведёт на отдельную страницу с пошаговой заявкой.
              return (
                <Link key={item.href} href={item.href} className={cls}>
                  {inner}
                </Link>
              );
            })}
          </div>

          <div className="mt-2.5 sm:mt-4 grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-2">
            {HOME_GENDER_SELECTIONS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group relative min-h-[160px] sm:min-h-[260px] md:min-h-[340px] overflow-hidden rounded-[24px] sm:rounded-[34px] bg-black text-white shadow-sm transition duration-500 hover:-translate-y-1 hover:shadow-xl"
              >
                {item.image && (
                  <Image
                    src={toProxiedImageUrl(item.image)}
                    alt=""
                    fill
                    sizes="(max-width: 768px) 50vw, 50vw"
                    className="opacity-75 grayscale transition duration-700 group-hover:scale-105 group-hover:opacity-90"
                    style={{
                      objectFit: "cover",
                      objectPosition: (() => {
                        const off = Number((item as any).imageOffsetY);
                        // знак выносим наружу: calc(50% + -90px) — невалидный CSS
                        if (Number.isFinite(off) && off !== 0) {
                          return `center calc(50% ${off < 0 ? "-" : "+"} ${Math.abs(off)}px)`;
                        }
                        return (item as any).objectPosition ?? "center";
                      })(),
                    }}
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/25 to-transparent" />
                <div className="absolute inset-0 flex flex-col justify-end p-4 sm:p-6 md:p-8">
                  {/* Тонкая обводка + затемнение: paint-order рисует контур ПОД буквами,
                      иначе штрих съедает форму шрифта. */}
                  <h3
                    className="mt-1.5 sm:mt-3 max-w-xs text-2xl sm:text-4xl md:text-6xl font-black uppercase leading-[0.9] tracking-[-0.07em]
                               [paint-order:stroke_fill] [-webkit-text-stroke:1px_rgba(0,0,0,0.55)]
                               sm:[-webkit-text-stroke:1.5px_rgba(0,0,0,0.55)] md:[-webkit-text-stroke:2px_rgba(0,0,0,0.55)]"
                    style={{ textShadow: "0 2px 14px rgba(0,0,0,0.35)" }}
                  >
                    {item.title}
                  </h3>
                  <span className="mt-3 sm:mt-6 w-fit rounded-full border border-white/45 px-3 sm:px-4 py-1 sm:py-2 text-[10px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-white/85 transition group-hover:border-white group-hover:text-white">
                    Смотреть
                  </span>
                </div>
              </Link>
            ))}
          </div>

        </section>

        {/* ── Персонализация: "Снова смотришь" ── */}
        <RepeatViewedSection />

        <div className="grid grid-cols-1 gap-6">
          {/* PRODUCTS BY CATEGORY */}
          <section className="space-y-10">
            {isProductsLoading ? (
              <ProductsSkeleton />
            ) : (
              <>
                {productsError && (
                  <div className="text-center text-sm text-gray-500 py-8 space-y-3">
                    <div>{productsError}</div>
                    <button
                      type="button"
                      className="inline-flex items-center justify-center rounded-full border border-gray-300 px-4 py-2 text-xs font-semibold text-gray-700 hover:border-black hover:text-black transition"
                      onClick={() => {
                        setProductsError(null);
                        setIsProductsLoading(true);
                        setProductsReloadKey((k) => k + 1);
                      }}
                    >
                      Повторить
                    </button>
                  </div>
                )}

                {!productsError && !sectionOrder.length && (
                  <div className="text-center text-sm text-gray-500 py-8">
                    По выбранным фильтрам ничего не найдено
                  </div>
                )}

                {sectionOrder.map((main, sectionIndex) => {
                  const items = groupedVisible[main] || [];
                  if (!items.length) return null;

                  const anchorId = idMap[main] ? `category-${idMap[main]}` : undefined;
                  const displayLimit = visibleByCat[main] ?? DEFAULT_COUNT;
                  const displayList = items.slice(0, displayLimit);
                  const canShowLess = displayLimit > DEFAULT_COUNT;
                  const hasMore = items.length > displayList.length;
                  const cmsPromosAtSection = cmsPromosByPosition[sectionIndex] || [];

                  return (
                    <Fragment key={`sec-wrap-${main}`}>
                      {cmsPromosAtSection.map((promo) => (
                        <div key={`cms-promo-${promo.id}`} className="px-3 sm:px-0">
                          <CmsPromoBlock promo={promo} items={cmsPromoItemsById[promo.id] || []} />
                        </div>
                      ))}
                      {sectionIndex === 1 && adventItems.length > 0 && (
                        <div className="px-3 sm:px-0">
                          <AdventShelf items={adventItems} />
                        </div>
                      )}
                      {sectionIndex === 1 && gentleMonsterItems.length > 0 && (
                        <div className="px-3 sm:px-0">
                          <GentleMonsterBanner products={gentleMonsterItems} />
                        </div>
                      )}
                      {sectionIndex === 2 && beautyBrands.length > 0 && (
                        <div className="px-3 sm:px-0">
                          <BeautyWeekBanner brands={beautyBrands} />
                        </div>
                      )}
                      {sectionIndex === 3 && (
                        <div className="w-full">
                          <StoneIslandBanner />
                        </div>
                      )}
                      {sectionIndex === 4 && (
                        <div className="px-3 sm:px-0">
                          <HomeFeedInsert
                            title="Вам может понравиться"
                            items={youMayLikeItems}
                            variant="personal"
                            eyebrow="Персонально"
                            ctaLabel={isHomeRecsLoading ? "Обновление..." : "Обновить"}
                            onCtaClick={() => {
                              if (isHomeRecsLoading) return;
                              fetchHomeRecommendations(true);
                            }}
                            emptyHint="Собираем персональные сигналы."
                          />
                        </div>
                      )}
                      {sectionIndex === 5 && (
                        <div className="px-3 sm:px-0">
                          <BrandSpotlightCard />
                        </div>
                      )}

                      <div
                        key={`sec-${main}`}
                        data-anchor={main}
                        id={anchorId}
                        className="scroll-mt-[calc(var(--header-h,72px)+16px)] px-3 sm:px-0"
                        style={{ scrollMarginTop: 'calc(var(--header-h,72px) + 16px)' }}
                      >
                      <div className="mb-3 flex items-baseline justify-between gap-3">
                        {main === PERSONAL_MIX_KEY ? (
                          <div>
                            <p className="text-[11px] uppercase tracking-[0.12em] text-black/40 font-semibold mb-0.5">Персонально</p>
                            <h3 className="text-lg sm:text-xl font-bold">{LABELS[main]}</h3>
                            {mixTopLabels.length > 0 && (
                              <p className="mt-0.5 text-xs text-black/45">
                                Больше всего из того, что вы смотрите: {mixTopLabels.join(", ")}
                              </p>
                            )}
                          </div>
                        ) : CURATED_LABELS[main] ? (
                          <div>
                            <p className="text-[11px] uppercase tracking-[0.12em] text-black/40 font-semibold mb-0.5">{CURATED_LABELS[main].eyebrow}</p>
                            <h3 className="text-lg sm:text-xl font-bold">{CURATED_LABELS[main].title}</h3>
                          </div>
                        ) : (
                          <h3 className="text-lg sm:text-xl font-bold">{LABELS[main] ?? main}</h3>
                        )}
                        {CATEGORY_PAGE[main] && (
                          <Link
                            href={CATEGORY_PAGE[main]}
                            className="shrink-0 text-sm font-semibold text-black/60 transition hover:text-black md:hidden"
                          >
                            Все →
                          </Link>
                        )}
                        {canShowLess && (
                          <button
                            type="button"
                            onClick={() => {
                              setVisibleByCat((p) => ({ ...p, [main]: Math.min(DEFAULT_COUNT, items.length) }));
                              const el = document.querySelector(`[data-anchor="${main}"]`) as HTMLElement | null;
                              if (el) smoothScrollToElement(el);
                            }}
                            className="text-xs sm:text-sm text-gray-500 hover:text-black transition inline-flex items-center gap-1"
                            aria-label="Скрыть дополнительные товары"
                            title="Скрыть товары"
                          >
                            <span aria-hidden>−</span>
                            <span>Скрыть товары</span>
                          </button>
                        )}
                      </div>

                      <motion.div
                        // Подборки после загрузки перестраиваются (популярное, персональное). Браузер при этом
                        // «едет» за карточкой, на которой стояла лента, и она открывалась прокрученной к концу.
                        // Новый первый товар → лента пересоздаётся и стоит в начале.
                        key={isNarrow ? `rail-${main}-${String(displayList[0]?.id ?? '')}` : `grid-${main}`}
                        layout={motionLevel === "full" && !isNarrow}
                        className="-mx-3 flex snap-x snap-mandatory scroll-px-3 gap-3 overflow-x-auto overscroll-x-contain px-3 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0 md:grid md:snap-none md:grid-cols-3 md:gap-4 md:overflow-visible md:pb-0 xl:grid-cols-4"
                      >
                        {displayList.map((product: any) => {
                            const imgSrc =
                              (Array.isArray(product?.images) && product.images[0]) ||
                              product?.imageUrl ||
                              "/img/placeholder.svg";
                          const imagesArr =
                            Array.isArray(product?.images) && product.images.length
                              ? product.images
                              : [imgSrc];
                            const sub = productSubNormalized(product);
                            const cat = normalizeCategory(getRawCategory(product as any));
                            const typeKey = sub ?? cat;
                            const TYPE_LABELS: Record<string, string> = {
                              sneakers: "Кроссовки",
                              boots: "Ботинки",
                              sandals: "Сандалии",
                              tshirts: "Футболка",
                              hoodies: "Худи",
                              bags: "Сумка",
                              headwear: "Головной убор",
                              accessories: "Аксессуар",
                              fragrance: "Парфюм",
                              cosmetics: "Косметика",
                              clothes: "Одежда",
                              footwear: "Обувь",
                            };
                            const typeLabel = TYPE_LABELS[typeKey] ?? (LABELS[cat] ?? "");
                            const brandName = extractBrand(product);
                            const isRestoredHomeTarget = restoredHomeProductId === String(product.id);
                            // Try to take the first sentence of any description-like field
                            let descToShow = firstSentence(pickDescription(product));
                            // If there is no textual description in the DB, compose a compact technical snippet
                            if (!descToShow) {
                              const genderMap: Record<string, string> = {
                                unisex: 'унисекс',
                                male: 'мужское',
                                female: 'женское',
                                men: 'мужское',
                                women: 'женское',
                                woman: 'женское',
                                man: 'мужское',
                              };

                              const parts: string[] = [];

                              // --- Категорийные фишки ----------------------------------------
                              // 1) ДУХИ: ноты (верхние / средние / базовые)
                              if (cat === 'fragrance' && (product as any)?.fragranceNotes) {
                                const fn = (product as any).fragranceNotes;
                                if (fn && typeof fn === 'object') {
                                  const tops = Array.isArray(fn.top) ? fn.top : [];
                                  const middles = Array.isArray(fn.middle) ? fn.middle : [];
                                  const bases = Array.isArray(fn.base) ? fn.base : [];

                                  const candidates = [...tops, ...middles, ...bases].filter(
                                    (v) => typeof v === 'string' && v.trim()
                                  );

                                  const uniqueNotes: string[] = [];
                                  for (const note of candidates) {
                                    const trimmed = note.trim();
                                    if (!uniqueNotes.includes(trimmed)) uniqueNotes.push(trimmed);
                                    if (uniqueNotes.length >= 2) break;
                                  }

                                  if (uniqueNotes.length === 1) {
                                    parts.push(uniqueNotes[0]);
                                  } else if (uniqueNotes.length >= 2) {
                                    parts.push(`${uniqueNotes[0]}, ${uniqueNotes[1]}`);
                                  }
                                }
                              }

                              // 2) ЮВЕЛИРКА: материалы (металл + камни)
                              const rawCat = String(
                                (product as any)?.categorySlug ??
                                (product as any)?.category ??
                                (product as any)?.type ??
                                ''
                              ).toLowerCase();

                              const isJewelry =
                                cat === 'accessories' ||
                                rawCat.includes('jewel') ||
                                !!(product as any)?.jewelryType;

                              if (isJewelry) {
                                const materialsSrc =
                                  (product as any)?.materials ??
                                  (product as any)?.material ??
                                  (product as any)?.metal ??
                                  null;

                                const matList: string[] = [];

                                if (Array.isArray(materialsSrc)) {
                                  for (const m of materialsSrc) {
                                    if (typeof m === 'string' && m.trim()) matList.push(m.trim());
                                  }
                                } else if (typeof materialsSrc === 'string' && materialsSrc.trim()) {
                                  matList.push(materialsSrc.trim());
                                }

                                const stone =
                                  (product as any)?.stone ??
                                  (product as any)?.stones ??
                                  (product as any)?.gemstone;

                                if (typeof stone === 'string' && stone.trim()) {
                                  matList.push(stone.trim());
                                }

                                if (matList.length) {
                                  // Не засоряем строку: максимум два материала/камня
                                  parts.push(matList.slice(0, 2).join(' • '));
                                }
                              }

                              // 3) СУМКИ: внешний материал + подкладка
                              if (cat === 'bags') {
                                const outer =
                                  (product as any)?.outerMaterial ??
                                  (product as any)?.materialOuter ??
                                  (product as any)?.material ??
                                  null;
                                const lining =
                                  (product as any)?.liningMaterial ??
                                  (product as any)?.innerMaterial ??
                                  (product as any)?.insideMaterial ??
                                  null;

                                const bagParts: string[] = [];
                                if (typeof outer === 'string' && outer.trim()) {
                                  bagParts.push(`снаружи: ${outer.trim()}`);
                                }
                                if (typeof lining === 'string' && lining.trim()) {
                                  bagParts.push(`подкладка: ${lining.trim()}`);
                                }
                                if (bagParts.length) {
                                  parts.push(bagParts.join(', '));
                                }
                              }

                              // --- Общая техническая часть (для всех категорий) --------------
                              if (typeLabel) parts.push(typeLabel); // e.g., Кроссовки, Худи, Парфюм

                              const gKey = String((product as any)?.gender || '').toLowerCase();
                              if (genderMap[gKey]) parts.push(genderMap[gKey]);

                              const vol = Number((product as any)?.volume);
                              if (Number.isFinite(vol) && vol > 0) parts.push(`${vol} мл`);

                              const colorName =
                                ((product as any)?.Color &&
                                  (((product as any).Color as any).name ||
                                    ((product as any).Color as any).title)) ||
                                ((product as any)?.color &&
                                  (((product as any).color as any).name ||
                                    ((product as any).color as any).title)) ||
                                (product as any)?.colorName ||
                                '';

                              if (colorName) parts.push(String(colorName));

                              const sizeType = String((product as any)?.sizeType || '').trim();
                              if (sizeType && sizeType.toUpperCase() !== 'NONE') parts.push(sizeType);

                              descToShow = parts.join(' • ');
                            }
                            return (
                              <motion.div
                                layoutId={isNarrow ? undefined : `product-card-${product.id}`}
                                key={product.id}
                                className="w-[44vw] max-w-[230px] shrink-0 snap-start md:w-auto md:max-w-none"
                                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                                transition={
                                  reduceMotion
                                    ? { duration: 0.14, ease: "easeOut" }
                                    : balancedMotion
                                    ? { duration: 0.16, ease: "easeOut" }
                                    : { duration: 0.2, type: "spring", stiffness: 500, damping: 50 }
                                }
                              >
                                <a
                                  id={`product-${product.id}`}
                                  href={productPath({ id: product.id, name: product.name, brand: brandName })}
                                  className={`group block h-full rounded-2xl overflow-hidden bg-white shadow-sm ring-1 transition-transform will-change-transform [contain:content] ${
                                    isRestoredHomeTarget
                                      ? `ring-[#2563eb]/45 shadow-[0_0_0_7px_rgba(37,99,235,0.18)] ${reduceMotion ? "" : "animate-pulse"}`
                                      : "ring-black/5 hover:ring-black/10 hover:shadow-md hover:-translate-y-0.5"
                                  }`}
                                  onClickCapture={(e) => {
                                    // If the user just swiped images on touch devices, do NOT navigate.
                                    if (!isTouchDevice) return;
                                    const s = lastSwipeRef.current;
                                    if (s?.id === String(product.id) && Date.now() - s.ts < 600) {
                                      e.preventDefault();
                                      e.stopPropagation();
                                    }
                                  }}
                                  onClick={(e) => {
                                    if (e.defaultPrevented) return;
                                    try {
                                      sessionStorage.setItem('restoreScroll', '1');
                                      sessionStorage.setItem('restoreScrollAt', String(Date.now()));
                                      sessionStorage.setItem('lastListRoute', window.location.pathname + window.location.search);
                                      sessionStorage.setItem('lastScrollY', String(window.scrollY));
                                      sessionStorage.setItem('lastProductId', String(product.id));
                                    } catch {}
                                  }}
                                >
                                  <ProductCardImage
                                    productId={String(product.id)}
                                    imagesArr={imagesArr}
                                    alt={product.name || "Товар"}
                                    isTouchDevice={isTouchDevice}
                                    lastSwipeRef={lastSwipeRef}
                                    motionLevel={motionLevel}
                                    gestures={!isNarrow}
                                  />
                                  <div className="p-3">
                                    {brandName && (
                                      <div className="text-[10px] uppercase tracking-wide text-black/50 leading-none mb-1">
                                        {brandName}
                                      </div>
                                    )}
                                    <h2 className="font-semibold text-sm leading-snug line-clamp-2">
                                      {product.name}
                                    </h2>
                                    {typeLabel && (
                                      <div className="mt-1 text-[12px] font-semibold text-black">{typeLabel}</div>
                                    )}
                                    {descToShow && (
                                      <p className="mt-1 hidden text-xs text-gray-500 line-clamp-2 md:block">{descToShow}</p>
                                    )}
                                    <div className="mt-2 flex items-baseline gap-2">
                                      {product?.oldPrice &&
                                        Number(product.oldPrice) > Number(product.price) && (
                                          <span className="text-[11px] text-gray-400 line-through">
                                            {fmtPrice(product.oldPrice)} ₽
                                          </span>
                                        )}
                                      {(() => {
                                        const minPrice = getMinPrice(product) || Number(product.price) || 0;
                                        return (
                                          <span className="text-sm font-semibold">
                                            от {fmtPrice(minPrice)} ₽
                                          </span>
                                        );
                                      })()}
                                    </div>
                                  </div>
                                </a>
                              </motion.div>
                            );
                          })}
                        {CATEGORY_PAGE[main] ? (
                          <Link
                            href={CATEGORY_PAGE[main]}
                            className="flex w-[30vw] max-w-[160px] shrink-0 snap-start flex-col items-center justify-center gap-2 rounded-2xl bg-black/[0.04] text-center text-sm font-semibold text-black/70 md:hidden"
                          >
                            <span className="grid h-10 w-10 place-items-center rounded-full bg-black text-white" aria-hidden>→</span>
                            <span>Смотреть все</span>
                          </Link>
                        ) : hasMore ? (
                          <button
                            type="button"
                            onClick={() => {
                              setVisibleByCat((p) => ({
                                ...p,
                                [main]: Math.min((p[main] ?? DEFAULT_COUNT) + LOAD_STEP, items.length),
                              }));
                            }}
                            className="flex w-[30vw] max-w-[160px] shrink-0 snap-start flex-col items-center justify-center gap-2 rounded-2xl bg-black/[0.04] text-center text-sm font-semibold text-black/70 md:hidden"
                          >
                            <span className="grid h-10 w-10 place-items-center rounded-full bg-black text-white" aria-hidden>＋</span>
                            <span>Показать ещё</span>
                          </button>
                        ) : null}
                      </motion.div>

                      {/* У категорий — переход на страницу категории; у подборок — догрузить здесь же */}
                      <div className="mt-4 hidden justify-center md:flex">
                        {CATEGORY_PAGE[main] ? (
                          <Link
                            href={CATEGORY_PAGE[main]}
                            className="inline-flex items-center gap-2 rounded-lg border border-black/15 px-4 py-2 text-sm transition hover:bg-black hover:text-white"
                          >
                            <span>Смотреть все{LABELS[main] ? ` · ${LABELS[main].toLowerCase()}` : ''}</span>
                            <span aria-hidden>→</span>
                          </Link>
                        ) : hasMore ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (!hasMore) return;
                            setVisibleByCat((p) => ({
                              ...p,
                              [main]: Math.min((p[main] ?? DEFAULT_COUNT) + LOAD_STEP, items.length),
                            }));
                          }}
                          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-black/15 transition text-sm ${
                            hasMore ? "hover:bg-black hover:text-white" : "opacity-50 cursor-not-allowed"
                          }`}
                          aria-label="Показать больше товаров"
                          disabled={!hasMore}
                          title={hasMore ? "Показать больше" : "Больше товаров нет"}
                        >
                          <span className="text-lg leading-none" aria-hidden>＋</span>
                          <span>Показать ещё</span>
                        </button>
                        ) : null}
                      </div>
                      </div>
                    </Fragment>
                  );
                })}
              </>
            )}
          </section>
        </div>
      </Container>

    </>
  );
}
