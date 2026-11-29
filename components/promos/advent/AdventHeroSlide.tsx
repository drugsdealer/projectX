"use client";

/**
 * Фон слайда «Адвент-календари» в верхнем слайдере главной: тёмно-хвойный фон с тёплым светом,
 * падающий снег и три «открытки» с фото календарей. Текст и кнопку рисует сам слайдер (BannerMargiela).
 */
import Image, { type ImageLoaderProps } from "next/image";
import { getOptimizedImageUrl } from "@/lib/media";
import { ADVENT_COLORS as C, ADVENT_PROMO } from "@/lib/promo-advent";
import { Snowfall } from "./Festive";

const ikLoader = ({ src, width, quality }: ImageLoaderProps) => getOptimizedImageUrl(src, { width, quality: quality ?? 75 });

const CARDS = [
  { rotate: -8, x: "0%", y: "14%", w: "46%", z: 1 },
  { rotate: 5, x: "50%", y: "0%", w: "48%", z: 2 },
  { rotate: -2, x: "26%", y: "40%", w: "50%", z: 3 },
];

export default function AdventHeroSlide({ priority }: { priority?: boolean }) {
  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{
        background: `radial-gradient(90% 80% at 75% 35%, #1F5A44 0%, ${C.pine} 38%, ${C.pineDeep} 100%)`,
      }}
    >
      {/* тёплое свечение, как от гирлянды */}
      <div
        className="absolute -right-[10%] top-[-20%] h-[80%] w-[70%] rounded-full opacity-60 blur-3xl"
        style={{ background: `radial-gradient(circle, ${C.gold}55 0%, transparent 65%)` }}
      />
      <div
        className="absolute -left-[15%] bottom-[-30%] h-[70%] w-[60%] rounded-full opacity-50 blur-3xl"
        style={{ background: `radial-gradient(circle, ${C.berry}88 0%, transparent 70%)` }}
      />
      <Snowfall count={42} />

      {/* Открытки с календарями: на телефоне — сверху по центру, на компьютере — справа */}
      <div className="absolute left-1/2 top-[12%] h-[42%] w-[86%] max-w-[420px] -translate-x-1/2 sm:left-auto sm:right-[5%] sm:top-[14%] sm:h-[72%] sm:w-[46%] sm:max-w-[640px] sm:translate-x-0 lg:right-[8%]">
        {ADVENT_PROMO.heroPhotos.map((src, i) => {
          const c = CARDS[i];
          return (
            <div
              key={src}
              className="absolute bg-white p-[2.2%] pb-[7%] shadow-[0_18px_40px_rgba(0,0,0,.45)]"
              style={{ left: c.x, top: c.y, width: c.w, aspectRatio: "4 / 4.6", transform: `rotate(${c.rotate}deg)`, zIndex: c.z, borderRadius: 6 }}
            >
              <div className="relative h-full w-full overflow-hidden" style={{ borderRadius: 3 }}>
                <Image
                  src={src}
                  loader={ikLoader}
                  alt="Адвент-календарь"
                  fill
                  priority={priority}
                  sizes="(max-width: 640px) 45vw, 320px"
                  className="object-cover"
                />
              </div>
            </div>
          );
        })}
        {/* бирка про доставку */}
        <div
          className="absolute z-10 hidden sm:block"
          style={{
            right: "-2%",
            bottom: "2%",
            transform: "rotate(4deg)",
            background: C.berry,
            color: C.cream,
            padding: "10px 16px 12px",
            borderRadius: 10,
            border: `1px solid ${C.gold}`,
            boxShadow: "0 14px 28px rgba(0,0,0,.35)",
          }}
        >
          <div className="text-[10px] uppercase tracking-[.16em]" style={{ color: C.goldSoft }}>
            Успейте к празднику
          </div>
          <div className="mt-1 text-[17px] font-semibold leading-tight">{ADVENT_PROMO.delivery}</div>
        </div>
      </div>

      {/* Затемнение снизу и слева — под текст слайдера */}
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 via-black/25 to-transparent sm:h-1/3" />
      <div className="absolute inset-y-0 left-0 hidden w-1/2 bg-gradient-to-r from-black/35 to-transparent sm:block" />
    </div>
  );
}
