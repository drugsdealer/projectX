/**
 * Новогодние украшения для подборки «Адвент-календари»: падающий снег и гирлянда.
 * Только CSS — без скриптов и картинок, поэтому ничего не тормозит. Если в системе
 * включено «уменьшить движение», снег и мигание останавливаются.
 */
import type { CSSProperties } from "react";

// Детерминированный «случайный» разброс — одинаковый на сервере и в браузере.
const rnd = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export function Snowfall({ count = 36, className = "" }: { count?: number; className?: string }) {
  return (
    <div aria-hidden className={`advent-snow pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      {Array.from({ length: count }, (_, i) => {
        const size = 2 + Math.round(rnd(i, 1) * 4);
        const style: CSSProperties = {
          left: `${(rnd(i, 2) * 100).toFixed(2)}%`,
          width: size,
          height: size,
          opacity: Number((0.45 + rnd(i, 3) * 0.5).toFixed(2)),
          animationDuration: `${(9 + rnd(i, 4) * 10).toFixed(1)}s`,
          animationDelay: `-${(rnd(i, 5) * 18).toFixed(1)}s`,
          ["--drift" as any]: `${Math.round((rnd(i, 6) - 0.5) * 80)}px`,
          ["--y" as any]: `${(rnd(i, 8) * 95).toFixed(1)}%`,
        };
        return <span key={i} style={style} />;
      })}
      <style>{`
        .advent-snow span{position:absolute;top:-10px;border-radius:999px;background:#fff;
          box-shadow:0 0 6px rgba(255,255,255,.7);animation-name:advent-fall;animation-timing-function:linear;animation-iteration-count:infinite}
        @keyframes advent-fall{0%{transform:translate3d(0,-10px,0)}100%{transform:translate3d(var(--drift),110vh,0)}}
        @media (prefers-reduced-motion: reduce){.advent-snow span{animation:none;top:var(--y)}}
      `}</style>
    </div>
  );
}

const BULBS = ["#F2C14E", "#E8505B", "#7FD3A8", "#F7E7C1", "#E8505B", "#F2C14E", "#8FC9F7"];

export function Garland({ count = 18, className = "" }: { count?: number; className?: string }) {
  return (
    <div aria-hidden className={`advent-garland pointer-events-none absolute inset-x-0 top-0 h-10 ${className}`}>
      <svg className="absolute inset-x-0 top-0 h-6 w-full" preserveAspectRatio="none" viewBox="0 0 100 10">
        <path d="M0 1 Q 12.5 9 25 1 T 50 1 T 75 1 T 100 1" fill="none" stroke="rgba(255,255,255,.28)" strokeWidth=".35" />
      </svg>
      {Array.from({ length: count }, (_, i) => {
        const t = (i + 0.5) / count;
        // по той же волне, что и провод
        const y = Math.round(4 + Math.abs(Math.sin(t * Math.PI * 4)) * 14);
        const color = BULBS[i % BULBS.length];
        return (
          <span
            key={i}
            style={{
              left: `${(t * 100).toFixed(2)}%`,
              top: y,
              background: color,
              boxShadow: `0 0 10px 2px ${color}`,
              animationDelay: `${(rnd(i, 7) * 2.4).toFixed(2)}s`,
            }}
          />
        );
      })}
      <style>{`
        .advent-garland span{position:absolute;width:7px;height:10px;margin-left:-3.5px;border-radius:50% 50% 45% 45%;
          animation:advent-twinkle 2.4s ease-in-out infinite}
        @keyframes advent-twinkle{0%,100%{opacity:1}50%{opacity:.35}}
        @media (prefers-reduced-motion: reduce){.advent-garland span{animation:none}}
      `}</style>
    </div>
  );
}
