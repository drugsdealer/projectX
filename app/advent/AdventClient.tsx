"use client";

import Image, { type ImageLoaderProps } from "next/image";
import Link from "next/link";
import { getOptimizedImageUrl } from "@/lib/media";
import { ADVENT_COLORS as C, ADVENT_PROMO } from "@/lib/promo-advent";
import { Garland, Snowfall } from "@/components/promos/advent/Festive";
import { NewYearCountdown } from "@/components/promos/advent/AdventShelf";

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

const ikLoader = ({ src, width, quality }: ImageLoaderProps) => getOptimizedImageUrl(src, { width, quality: quality ?? 78 });
const rub = (n: number) => `${Math.round(n).toLocaleString("ru-RU")} ₽`;

const PERKS = [
  { icon: "🎁", title: "Только оригинал", text: "Две проверки: при выкупе и после прибытия в Россию" },
  { icon: "🚀", title: ADVENT_PROMO.delivery, text: ADVENT_PROMO.deliveryNote },
  { icon: "📍", title: "Москва — бесплатно", text: "Курьер или самовывоз. По России — СДЭК" },
];

const POLAROIDS = [
  { rotate: -7, left: "2%", top: "12%", width: "44%", z: 1 },
  { rotate: 6, left: "52%", top: "2%", width: "46%", z: 2 },
  { rotate: -2, left: "24%", top: "38%", width: "50%", z: 3 },
];

// узор из звёздочек для светлого фона
const STARS_BG = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120'%3E%3Cg fill='%23E2BC72' fill-opacity='.28'%3E%3Cpath d='M20 14l1.6 4.4L26 20l-4.4 1.6L20 26l-1.6-4.4L14 20l4.4-1.6z'/%3E%3Cpath d='M86 70l1.2 3.3 3.3 1.2-3.3 1.2L86 79l-1.2-3.3-3.3-1.2 3.3-1.2z'/%3E%3Ccircle cx='70' cy='22' r='1.4'/%3E%3Ccircle cx='30' cy='92' r='1.2'/%3E%3C/g%3E%3C/svg%3E")`;

