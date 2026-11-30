"use client";

/**
 * Дверка адвент-календаря для страницы /advent. Открывается сама, пока покупатель листает
 * страницу вниз (и остаётся открытой), либо по нажатию. За дверкой — товар или приятная мелочь.
 * Все дверки разные: форма, цвет, узор и то, как они открываются.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { motion, useMotionValue, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";

export type DoorVariant = "panel" | "arch" | "shutters" | "round" | "gift" | "french" | "hatch" | "roller" | "house";
export type DoorSize = "S" | "T" | "L" | "W";

export const DOOR_COLORS = {
  navy: "#1D2F5E",
  berry: "#7A1626",
  pine: "#1F4D3A",
  gold: "#C9A25A",
  cream: "#F1EADB",
  ice: "#DCE6F2",
  slate: "#3B4A6B",
  plum: "#4A2340",
};

const LIGHT = new Set([DOOR_COLORS.gold, DOOR_COLORS.cream, DOOR_COLORS.ice]);

/** Форма проёма. Одинаковая у ниши и у дверки. */
export function shapeStyle(variant: DoorVariant): CSSProperties {
  switch (variant) {
    case "arch":
      return { borderRadius: "999px 999px 12px 12px" };
    case "round":
      return { borderRadius: "50%" };
    case "house":
      return { clipPath: "polygon(0 20%, 50% 0, 100% 20%, 100% 100%, 0 100%)", borderRadius: 0 };
    default:
      return { borderRadius: 12 };
  }
}

const NUM_SIZE: Record<DoorSize, number> = { S: 34, T: 46, W: 40, L: 76 };

function Num({ n, size, color, className = "", style }: { n: number; size: DoorSize; color: string; className?: string; style?: CSSProperties }) {
  return (
    <span
      className={`adv-serif pointer-events-none absolute select-none leading-none ${className}`}
      style={{ fontSize: NUM_SIZE[size], color, textShadow: "0 1px 0 rgba(0,0,0,.18)", ...style }}
    >
      {n}
    </span>
  );
}

const Snowcap = () => (
  <span aria-hidden className="absolute -top-[3px] left-[4%] right-[4%] h-[9px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,.12)]" />
);

function Wreath({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 60" className={className} aria-hidden>
      <circle cx="30" cy="28" r="17" fill="none" stroke="#1E4A3A" strokeWidth="9" />
      <circle cx="30" cy="28" r="17" fill="none" stroke="#2F6A52" strokeWidth="3" strokeDasharray="3 6" />
      {[[16, 18], [44, 20], [22, 42], [42, 38], [30, 11]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.6" fill="#D23B4A" />
      ))}
      <path d="M30 44 l-9 12 M30 44 l9 12" stroke="#C9A25A" strokeWidth="4" strokeLinecap="round" />
      <circle cx="30" cy="44" r="4.5" fill="#C9A25A" />
    </svg>
  );
}

function Snowflake({ className = "", color = "currentColor" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round">
      {[0, 60, 120].map((a) => (
        <g key={a} transform={`rotate(${a} 24 24)`}>
          <path d="M24 4v40M24 10l-5-5M24 10l5-5M24 38l-5 5M24 38l5 5" />
        </g>
      ))}
    </svg>
  );
}

function Bow({ className = "", color }: { className?: string; color: string }) {
  return (
    <svg viewBox="0 0 80 44" className={className} aria-hidden>
      <path d="M40 26 C 18 -6, 0 10, 10 26 C 16 34, 30 30, 40 26 Z" fill={color} />
      <path d="M40 26 C 62 -6, 80 10, 70 26 C 64 34, 50 30, 40 26 Z" fill={color} />
      <path d="M40 26 L28 44 M40 26 L52 44" stroke={color} strokeWidth="7" strokeLinecap="round" />
      <circle cx="40" cy="26" r="7" fill={color} stroke="rgba(0,0,0,.2)" strokeWidth="2" />
    </svg>
  );
}

