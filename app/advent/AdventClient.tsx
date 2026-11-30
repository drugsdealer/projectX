"use client";

/**
 * Страница /advent — «адвент-домик».
 * 1) Вверху луна с нашим котом-логотипом, под ней вплотную вывеска дома.
 * 2) Листаете — камера отъезжает, и виден весь дом на заснеженной улице.
 * 3) Дальше — стена-календарь: дверки разной формы сами открываются, за ними товары.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Image, { type ImageLoaderProps } from "next/image";
import Link from "next/link";
import { Cormorant_Garamond } from "next/font/google";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { getOptimizedImageUrl } from "@/lib/media";
import { ADVENT_PROMO, daysUntilNewYear, pluralDays } from "@/lib/promo-advent";
import { Snowfall } from "@/components/promos/advent/Festive";
import AdventHouse from "@/components/promos/advent/AdventHouse";
import { AdventDoor, DOOR_COLORS as DC, Snowflake, shapeStyle, type DoorSize, type DoorVariant } from "@/components/promos/advent/AdventDoor";

const serif = Cormorant_Garamond({ subsets: ["latin", "cyrillic"], weight: ["500", "600", "700"], display: "swap", variable: "--adv-serif" });

export type AdventItem = {
  id: number;
  name: string;
  brandName: string;
  price: number;
  oldPrice: number | null;
  images: string[];
  inside: string | null;
  href: string;
};

const LOGO = "/ik/qowmy92ny/IMG_0363%20(1).PNG";
const MOON_END = 0.42;
const NIGHT = { sky: "#0B1A3D", skyTop: "#050D24", wall: "#E4EAF3", ink: "#1A2340", gold: "#E2BC72", cream: "#FBF6EA" };

const ikLoader = ({ src, width, quality }: ImageLoaderProps) => getOptimizedImageUrl(src, { width, quality: quality ?? 80 });
const rub = (n: number) => `${Math.round(n).toLocaleString("ru-RU")} ₽`;

/* ───────────────────────── раскладка стены ───────────────────────── */

type Extra = "delivery" | "original" | "moscow" | "countdown" | "telegram" | "decor";
type Cell =
  | { key: string; kind: "item"; item: AdventItem; gift: boolean; size: DoorSize }
  | { key: string; kind: "extra"; extra: Extra; size: DoorSize; decor?: number };

const DIMS: Record<DoorSize, [number, number]> = { S: [1, 1], T: [1, 2], L: [2, 2], W: [2, 1] };

type Placed = { col: number; row: number; w: number; h: number };

/** Раскладывает ячейки по сетке (первое свободное место). Возвращает места и дырки. */
function pack(cells: Cell[], cols: number) {
  const used: boolean[][] = [];
  const free = (r: number, c: number) => !used[r]?.[c];
  const fits = (r: number, c: number, w: number, h: number) => {
    if (c + w > cols) return false;
    for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) if (!free(y, x)) return false;
    return true;
  };
  const places = new Map<string, Placed>();
  for (const cell of cells) {
    const [w0, h] = DIMS[cell.size];
    const w = Math.min(w0, cols);
    let done = false;
    for (let r = 0; !done; r++)
      for (let c = 0; c < cols && !done; c++)
        if (fits(r, c, w, h)) {
          for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) (used[y] ||= [])[x] = true;
          places.set(cell.key, { col: c + 1, row: r + 1, w, h });
          done = true;
        }
  }
  const holes: Placed[] = [];
  for (let r = 0; r < used.length; r++) for (let c = 0; c < cols; c++) if (free(r, c)) holes.push({ col: c + 1, row: r + 1, w: 1, h: 1 });
  return { places, holes };
}

// В каком порядке идут размеры на стене: крупные вперемешку с мелкими.
const PATTERN: DoorSize[] = ["L", "S", "S", "T", "S", "T", "S", "L", "S", "S", "T", "S", "L", "S", "T", "S", "S", "T"];
const EXTRAS: { at: number; extra: Extra; size: DoorSize }[] = [
  { at: 2, extra: "delivery", size: "S" },
  { at: 5, extra: "original", size: "S" },
  { at: 9, extra: "countdown", size: "S" },
  { at: 12, extra: "moscow", size: "S" },
];