export default function AdventClient({ items, gifts = [] }: { items: AdventItem[]; gifts?: AdventItem[] }) {
  return (
    <main style={{ background: C.cream, color: C.ink }}>
      {/* ── Обложка ── */}
      <section
        className="relative overflow-hidden"
        style={{ background: `radial-gradient(100% 90% at 80% 20%, #1F5A44 0%, ${C.pine} 42%, ${C.pineDeep} 100%)`, color: C.cream }}
      >
        <Garland count={26} />
        <Snowfall count={50} />
        <div
          className="pointer-events-none absolute -right-[10%] top-[-30%] h-[90%] w-[60%] rounded-full opacity-60 blur-3xl"
          style={{ background: `radial-gradient(circle, ${C.gold}55 0%, transparent 65%)` }}
        />

        <div className="relative mx-auto grid max-w-[1200px] gap-8 px-4 pb-12 pt-16 sm:px-6 md:grid-cols-[1.05fr_1fr] md:items-center md:pb-16 md:pt-20">
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-[.18em]" style={{ color: C.goldSoft }}>
              Новый год · Stage Store
            </div>
            <h1 className="mt-3 text-[44px] font-bold leading-[0.98] sm:text-[64px] lg:text-[76px]">
              Адвент-
              <br />
              <span style={{ color: C.gold }}>календари</span>
            </h1>
            <p className="mt-4 max-w-[520px] text-[16px] leading-[24px] text-white/80 sm:text-[17px]">
              Dior, Chanel, YSL, Valentino, Maison Margiela и другие — окошко за окошком до самого праздника.
              Отличный подарок близким и себе.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <span
                className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[14px] font-semibold"
                style={{ background: C.berry, border: `1px solid ${C.gold}88` }}
              >
                <span aria-hidden>🚀</span> {ADVENT_PROMO.delivery}
              </span>
              <NewYearCountdown
                className="inline-flex items-center rounded-full px-4 py-2.5 text-[14px] font-semibold"
                style={{ background: "rgba(255,255,255,.1)", border: "1px solid rgba(255,255,255,.2)" }}
              />
            </div>
            <a
              href="#calendars"
              className="mt-7 inline-flex min-h-[50px] items-center rounded-full px-7 text-[15px] font-bold transition-opacity hover:opacity-90"
              style={{ background: C.gold, color: C.ink }}
            >
              Выбрать календарь
            </a>
          </div>

          <div className="relative mx-auto aspect-[1/0.95] w-full max-w-[520px]">
            {ADVENT_PROMO.heroPhotos.map((src, i) => {
              const p = POLAROIDS[i];
              return (
                <div
                  key={src}
                  className="absolute bg-white p-[2.4%] pb-[8%] shadow-[0_22px_50px_rgba(0,0,0,.45)]"
                  style={{ left: p.left, top: p.top, width: p.width, aspectRatio: "4 / 4.7", transform: `rotate(${p.rotate}deg)`, zIndex: p.z, borderRadius: 6 }}
                >
                  <div className="relative h-full w-full overflow-hidden rounded-[3px]">
                    <Image src={src} loader={ikLoader} alt="Адвент-календарь" fill priority={i === 2} sizes="(max-width: 768px) 46vw, 260px" className="object-cover" />
                  </div>
                </div>
              );
            })}
            <span className="absolute -right-1 bottom-[6%] z-10 text-[44px] sm:text-[56px]" aria-hidden style={{ transform: "rotate(12deg)" }}>
              🎄
            </span>
          </div>
        </div>
        {/* «сугроб» снизу */}
        <svg aria-hidden className="relative block h-8 w-full sm:h-12" viewBox="0 0 1200 60" preserveAspectRatio="none">
          <path d="M0 60 V30 Q 60 8 140 26 T 300 22 T 470 30 T 640 18 T 820 28 T 1000 20 T 1200 28 V60 Z" fill={C.cream} />
        </svg>
      </section>

      {/* ── Почему у нас ── */}
      <section className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <div className="grid gap-3 sm:grid-cols-3">
          {PERKS.map((p) => (
            <div key={p.title} className="flex items-start gap-3 rounded-2xl bg-white px-4 py-4 shadow-[0_6px_20px_rgba(27,20,16,.06)]">
              <span className="text-[24px] leading-none" aria-hidden>
                {p.icon}
              </span>
              <div>
                <div className="text-[15px] font-bold">{p.title}</div>
                <div className="mt-0.5 text-[13px] leading-[18px] text-black/60">{p.text}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Календари ── */}
      <section id="calendars" className="scroll-mt-24" style={{ backgroundImage: STARS_BG }}>
        <div className="mx-auto max-w-[1200px] px-4 pb-14 pt-10 sm:px-6 sm:pt-14">
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-[28px] font-bold leading-tight sm:text-[36px]">Выберите свой календарь</h2>
            <span className="hidden text-[14px] text-black/50 sm:block">{items.length ? `${items.length} шт.` : ""}</span>
          </div>

          {items.length === 0 ? (
            <p className="mt-6 text-[15px] text-black/60">Календари скоро появятся — загляните чуть позже.</p>
          ) : (
            <ItemGrid items={items} badge="Адвент" />
          )}

          {gifts.length > 0 && (
            <div className="mt-14">
              <div className="flex items-end justify-between gap-4">
                <h2 className="text-[28px] font-bold leading-tight sm:text-[36px]">Новогодние подарки</h2>
                <span className="hidden text-[14px] text-black/50 sm:block">Лимитированные праздничные выпуски</span>
              </div>
              <ItemGrid items={gifts} badge="Подарок" />
            </div>
          )}

          {/* ── Другой бренд ── */}
          <div
            className="relative mt-10 overflow-hidden rounded-[24px] px-5 py-7 sm:px-10 sm:py-9"
            style={{ background: `linear-gradient(120deg, ${C.berry} 0%, #4E0E19 100%)`, color: C.cream }}
          >
            <Snowfall count={18} />
            <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-[22px] font-bold leading-tight sm:text-[26px]">Нужен календарь другого бренда?</div>
                <p className="mt-1.5 max-w-[560px] text-[14px] leading-[20px] text-white/75 sm:text-[15px]">
                  Jo Malone, Le Labo, Tom Ford, Byredo — напишите нам, найдём и привезём оригинал.
                </p>
              </div>
              <a
                href="https://t.me/stagestore"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] flex-none items-center justify-center rounded-full px-6 text-[15px] font-bold"
                style={{ background: C.gold, color: C.ink }}
              >
                Написать в Telegram
              </a>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

function ItemGrid({ items, badge }: { items: AdventItem[]; badge: string }) {
  return (
    <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
      {items.map((it) => (
        <Link
          key={it.id}
          href={it.href}
          className="group relative flex flex-col overflow-hidden rounded-[20px] bg-white shadow-[0_10px_30px_rgba(27,20,16,.08)] transition-shadow hover:shadow-[0_16px_40px_rgba(27,20,16,.14)]"
        >
          <div className="relative aspect-square overflow-hidden bg-white">
            {it.images[0] && (
              <Image
                src={it.images[0]}
                loader={ikLoader}
                alt={it.name}
                fill
                sizes="(max-width: 1024px) 48vw, 380px"
                className={`object-contain p-4 transition-all duration-500 ${it.images[1] ? "group-hover:opacity-0" : "group-hover:scale-[1.04]"}`}
              />
            )}
            {it.images[1] && (
              <Image
                src={it.images[1]}
                loader={ikLoader}
                alt=""
                fill
                sizes="(max-width: 1024px) 48vw, 380px"
                className="object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100"
              />
            )}
            <span
              className="absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[.1em]"
              style={{ background: C.berry, color: C.cream }}
            >
              {badge}
            </span>
          </div>
          <div className="flex flex-1 flex-col px-3.5 pb-4 pt-3 sm:px-5">
            <div className="text-[11px] font-semibold uppercase tracking-[.1em]" style={{ color: C.pine }}>
              {it.brandName}
            </div>
            <div className="mt-1 line-clamp-2 text-[14px] font-semibold leading-[19px] sm:text-[16px] sm:leading-[22px]">{it.name}</div>
            {it.inside && <div className="mt-1.5 hidden line-clamp-2 text-[13px] leading-[18px] text-black/55 sm:block">{it.inside}</div>}
            <div className="mt-auto flex items-end justify-between gap-2 pt-3">
              <div>
                {it.oldPrice && <div className="text-[12px] text-black/40 line-through">{rub(it.oldPrice)}</div>}
                <div className="text-[17px] font-bold sm:text-[19px]">{rub(it.price)}</div>
              </div>
              <span
                className="hidden rounded-full px-4 py-2 text-[13px] font-bold transition-colors sm:inline-flex"
                style={{ background: C.pine, color: C.cream }}
              >
                Подробнее
              </span>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