/** Лицевая сторона дверки (одна створка). */
function Face({ variant, color, n, size, leaf }: { variant: DoorVariant; color: string; n: number; size: DoorSize; leaf?: "left" | "right" }) {
  const ink = LIGHT.has(color) ? "#1A2340" : "#F3DFAE";
  const line = LIGHT.has(color) ? "rgba(26,35,64,.16)" : "rgba(255,255,255,.16)";
  const base: CSSProperties = { background: color };

  switch (variant) {
    case "panel":
      return (
        <div className="absolute inset-0" style={base}>
          <div className="absolute inset-x-[12%] top-[9%] h-[38%] rounded-[6px]" style={{ border: `2px solid ${line}`, boxShadow: "inset 0 2px 6px rgba(0,0,0,.18)" }} />
          <div className="absolute inset-x-[12%] bottom-[9%] h-[38%] rounded-[6px]" style={{ border: `2px solid ${line}`, boxShadow: "inset 0 2px 6px rgba(0,0,0,.18)" }} />
          {size !== "S" && <Wreath className="absolute left-1/2 top-[12%] w-[34%] max-w-[110px] -translate-x-1/2" />}
          <span className="absolute right-[7%] top-1/2 h-3 w-3 -translate-y-1/2 rounded-full" style={{ background: "#E2BC72", boxShadow: "0 1px 2px rgba(0,0,0,.4)" }} />
          <Num n={n} size={size} color={ink} className="left-1/2 -translate-x-1/2" style={{ top: size === "S" ? "18%" : "60%" }} />
        </div>
      );
    case "arch":
      return (
        <div
          className="absolute inset-0"
          style={{ ...base, backgroundImage: `repeating-linear-gradient(90deg, rgba(0,0,0,.16) 0 2px, transparent 2px 20%)` }}
        >
          {[30, 72].map((t) => (
            <span key={t} className="absolute left-0 h-[7px] w-[46%] rounded-r-full" style={{ top: `${t}%`, background: "#2A1A1A", boxShadow: "0 1px 0 rgba(255,255,255,.15)" }} />
          ))}
          <span className="absolute right-[12%] top-[52%] h-6 w-6 rounded-full" style={{ border: "3px solid #E2BC72" }} />
          <Num n={n} size={size} color={ink} className="left-1/2 top-[13%] -translate-x-1/2" />
        </div>
      );
    case "shutters":
      return (
        <div
          className="absolute inset-0"
          style={{
            ...base,
            backgroundImage: `repeating-linear-gradient(180deg, rgba(0,0,0,.22) 0 3px, rgba(255,255,255,.07) 3px 13px)`,
            boxShadow: `inset 0 0 0 6px ${color}, inset 0 0 0 8px rgba(0,0,0,.25)`,
          }}
        >
          <Snowcap />
          {leaf === "left" && (
            <span className="absolute right-[10%] top-1/2 flex h-[42%] max-h-[90px] w-[44%] max-w-[90px] -translate-y-1/2 items-center justify-center rounded-full" style={{ background: "#F1EADB", boxShadow: "0 3px 10px rgba(0,0,0,.35)" }}>
              <Num n={n} size={size === "L" ? "W" : "S"} color="#1F4D3A" className="relative" />
            </span>
          )}
          {leaf === "right" && <span className="absolute left-[8%] top-1/2 h-2.5 w-2.5 rounded-full" style={{ background: "#E2BC72" }} />}
        </div>
      );
    case "round":
      return (
        <div
          className="absolute inset-0 rounded-full"
          style={{
            background: `radial-gradient(70% 70% at 35% 30%, #3B5594 0%, ${color} 60%, #0E1938 100%)`,
            boxShadow: "inset 0 0 0 7px #C9A25A, inset 0 0 0 10px rgba(0,0,0,.3)",
          }}
        >
          <span className="absolute left-1/2 top-[7%] h-[86%] w-[5px] -translate-x-1/2 bg-[#C9A25A]/80" />
          <span className="absolute left-[7%] top-1/2 h-[5px] w-[86%] -translate-y-1/2 bg-[#C9A25A]/80" />
          <Snowflake className="absolute left-1/2 top-1/2 w-[46%] -translate-x-1/2 -translate-y-1/2 opacity-20" color="#fff" />
          <span className="absolute left-1/2 top-1/2 flex h-[40%] w-[40%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full" style={{ background: "#13234C", border: "3px solid #C9A25A" }}>
            <Num n={n} size={size === "L" ? "W" : "S"} color="#F3DFAE" className="relative" style={{ fontSize: size === "L" ? 54 : 28 }} />
          </span>
        </div>
      );
    case "gift":
      return (
        <div className="absolute inset-0" style={{ ...base, boxShadow: "inset 0 -10px 20px rgba(0,0,0,.12)" }}>
          <span className="absolute inset-y-0 left-1/2 w-[14%] -translate-x-1/2" style={{ background: color === DOOR_COLORS.berry ? "#E2BC72" : "#9A1E31" }} />
          <span className="absolute inset-x-0 top-[34%] h-[11%]" style={{ background: color === DOOR_COLORS.berry ? "#E2BC72" : "#9A1E31" }} />
          <Bow className="absolute left-1/2 top-[14%] w-[52%] max-w-[180px] -translate-x-1/2" color={color === DOOR_COLORS.berry ? "#E2BC72" : "#9A1E31"} />
          <span
            className="absolute bottom-[10%] right-[9%] flex min-w-[30%] items-center justify-center rounded-[6px] px-2 py-1.5"
            style={{ background: "#FBF6EA", transform: "rotate(-6deg)", boxShadow: "0 3px 8px rgba(0,0,0,.25)" }}
          >
            <Num n={n} size={size === "L" ? "W" : "S"} color="#7A1626" className="relative" style={{ fontSize: size === "L" ? 48 : 26 }} />
          </span>
        </div>
      );
    case "french":
      return (
        <div className="absolute inset-0" style={{ ...base, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.08)" }}>
          <div className="absolute inset-[10%] grid grid-cols-2 grid-rows-3 gap-[6px]">
            {Array.from({ length: 6 }, (_, i) => (
              <span
                key={i}
                className="rounded-[3px]"
                style={{ background: "linear-gradient(180deg, #FFE9B0 0%, #F0AE4E 100%)", boxShadow: "inset 0 0 12px rgba(255,255,255,.6), inset 0 0 0 2px rgba(0,0,0,.06)", opacity: 0.92 }}
              />
            ))}
          </div>
          {leaf === "left" ? (
            <Wreath className="absolute right-[-18%] top-[32%] z-[1] w-[44%] max-w-[120px]" />
          ) : (
            <span className="absolute left-[16%] top-[36%] z-[1] flex h-[28%] w-[64%] items-center justify-center rounded-full" style={{ background: "#7A1626", border: "3px solid #E2BC72" }}>
              <Num n={n} size={size === "L" ? "W" : "S"} color="#F3DFAE" className="relative" />
            </span>
          )}
        </div>
      );
    case "hatch":
      return (
        <div
          className="absolute inset-0"
          style={{
            ...base,
            backgroundImage: `repeating-linear-gradient(45deg, rgba(0,0,0,.1) 0 2px, transparent 2px 22px), repeating-linear-gradient(-45deg, rgba(0,0,0,.1) 0 2px, transparent 2px 22px)`,
            boxShadow: "inset 0 0 0 6px rgba(0,0,0,.12)",
          }}
        >
          <Snowcap />
          <Num n={n} size={size} color={ink} className="left-1/2 top-[22%] -translate-x-1/2" />
          <span className="absolute bottom-[10%] left-1/2 h-5 w-5 -translate-x-1/2 rounded-full" style={{ border: "3px solid #1A2340" }} />
        </div>
      );
    case "roller":
      return (
        <div
          className="absolute inset-0"
          style={{ background: `repeating-linear-gradient(180deg, ${color} 0 11px, #2B3754 11px 13px)`, boxShadow: "inset 0 10px 18px rgba(0,0,0,.25)" }}
        >
          <span className="absolute bottom-[6%] left-1/2 h-[7px] w-[30%] -translate-x-1/2 rounded-full" style={{ background: "#C9CED9" }} />
          <span
            className="absolute left-1/2 top-[38%] flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-[6px] px-3 py-1.5"
            style={{ background: "#FBF6EA", border: "3px solid #1A2340" }}
          >
            <Num n={n} size="S" color="#1A2340" className="relative" style={{ fontSize: size === "W" ? 34 : 26 }} />
            {size === "W" && <span className="text-[10px] font-bold uppercase tracking-[.14em] text-[#1A2340]">окошко</span>}
          </span>
        </div>
      );
    case "house":
      return (
        <div className="absolute inset-0" style={base}>
          <span className="absolute left-1/2 top-[10%] flex h-[17%] max-h-[56px] aspect-square -translate-x-1/2 items-center justify-center rounded-full" style={{ background: "linear-gradient(180deg,#FFE9B0,#F0AE4E)", boxShadow: "0 0 0 4px #F4F7FB" }}>
            <svg viewBox="0 0 24 24" className="h-1/2 w-1/2" aria-hidden>
              <path d="M12 3l2.3 5.6 6 .5-4.6 3.9 1.4 5.9L12 15.8l-5.1 3.1 1.4-5.9L3.7 9.1l6-.5z" fill="#7A1626" />
            </svg>
          </span>
          <div className="absolute inset-x-[16%] bottom-[8%] top-[34%] rounded-[6px]" style={{ border: `2px solid ${line}` }} />
          <Num n={n} size={size} color={ink} className="left-1/2 top-[44%] -translate-x-1/2" />
          <span className="absolute right-[24%] top-[74%] h-2.5 w-2.5 rounded-full" style={{ background: "#C9A25A" }} />
        </div>
      );
  }
}

const DOUBLE = new Set<DoorVariant>(["shutters", "french"]);
const back = (color: string): CSSProperties => ({
  background: `linear-gradient(90deg, rgba(0,0,0,.35), rgba(0,0,0,.15)), ${color}`,
});

export function AdventDoor({
  variant,
  color,
  n,
  size,
  label,
  children,
  className = "",
  style,
}: {
  variant: DoorVariant;
  color: string;
  n: number;
  size: DoorSize;
  /** Подпись для экранного диктора: что за дверкой. */
  label: string;
  /** Что лежит за дверкой (ниша). */
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const open = useMotionValue(0);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.95", "start 0.42"] });
  // Дверка открывается по мере прокрутки и больше не закрывается.
  useMotionValueEvent(scrollYProgress, "change", (v) => {
    if (v > open.get()) open.set(v);
  });
  useEffect(() => {
    if (reduce) open.set(1);
  }, [reduce, open]);
  const p = useSpring(open, { stiffness: 140, damping: 22, mass: 0.6 });
  const [isOpen, setIsOpen] = useState(false);
  useMotionValueEvent(p, "change", (v) => setIsOpen(v > 0.82));

  const leftY = useTransform(p, [0, 1], [0, -96]);
  const rightY = useTransform(p, [0, 1], [0, 96]);
  const dblL = useTransform(p, [0, 1], [0, -100]);
  const dblR = useTransform(p, [0, 1], [0, 100]);
  const hatchX = useTransform(p, [0, 1], [0, 96]);
  const rollY = useTransform(p, [0, 1], ["0%", "-100%"]);
  // крышка подарка приподнимается, чуть поворачивается и тает — не залезая на соседние окошки
  const lidY = useTransform(p, [0, 1], ["0%", "-16%"]);
  const lidRot = useTransform(p, [0, 1], [0, -8]);
  const lidScale = useTransform(p, [0, 1], [1, 0.88]);
  const lidOpacity = useTransform(p, [0.2, 0.75], [1, 0]);
  const shadow = useTransform(p, [0, 0.4, 1], [0, 0.35, 0.12]);

  const shape = shapeStyle(variant);
  const faceProps = { variant, color, n, size };
  const leafCls = "absolute inset-y-0 [transform-style:preserve-3d] will-change-transform";
  const sideCls = "absolute inset-0 overflow-hidden [backface-visibility:hidden]";

  let door: ReactNode;
  if (DOUBLE.has(variant)) {
    door = (
      <>
        <motion.div className={`${leafCls} left-0 w-1/2`} style={{ rotateY: dblL, transformOrigin: "left center" }}>
          <div className={sideCls} style={{ borderRadius: "12px 0 0 12px" }}>
            <Face {...faceProps} leaf="left" />
          </div>
          <div className={sideCls} style={{ ...back(color), transform: "rotateY(180deg)", borderRadius: "0 12px 12px 0" }} />
        </motion.div>
        <motion.div className={`${leafCls} right-0 w-1/2`} style={{ rotateY: dblR, transformOrigin: "right center" }}>
          <div className={sideCls} style={{ borderRadius: "0 12px 12px 0", borderLeft: "2px solid rgba(0,0,0,.25)" }}>
            <Face {...faceProps} leaf="right" />
          </div>
          <div className={sideCls} style={{ ...back(color), transform: "rotateY(180deg)", borderRadius: "12px 0 0 12px" }} />
        </motion.div>
      </>
    );
  } else if (variant === "hatch") {
    door = (
      <motion.div className={`${leafCls} inset-x-0`} style={{ rotateX: hatchX, transformOrigin: "center top" }}>
        <div className={sideCls} style={shape}>
          <Face {...faceProps} />
        </div>
        <div className={sideCls} style={{ ...shape, ...back(color), transform: "rotateX(180deg)" }} />
      </motion.div>
    );
  } else if (variant === "roller") {
    door = (
      <motion.div className="absolute inset-0 will-change-transform" style={{ y: rollY }}>
        <div className="absolute inset-0 overflow-hidden" style={shape}>
          <Face {...faceProps} />
        </div>
      </motion.div>
    );
  } else if (variant === "gift") {
    door = (
      <motion.div className="absolute inset-0 will-change-transform" style={{ y: lidY, rotate: lidRot, scale: lidScale, opacity: lidOpacity }}>
        <div className="absolute inset-0 overflow-hidden" style={shape}>
          <Face {...faceProps} />
        </div>
      </motion.div>
    );
  } else {
    const rightHinge = variant === "arch";
    door = (
      <motion.div
        className={`${leafCls} inset-x-0`}
        style={{ rotateY: rightHinge ? rightY : leftY, transformOrigin: rightHinge ? "right center" : "left center" }}
      >
        <div className={sideCls} style={shape}>
          <Face {...faceProps} />
        </div>
        <div className={sideCls} style={{ ...shape, ...back(color), transform: "rotateY(180deg)" }} />
      </motion.div>
    );
  }

  return (
    <div ref={ref} className={`relative [perspective:2400px] ${className}`} style={style}>
      {/* ниша с тем, что за дверкой */}
      <div className="absolute inset-0 overflow-hidden bg-white" style={{ ...shape, boxShadow: "inset 0 0 0 1px rgba(26,35,64,.08)" }}>
        {children}
        <motion.div aria-hidden className="pointer-events-none absolute inset-0" style={{ opacity: shadow, boxShadow: "inset 0 10px 28px rgba(0,0,0,.6)" }} />
      </div>
      {/* дверка: пока закрыта — нажатие её открывает */}
      <div
        className={`absolute inset-0 ${variant === "roller" ? "overflow-hidden" : ""} ${isOpen ? "pointer-events-none" : "cursor-pointer"}`}
        style={variant === "roller" ? shape : undefined}
        role={isOpen ? undefined : "button"}
        tabIndex={isOpen ? -1 : 0}
        aria-label={isOpen ? undefined : `Открыть окошко ${n}: ${label}`}
        aria-hidden={isOpen || undefined}
        onClick={() => open.set(1)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open.set(1);
          }
        }}
      >
        {door}
      </div>
    </div>
  );
}

export { Snowflake, Wreath, Bow };