function buildCells(items: AdventItem[], gifts: AdventItem[]): Cell[] {
  const all = [...items.map((it) => ({ it, gift: false })), ...gifts.map((it) => ({ it, gift: true }))];
  // Дорогие — в большие окошки, остальные — по убыванию цены.
  const byPrice = [...all].sort((a, b) => b.it.price - a.it.price);
  const sizes = PATTERN.slice(0, all.length);
  const order = sizes.map((s, i) => ({ s, i })).sort((a, b) => "LTWS".indexOf(a.s) - "LTWS".indexOf(b.s) || a.i - b.i);
  const assigned: { it: AdventItem; gift: boolean; size: DoorSize }[] = new Array(all.length);
  order.forEach(({ s, i }, k) => (assigned[i] = { ...byPrice[k], size: s }));
  // если товаров больше, чем в шаблоне
  for (let i = sizes.length; i < all.length; i++) assigned[i] = { ...byPrice[i], size: "S" };

  const cells: Cell[] = [];
  assigned.forEach((a, i) => {
    for (const e of EXTRAS) if (e.at === i && all.length > e.at) cells.push({ key: `x-${e.extra}`, kind: "extra", extra: e.extra, size: e.size });
    cells.push({ key: `p-${a.it.id}`, kind: "item", item: a.it, gift: a.gift, size: a.size });
  });
  cells.push({ key: "x-telegram", kind: "extra", extra: "telegram", size: "W" });
  return cells;
}

// Номера окошек вразнобой, как на настоящем календаре.
function scrambled(count: number) {
  const nums = Array.from({ length: count }, (_, i) => i + 1);
  let seed = 24;
  for (let i = nums.length - 1; i > 0; i--) {
    seed = (seed * 9301 + 49297) % 233280;
    const j = Math.floor((seed / 233280) * (i + 1));
    [nums[i], nums[j]] = [nums[j], nums[i]];
  }
  return nums;
}

const VARIANTS: Record<DoorSize, DoorVariant[]> = {
  L: ["french", "gift", "shutters"],
  T: ["arch", "house", "panel", "arch", "panel"],
  S: ["round", "hatch", "panel", "gift", "roller", "round", "hatch", "panel"],
  W: ["roller", "shutters"],
};
const COLORS: Record<DoorVariant, string[]> = {
  french: [DC.cream, DC.ice],
  gift: [DC.berry, DC.cream, DC.pine, DC.ice],
  shutters: [DC.pine, DC.navy, DC.berry],
  arch: [DC.berry, DC.plum, DC.pine],
  house: [DC.ice, DC.cream],
  panel: [DC.navy, DC.pine, DC.gold, DC.plum, DC.berry],
  round: [DC.navy, DC.slate],
  hatch: [DC.gold, DC.cream, DC.ice],
  roller: [DC.slate, DC.navy],
};

/** Вид каждой дверки: форма, цвет и номер. Считается один раз — при повторной отрисовке не меняется. */
function designDoors(sizes: DoorSize[]) {
  const nums = scrambled(sizes.length);
  const counters = new Map<string, number>();
  const next = (k: string) => {
    const v = (counters.get(k) ?? -1) + 1;
    counters.set(k, v);
    return v;
  };
  return sizes.map((size, idx) => {
    const list = VARIANTS[size];
    const variant = list[next(size) % list.length];
    const palette = COLORS[variant];
    return { variant, color: palette[(next(variant) + idx) % palette.length], n: nums[idx] };
  });
}

/* ───────────────────────── что за дверками ───────────────────────── */

