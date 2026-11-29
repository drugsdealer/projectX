"use client";

/**
 * Новогодняя лента «Адвент-календари» на главной: хвойный фон, гирлянда, снег,
 * календари в горизонтальной прокрутке и ссылка на всю подборку /advent.
 */
import { useEffect, useState } from "react";
import Image, { type ImageLoaderProps } from "next/image";
import Link from "next/link";
import { getOptimizedImageUrl } from "@/lib/media";
import { productPath } from "@/lib/product-url";
import { ADVENT_COLORS as C, ADVENT_PROMO, daysUntilNewYear, pluralDays } from "@/lib/promo-advent";
import { Garland, Snowfall } from "./Festive";

const ikLoader = ({ src, width, quality }: ImageLoaderProps) => getOptimizedImageUrl(src, { width, quality: quality ?? 75 });
const rub = (n: number) => `${Math.round(n).toLocaleString("ru-RU")} ₽`;

export type AdventShelfItem = { id: number; name: string; brandName: string; price: number | null; imageUrl: string | null };

export function NewYearCountdown({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  // Считаем в браузере, чтобы число не расходилось с сохранённой копией страницы.
  const [days, setDays] = useState<number | null>(null);
  useEffect(() => setDays(daysUntilNewYear()), []);
  if (days === null || days <= 0) return null;
  return (
    <span className={className} style={style}>
      До Нового года {days} {pluralDays(days)}
    </span>
  );
}

export default function AdventShelf({ items }: { items: AdventShelfItem[] }) {
  if (!items.length) return null;
  return (
    <section
      aria-label={ADVENT_PROMO.title}
      className="relative overflow-hidden rounded-[22px] sm:rounded-[28px]"
      style={{ background: `radial-gradient(120% 90% at 85% 0%, #1F5A44 0%, ${C.pine} 45%, ${C.pineDeep} 100%)`, color: C.cream }}
    >
      <Garland count={22} />
      <Snowfall count={28} />

      <div className="relative px-4 pb-5 pt-12 sm:px-8 sm:pb-8 sm:pt-14">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[.16em]" style={{ color: C.goldSoft }}>
              Новый год · Stage Store
            </div>
            <h3 className="mt-1.5 text-[30px] font-bold leading-[1.05] sm:text-[40px]">
              Адвент-<span style={{ color: C.gold }}>календари</span>
            </h3>
            <p className="mt-2 max-w-[520px] text-[14px] leading-[20px] text-white/75 sm:text-[15px]">
              Окошко за окошком — сюрпризы от любимых брендов, пока ждёшь праздник.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-[13px] font-semibold"
              style={{ background: C.berry, border: `1px solid ${C.gold}66` }}
            >
              <span aria-hidden>🚀</span> {ADVENT_PROMO.delivery}
            </span>
            <NewYearCountdown
              className="inline-flex items-center rounded-full px-3.5 py-2 text-[13px] font-semibold"
              style={{ background: "rgba(255,255,255,.1)", border: "1px solid rgba(255,255,255,.18)" }}
            />
          </div>
        </div>

        <div className="-mx-4 mt-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-8 sm:gap-4 sm:px-8 [&::-webkit-scrollbar]:hidden">
          {items.map((it) => (
            <Link
              key={it.id}
              href={productPath({ id: it.id, name: it.name, brand: it.brandName })}
              className="group w-[62%] flex-none snap-start overflow-hidden rounded-2xl bg-white text-black shadow-[0_10px_30px_rgba(0,0,0,.25)] sm:w-[240px]"
            >
              <div className="relative aspect-square overflow-hidden bg-white">
                {it.imageUrl && (
                  <Image
                    src={it.imageUrl}
                    loader={ikLoader}
                    alt={it.name}
                    fill
                    sizes="(max-width: 640px) 62vw, 240px"
                    className="object-contain p-3 transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                )}
                <span
                  className="absolute left-2.5 top-2.5 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-[.08em]"
                  style={{ background: C.berry, color: C.cream }}
                >
                  Адвент
                </span>
              </div>
              <div className="px-3 pb-3 pt-2">
                <div className="text-[11px] font-semibold uppercase tracking-[.08em] text-black/45">{it.brandName}</div>
                <div className="mt-0.5 line-clamp-2 min-h-[36px] text-[13px] leading-[18px]">{it.name}</div>
                {it.price ? <div className="mt-1.5 text-[15px] font-bold">{rub(it.price)}</div> : null}
              </div>
            </Link>
          ))}
          <Link
            href={ADVENT_PROMO.path}
            className="flex w-[46%] flex-none snap-start flex-col items-center justify-center gap-3 rounded-2xl text-center sm:w-[200px]"
            style={{ border: `1px dashed ${C.gold}88`, background: "rgba(255,255,255,.04)" }}
          >
            <span className="text-[34px]" aria-hidden>
              🎄
            </span>
            <span className="px-4 text-[14px] font-semibold leading-[19px]">Все адвент-календари</span>
            <span className="rounded-full px-4 py-2 text-[13px] font-bold" style={{ background: C.gold, color: C.ink }}>
              Смотреть
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}