function ItemNiche({ item, gift, size, variant }: { item: AdventItem; gift: boolean; size: DoorSize; variant: DoorVariant }) {
  const big = size === "L";
  const round = variant === "round";
  const top = variant === "house" ? "18%" : variant === "arch" ? "14%" : round ? "14%" : "0";
  return (
    <Link
      href={item.href}
      aria-label={`${item.brandName} ${item.name} — ${rub(item.price)}`}
      className="group absolute inset-0 flex flex-col"
      style={{ paddingTop: top }}
    >
      <div className={`relative min-h-0 flex-1 ${round ? "mx-[16%]" : ""}`}>
        {item.images[0] && (
          <Image
            src={item.images[0]}
            loader={ikLoader}
            alt={item.name}
            fill
            sizes={big ? "(max-width: 768px) 92vw, 540px" : size === "W" ? "(max-width: 768px) 92vw, 540px" : "(max-width: 768px) 46vw, 270px"}
            className={`object-contain transition-transform duration-500 group-hover:scale-[1.05] ${big ? "p-6" : "p-2.5"}`}
          />
        )}
      </div>
      <div className={`relative text-center ${big ? "px-5 pb-5" : round ? "px-[18%] pb-[16%]" : "px-2 pb-2.5"}`}>
        <div className="truncate text-[9.5px] font-bold uppercase tracking-[.14em] sm:text-[10.5px]" style={{ color: DC.pine }}>
          {item.brandName}
        </div>
        {(big || size === "T") && (
          <div className={`mx-auto mt-0.5 line-clamp-2 font-semibold text-[#1A2340] ${big ? "max-w-[420px] text-[15px] leading-[20px] sm:text-[17px] sm:leading-[23px]" : "text-[12px] leading-[16px] sm:text-[13px] sm:leading-[17px]"}`}>
            {item.name}
          </div>
        )}
        <div className={`mt-0.5 font-bold text-[#1A2340] ${big ? "text-[20px] sm:text-[24px]" : "text-[13.5px] sm:text-[15px]"}`}>
          {item.oldPrice && <span className="mr-1.5 text-[11px] font-medium text-black/35 line-through">{rub(item.oldPrice)}</span>}
          {rub(item.price)}
        </div>
      </div>
      {gift && (
        <span
          className="absolute left-2 top-2 rounded-full px-2 py-[3px] text-[9px] font-bold uppercase tracking-[.1em]"
          style={{ background: DC.berry, color: NIGHT.cream, top: variant === "arch" || variant === "house" ? "24%" : undefined }}
        >
          Подарок
        </span>
      )}
    </Link>
  );
}

function DaysLeft() {
  const [days, setDays] = useState<number | null>(null);
  useEffect(() => setDays(daysUntilNewYear()), []);
  return (
    <>
      <div className="adv-serif text-[46px] font-bold leading-none sm:text-[56px]" style={{ color: DC.berry }}>
        {days ?? "—"}
      </div>
      <div className="mt-1 text-[11px] font-semibold uppercase tracking-[.12em] text-[#1A2340]/60">
        {days == null ? "до Нового года" : `${pluralDays(days)} до Нового года`}
      </div>
    </>
  );
}

const DECOR = [
  { title: "С наступающим!", text: "Пусть всё задуманное сбудется" },
  { title: "Загадайте желание", text: "Мы поможем с подарком" },
  { title: "Тёплых праздников", text: "И уютных вечеров" },
  { title: "Чудеса рядом", text: "Откройте следующее окошко" },
];

function ExtraNiche({ extra, decor = 0, variant }: { extra: Extra; decor?: number; variant: DoorVariant }) {
  const pad = variant === "round" ? "p-[18%]" : variant === "house" || variant === "arch" ? "px-3 pb-3 pt-[24%]" : "p-3";
  const box = (children: ReactNode) => (
    <div className={`absolute inset-0 flex flex-col items-center justify-center text-center ${pad}`} style={{ background: NIGHT.cream }}>
      {children}
    </div>
  );
  const title = (t: string) => <div className="adv-serif text-[19px] font-bold leading-[1.05] text-[#1A2340] sm:text-[23px]">{t}</div>;
  const text = (t: string) => <div className="mt-1 text-[11px] leading-[14px] text-[#1A2340]/60 sm:text-[12px] sm:leading-[16px]">{t}</div>;

  switch (extra) {
    case "delivery":
      return box(<>{title(ADVENT_PROMO.delivery)}{text("Успеем к празднику")}</>);
    case "original":
      return box(<>{title("Только оригинал")}{text("Две проверки: при выкупе и в России")}</>);
    case "moscow":
      return box(<>{title("Москва — бесплатно")}{text("Курьер или самовывоз, по России — СДЭК")}</>);
    case "countdown":
      return box(<DaysLeft />);
    case "telegram":
      return (
        <a
          href="https://t.me/stagestore"
          target="_blank"
          rel="noopener noreferrer"
          className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center"
          style={{ background: `linear-gradient(120deg, ${DC.berry} 0%, #4E0E19 100%)`, color: NIGHT.cream }}
        >
          <div className="adv-serif text-[22px] font-bold leading-tight sm:text-[28px]">Нужен другой бренд?</div>
          <div className="mt-1 max-w-[380px] text-[11.5px] leading-[15px] text-white/75 sm:text-[13px] sm:leading-[18px]">
            Jo Malone, Le Labo, Tom Ford, Byredo — найдём и привезём оригинал
          </div>
          <span className="mt-2.5 rounded-full px-4 py-1.5 text-[12px] font-bold" style={{ background: NIGHT.gold, color: NIGHT.ink }}>
            Написать в Telegram
          </span>
        </a>
      );
    default: {
      const d = DECOR[decor % DECOR.length];
      return box(
        <>
          <Snowflake className="mb-1.5 w-[26%] max-w-[44px]" color={DC.berry} />
          {title(d.title)}
          {text(d.text)}
        </>
      );
    }
  }
}

/* ───────────────────────── стена-календарь ───────────────────────── */

function CalendarWall({ items, gifts }: { items: AdventItem[]; gifts: AdventItem[] }) {
  const cells = useMemo(() => buildCells(items, gifts), [items, gifts]);
  const m = useMemo(() => pack(cells, 2), [cells]);
  const d = useMemo(() => pack(cells, 4), [cells]);
  const decorM = m.holes.map((h, i) => ({ key: `dm-${i}`, place: h }));
  const decorD = d.holes.map((h, i) => ({ key: `dd-${i}`, place: h }));
  const looks = useMemo(
    () => designDoors([...cells.map((c) => c.size), ...decorM.map(() => "S" as const), ...decorD.map(() => "S" as const)]),
    [cells, decorM.length, decorD.length]
  );

  const pos = (mp?: Placed, dp?: Placed): CSSProperties =>
    ({
      "--mc": mp ? `${mp.col} / span ${mp.w}` : "auto",
      "--mr": mp ? `${mp.row} / span ${mp.h}` : "auto",
      "--dc": dp ? `${dp.col} / span ${dp.w}` : "auto",
      "--dr": dp ? `${dp.row} / span ${dp.h}` : "auto",
    }) as CSSProperties;

  let idx = 0;
  const nodes: ReactNode[] = cells.map((cell) => {
    const look = looks[idx++];
    const label = cell.kind === "item" ? `${cell.item.brandName} ${cell.item.name}` : "сюрприз";
    return (
      <AdventDoor key={cell.key} {...look} size={cell.size} label={label} className="adv-cell" style={pos(m.places.get(cell.key), d.places.get(cell.key))}>
        {cell.kind === "item" ? (
          <ItemNiche item={cell.item} gift={cell.gift} size={cell.size} variant={look.variant} />
        ) : (
          <ExtraNiche extra={cell.extra} variant={look.variant} />
        )}
      </AdventDoor>
    );
  });
  decorM.forEach((h, i) => {
    const look = looks[idx++];
    nodes.push(
      <AdventDoor key={h.key} {...look} size="S" label="сюрприз" className="adv-cell adv-m-only" style={pos(h.place, undefined)}>
        <ExtraNiche extra="decor" decor={i} variant={look.variant} />
      </AdventDoor>
    );
  });
  decorD.forEach((h, i) => {
    const look = looks[idx++];
    nodes.push(
      <AdventDoor key={h.key} {...look} size="S" label="сюрприз" className="adv-cell adv-d-only" style={pos(undefined, h.place)}>
        <ExtraNiche extra="decor" decor={i + 1} variant={look.variant} />
      </AdventDoor>
    );
  });

  return (
    <div className="adv-gridwrap">
      <div className="adv-grid">{nodes}</div>
    </div>
  );
}

/* ───────────────────────── вступление: отдаление от дома ───────────────────────── */

function HouseIntro() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const p = useTransform(scrollYProgress, (v) => (reduce ? 1 : v));

  // Куда уезжает луна: в правый верхний угол. Считаем по размеру экрана.
  const [moonTo, setMoonTo] = useState({ x: 0, y: 0 });
  useEffect(() => {
    const calc = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const mobile = vw < 640;
      const w = Math.min(vw * (mobile ? 0.7 : 0.6), vh * (mobile ? 0.36 : 0.32));
      const margin = mobile ? 14 : 48;
      setMoonTo({ x: vw - margin - w * MOON_END / 2 - vw / 2, y: (mobile ? 12 : 26) - vh * 0.04 });
    };
    calc();
    window.addEventListener("resize", calc);
    return () => window.removeEventListener("resize", calc);
  }, []);

  const houseScale = useTransform(p, [0, 0.62], [1.5, 1]);
  const houseY = useTransform(p, [0, 0.62], ["28%", "0%"]);
  const moonScale = useTransform(p, [0, 0.55], [1, MOON_END]);
  const moonX = useTransform(p, [0, 0.55], [0, moonTo.x]);
  const moonY = useTransform(p, [0, 0.55], [0, moonTo.y]);
  const titleOpacity = useTransform(p, [0.42, 0.62], [0, 1]);
  const titleY = useTransform(p, [0.42, 0.62], [30, 0]);
  const hintOpacity = useTransform(p, [0, 0.08], [1, 0]);
  const nextOpacity = useTransform(p, [0.78, 0.92], [0, 1]);
  const vignette = useTransform(p, [0, 0.62], [0.5, 0]);

  return (
    <section ref={ref} className="relative h-[270svh]" aria-label="Адвент-календари Stage Store">
      <div
        className="sticky top-0 h-[100svh] overflow-hidden"
        style={{ background: `radial-gradient(120% 70% at 50% 0%, #1A3266 0%, ${NIGHT.sky} 45%, ${NIGHT.skyTop} 100%)` }}
      >
        <Snowfall count={60} />

        {/* луна с котом — за домом, будто встаёт из-за крыши */}
        <div className="pointer-events-none absolute inset-x-0 top-[4%] flex justify-center">
          <motion.div
            className="relative aspect-square w-[min(70vw,36svh)] will-change-transform sm:w-[min(60vw,32svh)]"
            style={{ scale: moonScale, x: moonX, y: moonY, transformOrigin: "50% 0%" }}
          >
            <div className="absolute inset-[-22%] rounded-full" style={{ background: "radial-gradient(circle, rgba(255,236,190,.42) 0%, rgba(255,236,190,0) 62%)" }} />
            <div
              className="absolute inset-0 rounded-full"
              style={{ background: "radial-gradient(circle at 38% 34%, #FFFBEF 0%, #F6E9C6 55%, #E9D3A0 100%)", boxShadow: "0 0 80px rgba(255,230,170,.45)" }}
            />
            <span className="absolute left-[20%] top-[66%] h-[9%] w-[9%] rounded-full bg-[#E3CC98]/60" />
            <span className="absolute left-[72%] top-[22%] h-[6%] w-[6%] rounded-full bg-[#E3CC98]/60" />
            <div className="absolute inset-[13%]">
              <Image src={LOGO} alt="Stage Store" fill priority unoptimized sizes="40vw" className="object-contain" />
            </div>
          </motion.div>
        </div>

        {/* дом: сначала крупно, потом камера отъезжает */}
        <div className="absolute inset-x-0 bottom-0 h-[7%] bg-gradient-to-b from-[#E4ECF8] to-white" aria-hidden />
        <div className="absolute inset-x-0 bottom-0 flex h-[74%] justify-center sm:h-[80%]">
          <motion.div
            className="h-full w-full max-w-[148svh] will-change-transform sm:max-w-[160svh]"
            style={{ scale: houseScale, y: houseY, transformOrigin: "50% 82%" }}
          >
            <AdventHouse className="h-full w-full" />
          </motion.div>
        </div>
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{ opacity: vignette, background: "radial-gradient(90% 70% at 50% 60%, transparent 40%, #050D24 100%)" }}
        />

        {/* заголовок появляется, когда виден весь дом */}
        <motion.div className="absolute inset-x-0 top-[6%] px-5 sm:top-[9%] sm:px-12" style={{ opacity: titleOpacity, y: titleY }}>
          <div className="mx-auto max-w-[1200px]">
            <div className="text-[11px] font-semibold uppercase tracking-[.24em] text-[#F3DFAE]/80 sm:text-[12px]">Stage Store · Новый год</div>
            <h1 className="adv-serif mt-2 max-w-[62%] text-[42px] font-semibold leading-[0.95] text-white sm:max-w-none sm:text-[72px] lg:text-[88px]">
              Адвент-<wbr />календари
            </h1>
            <p className="mt-3 max-w-[58%] text-[13px] leading-[18px] text-white/75 sm:max-w-[460px] sm:text-[16px] sm:leading-[24px]">
              Dior, Chanel, YSL, Valentino, Maison Margiela — окошко за окошком до самого праздника.
            </p>
            <div
              className="mt-4 inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-[12.5px] font-semibold text-white sm:text-[14px]"
              style={{ background: DC.berry, border: `1px solid ${NIGHT.gold}88` }}
            >
              {ADVENT_PROMO.delivery}
            </div>
          </div>
        </motion.div>

        {/* подсказки */}
        <motion.div style={{ opacity: hintOpacity }} className="pointer-events-none absolute inset-x-0 bottom-[11%] flex justify-center">
          <span className="flex items-center gap-2.5 rounded-full bg-[#0B1A3D]/85 px-4 py-2.5 text-[12px] font-semibold uppercase tracking-[.18em] text-white shadow-[0_8px_24px_rgba(0,0,0,.3)] backdrop-blur">
            Листайте вниз
            <span className="adv-bounce block h-2.5 w-2.5 rotate-45 border-b-2 border-r-2 border-white" />
          </span>
        </motion.div>
        <motion.div style={{ opacity: nextOpacity }} className="pointer-events-none absolute inset-x-0 bottom-[4%] flex justify-center">
          <span className="rounded-full bg-white/90 px-4 py-2 text-[12.5px] font-bold text-[#1A2340] shadow-[0_6px_20px_rgba(0,0,0,.25)]">
            Откройте окошки ↓
          </span>
        </motion.div>
      </div>
    </section>
  );
}

/* ───────────────────────── страница ───────────────────────── */

export default function AdventClient({ items, gifts = [] }: { items: AdventItem[]; gifts?: AdventItem[] }) {
  const empty = items.length + gifts.length === 0;
  // У body в общих стилях overflow-y:auto — из-за него «липкая» сцена с домом не держится.
  // На этой странице снимаем (страница прокручивается окном, как и везде).
  useEffect(() => {
    document.documentElement.classList.add("adv-page");
    return () => document.documentElement.classList.remove("adv-page");
  }, []);
  return (
    <main className={`${serif.variable} adv-root relative`} style={{ background: NIGHT.skyTop, color: NIGHT.ink }}>
      <HouseIntro />

      {/* стена дома с окошками */}
      <section id="calendars" className="relative -mt-[1px] scroll-mt-24 pb-16" style={{ background: `linear-gradient(180deg, ${NIGHT.skyTop} 0%, ${NIGHT.sky} 30%, #13285A 100%)` }}>
        <Snowfall count={36} />
        <div className="relative mx-auto max-w-[1120px] px-3 pt-6 sm:px-6">
          {/* фронтон */}
          <svg viewBox="0 0 1000 120" className="block w-full" aria-hidden preserveAspectRatio="none">
            <path d="M0 120 L500 8 L1000 120 Z" fill="#DCE5F1" />
            <path d="M60 112 L500 24 L940 112" fill="none" stroke="#BFCCDF" strokeWidth="3" />
            <path d="M-6 122 L500 4 L1006 122" fill="none" stroke="#fff" strokeWidth="12" strokeLinejoin="round" />
            <circle cx="500" cy="78" r="18" fill="none" stroke="#C9A25A" strokeWidth="3" />
            <path d="M500 64 l4 9.6 10.2.8-7.8 6.6 2.4 10L500 85.6l-8.8 5.4 2.4-10-7.8-6.6 10.2-.8z" fill="#C9A25A" />
          </svg>
          <div
            className="adv-wall relative rounded-b-[18px] px-3 pb-5 pt-5 sm:px-6 sm:pb-8 sm:pt-7"
            style={{ boxShadow: "0 30px 80px rgba(0,0,0,.45)" }}
          >
            <span aria-hidden className="absolute -top-[6px] left-[-6px] right-[-6px] h-[12px] rounded-full bg-white shadow-[0_3px_6px_rgba(0,0,0,.15)]" />
            <div className="mb-5 text-center sm:mb-7">
              <div className="adv-serif text-[30px] font-bold leading-none text-[#1A2340] sm:text-[44px]">Откройте окошки</div>
              <div className="mt-2 text-[12px] font-medium text-[#1A2340]/60 sm:text-[14px]">
                Листайте — дверки откроются сами. Или нажмите на любую
              </div>
            </div>
            {empty ? (
              <p className="py-10 text-center text-[15px] text-[#1A2340]/60">Календари скоро появятся — загляните чуть позже.</p>
            ) : (
              <CalendarWall items={items} gifts={gifts} />
            )}
          </div>
          {/* крыльцо и сугроб */}
          <svg viewBox="0 0 1000 60" className="-mt-2 block h-10 w-full sm:h-14" preserveAspectRatio="none" aria-hidden>
            <path d="M0 60 V26 Q 90 4 200 20 T 420 16 T 640 24 T 860 12 T 1000 22 V60 Z" fill="#F4F8FF" />
          </svg>
          <div className="mt-8 text-center">
            <div className="adv-serif text-[26px] font-semibold text-white sm:text-[34px]">С наступающим Новым годом!</div>
            <div className="mt-1 text-[13px] text-white/60 sm:text-[14px]">Только оригинал · {ADVENT_PROMO.delivery.toLowerCase()} · по Москве бесплатно</div>
          </div>
        </div>
      </section>

      <style>{`
        html.adv-page body, body:has(.adv-root){overflow:visible}
        .adv-serif{font-family:var(--adv-serif),'Times New Roman',serif}
        .adv-wall{background-color:${NIGHT.wall};background-image:
          linear-gradient(rgba(26,35,64,.05) 1px, transparent 1px),
          linear-gradient(90deg, rgba(26,35,64,.04) 1px, transparent 1px);
          background-size:100% 44px, 88px 44px}
        .adv-gridwrap{container-type:inline-size}
        .adv-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;grid-auto-rows:calc((100vw - 24px - 24px - 12px)/2)}
        @supports (width:1cqw){.adv-grid{grid-auto-rows:calc((100cqw - 12px)/2)}}
        .adv-cell{grid-column:var(--mc);grid-row:var(--mr)}
        .adv-d-only{display:none}
        @media (min-width:768px){
          .adv-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:18px;grid-auto-rows:200px}
          @supports (width:1cqw){.adv-grid{grid-auto-rows:calc((100cqw - 54px)/4)}}
          .adv-cell{grid-column:var(--dc);grid-row:var(--dr)}
          .adv-m-only{display:none}
          .adv-d-only{display:block}
        }
        .adv-bounce{animation:adv-bounce 1.6s ease-in-out infinite}
        @keyframes adv-bounce{0%,100%{transform:translateY(0) rotate(45deg)}50%{transform:translateY(6px) rotate(45deg)}}
        @media (prefers-reduced-motion: reduce){.adv-bounce{animation:none}}
      `}</style>
    </main>
  );
}
