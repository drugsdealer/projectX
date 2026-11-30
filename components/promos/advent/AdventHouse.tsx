/**
 * Рисунок «адвент-домика» для страницы /advent: ночная улица, в центре светлый особняк
 * с вывеской STAGE STORE, по бокам тёмные дома с горящими окнами, снег, ёлки и подарки.
 * Чистый SVG — без картинок, поэтому весит мало и одинаково чёткий на любом экране.
 */

// Детерминированный «случайный» разброс — одинаковый на сервере и в браузере.
const rnd = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

type Win = { x: number; y: number; w: number; h: number; lit: boolean; tw: boolean; n?: number };

/** Окна соседнего дома сеткой. */
function grid(x0: number, y0: number, cols: number, rows: number, dx: number, dy: number, w: number, h: number, salt: number): Win[] {
  const out: Win[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      out.push({ x: x0 + c * dx, y: y0 + r * dy, w, h, lit: rnd(i, salt) > 0.3, tw: rnd(i, salt + 1) > 0.72 });
    }
  return out;
}

const LEFT = grid(205, 300, 4, 4, 82, 108, 44, 70, 3);
const RIGHT = grid(1105, 280, 4, 4, 82, 108, 44, 70, 7);
const FAR_L = grid(-2, 380, 3, 4, 58, 92, 30, 52, 11);
const FAR_R = grid(1440, 370, 3, 4, 58, 92, 30, 52, 13);

const CENTER: Win[] = [350, 480].flatMap((y, r) =>
  [572, 672, 772, 872, 972].map((x, c) => ({ x, y, w: 56, h: r === 0 ? 88 : 100, lit: true, tw: (r * 5 + c) % 3 === 1 }))
);

// Номера окошек, как на адвент-календаре: разбросаны по всем домам.
const NUMBERED: { win: Win; n: number }[] = (() => {
  const pool = [...CENTER, ...LEFT.filter((w) => w.lit), ...RIGHT.filter((w) => w.lit)];
  const picks = [0, 3, 6, 9, 2, 7, 10, 14, 17, 21, 12, 25, 28, 31, 19, 23, 33, 35];
  const nums = [7, 12, 3, 24, 18, 1, 9, 15, 21, 5, 11, 2, 16, 20, 8, 13, 22, 6];
  return picks.filter((p) => p < pool.length).map((p, i) => ({ win: pool[p], n: nums[i] }));
})();

const STARS = Array.from({ length: 90 }, (_, i) => ({
  x: Math.round(rnd(i, 21) * 2000 - 200),
  y: Math.round(rnd(i, 22) * 420),
  r: Number((0.6 + rnd(i, 23) * 1.4).toFixed(2)),
  d: Number((rnd(i, 24) * 4).toFixed(2)),
}));

function Window({ w, frame, mullion }: { w: Win; frame: string; mullion: string }) {
  return (
    <g>
      <rect x={w.x - 3} y={w.y - 3} width={w.w + 6} height={w.h + 6} fill={frame} rx={2} />
      <rect
        x={w.x}
        y={w.y}
        width={w.w}
        height={w.h}
        fill={w.lit ? "url(#adv-lit)" : "#0B1634"}
        className={w.lit && w.tw ? "adv-tw" : undefined}
        style={w.lit && w.tw ? { animationDelay: `${((w.x + w.y) % 7) * 0.6}s` } : undefined}
      />
      {w.lit && <rect x={w.x} y={w.y} width={w.w} height={w.h} fill="url(#adv-glow)" opacity={0.55} />}
      <path d={`M${w.x + w.w / 2} ${w.y}V${w.y + w.h}M${w.x} ${w.y + w.h * 0.42}H${w.x + w.w}`} stroke={mullion} strokeWidth={2.4} />
      {/* снег на подоконнике */}
      <rect x={w.x - 6} y={w.y + w.h + 2} width={w.w + 12} height={6} rx={3} fill="#F4F8FF" />
    </g>
  );
}

function Tree({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x={-5} y={-14} width={10} height={14} fill="#3A2A1E" />
      <path d="M0 -112 L30 -62 L18 -62 L42 -28 L26 -28 L50 -14 L-50 -14 L-26 -28 L-42 -28 L-18 -62 L-30 -62 Z" fill="#1E4A3A" />
      <path d="M0 -112 L12 -92 L-12 -92Z M-30 -62 L-14 -66 L-4 -60 L10 -66 L30 -62 L22 -58 L-22 -58Z M-42 -28 L-20 -33 L0 -27 L22 -33 L42 -28 L30 -24 L-30 -24Z" fill="#F4F8FF" />
      {[[-14, -44, "#E8505B"], [16, -50, "#F2C14E"], [-6, -80, "#F2C14E"], [24, -22, "#E8505B"], [-28, -20, "#F7E7C1"]].map(([cx, cy, c], i) => (
        <circle key={i} cx={cx as number} cy={cy as number} r={3.2} fill={c as string} className="adv-tw" style={{ animationDelay: `${i * 0.7}s` }} />
      ))}
    </g>
  );
}

function Gift({ x, y, w, h, box, ribbon }: { x: number; y: number; w: number; h: number; box: string; ribbon: string }) {
  const cx = x + w / 2;
  return (
    <g>
      <ellipse cx={cx} cy={y + h + 2} rx={w * 0.6} ry={7} fill="#C9D6EA" opacity={0.7} />
      <rect x={x} y={y + 14} width={w} height={h - 14} fill={box} />
      <rect x={x - 5} y={y} width={w + 10} height={20} fill={box} />
      <rect x={x - 5} y={y + 18} width={w + 10} height={4} fill="#000" opacity={0.18} />
      <rect x={cx - 8} y={y} width={16} height={h} fill={ribbon} />
      <path d={`M${cx} ${y} C ${cx - 34} ${y - 30}, ${cx - 46} ${y + 4}, ${cx} ${y} C ${cx + 46} ${y + 4}, ${cx + 34} ${y - 30}, ${cx} ${y} Z`} fill={ribbon} />
      <circle cx={cx} cy={y} r={6} fill={ribbon} stroke="#000" strokeOpacity={0.15} />
      <rect x={x - 5} y={y - 2} width={w + 10} height={5} rx={2.5} fill="#F4F8FF" />
    </g>
  );
}

export default function AdventHouse({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="-200 0 2000 1000"
      preserveAspectRatio="xMidYMax slice"
      className={className}
      role="img"
      aria-label="Новогодний дом Stage Store"
    >
      <defs>
        <linearGradient id="adv-lit" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE9B0" />
          <stop offset="1" stopColor="#F0AE4E" />
        </linearGradient>
        <radialGradient id="adv-glow" cx=".5" cy=".7" r=".7">
          <stop offset="0" stopColor="#FFF6D8" />
          <stop offset="1" stopColor="#FFF6D8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="adv-facade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E9EFF7" />
          <stop offset="1" stopColor="#C9D5E6" />
        </linearGradient>
        <linearGradient id="adv-shop" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE2A0" />
          <stop offset=".6" stopColor="#F2A94A" />
          <stop offset="1" stopColor="#B86A2A" />
        </linearGradient>
        <radialGradient id="adv-halo" cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#FFD98A" stopOpacity=".55" />
          <stop offset="1" stopColor="#FFD98A" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="adv-snow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DCE7F7" />
        </linearGradient>
      </defs>

      {/* звёзды */}
      {STARS.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={0.7} className="adv-star" style={{ animationDelay: `${s.d}s` }} />
      ))}

      {/* дальние дома */}
      <rect x={-220} y={410} width={240} height={540} fill="#162852" />
      <rect x={1610} y={400} width={220} height={550} fill="#162852" />
      <rect x={-220} y={404} width={240} height={10} rx={5} fill="#E8F0FC" />
      <rect x={1610} y={394} width={220} height={10} rx={5} fill="#E8F0FC" />
      <rect x={-20} y={340} width={220} height={600} fill="#1A2C5C" />
      <rect x={1400} y={330} width={230} height={610} fill="#1A2C5C" />
      <rect x={-20} y={334} width={220} height={10} rx={5} fill="#E8F0FC" />
      <rect x={1400} y={324} width={230} height={10} rx={5} fill="#E8F0FC" />
      {[...FAR_L, ...FAR_R].map((w, i) => (
        <rect key={i} x={w.x} y={w.y} width={w.w} height={w.h} fill={w.lit ? "#E7B865" : "#0E1A3E"} opacity={w.lit ? 0.75 : 1} />
      ))}

      {/* левый дом */}
      <rect x={170} y={250} width={370} height={680} fill="#13234C" />
      <rect x={232} y={196} width={34} height={58} fill="#101D40" />
      <rect x={300} y={206} width={26} height={48} fill="#101D40" />
      <rect x={226} y={190} width={46} height={10} rx={5} fill="#F4F8FF" />
      <rect x={295} y={200} width={36} height={10} rx={5} fill="#F4F8FF" />
      <rect x={160} y={242} width={390} height={14} rx={7} fill="#F4F8FF" />
      {LEFT.map((w, i) => (
        <Window key={i} w={w} frame="#0F1B3D" mullion="rgba(40,28,18,.55)" />
      ))}
      {/* витрины левого дома */}
      <rect x={190} y={738} width={150} height={140} fill="url(#adv-shop)" />
      <rect x={370} y={738} width={150} height={140} fill="url(#adv-shop)" />
      <path d="M190 738h150M370 738h150" stroke="#F4F8FF" strokeWidth={8} />

      {/* правый дом */}
      <rect x={1060} y={230} width={370} height={700} fill="#13234C" />
      <path d="M1060 230 L1100 170 L1390 170 L1430 230 Z" fill="#101D40" />
      <path d="M1052 232 L1098 164 L1392 164 L1438 232" fill="none" stroke="#F4F8FF" strokeWidth={10} strokeLinejoin="round" />
      <rect x={1330} y={120} width={30} height={52} fill="#101D40" />
      <rect x={1325} y={114} width={40} height={10} rx={5} fill="#F4F8FF" />
      {RIGHT.map((w, i) => (
        <Window key={i} w={w} frame="#0F1B3D" mullion="rgba(40,28,18,.55)" />
      ))}
      <rect x={1090} y={738} width={150} height={140} fill="url(#adv-shop)" />
      <rect x={1270} y={738} width={140} height={140} fill="url(#adv-shop)" />
      <path d="M1090 738h150M1270 738h140" stroke="#F4F8FF" strokeWidth={8} />

      {/* центральный особняк */}
      <circle cx={800} cy={600} r={520} fill="url(#adv-halo)" />
      <rect x={530} y={300} width={540} height={610} fill="url(#adv-facade)" />
      {/* фронтон */}
      <path d="M505 304 L800 172 L1095 304 Z" fill="#DCE5F1" />
      <path d="M548 292 L800 190 L1052 292 Z" fill="none" stroke="#BFCCDF" strokeWidth={3} />
      <path d="M498 306 L800 166 L1102 306" fill="none" stroke="#FFFFFF" strokeWidth={14} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={800} cy={252} r={22} fill="none" stroke="#C9A25A" strokeWidth={3} />
      <path d="M800 236 l4.6 10.8 11.4 .9-8.7 7.5 2.7 11.2L800 260.4l-10 6 2.7-11.2-8.7-7.5 11.4-.9z" fill="#C9A25A" />
      {/* карниз и пилястры */}
      <rect x={515} y={300} width={570} height={24} fill="#F2F6FB" />
      <rect x={510} y={296} width={580} height={8} rx={4} fill="#FFFFFF" />
      {[540, 1040].map((x) => (
        <g key={x}>
          <rect x={x} y={324} width={20} height={276} fill="#F2F6FB" />
          <rect x={x - 4} y={324} width={28} height={10} fill="#E1E9F4" />
        </g>
      ))}
      {CENTER.map((w, i) => (
        <g key={i}>
          <rect x={w.x - 8} y={w.y - 18} width={w.w + 16} height={9} fill="#F4F7FB" />
          <Window w={w} frame="#F4F7FB" mullion="#E9EFF7" />
        </g>
      ))}
      {/* вывеска */}
      <rect x={530} y={598} width={540} height={10} fill="#BFCCDF" />
      <rect x={530} y={608} width={540} height={58} fill="#EEF3F9" />
      <text
        x={800}
        y={649}
        textAnchor="middle"
        fontFamily="'Didot','Bodoni 72','Playfair Display','Times New Roman',serif"
        fontSize={38}
        letterSpacing={12}
        fill="#1A2340"
      >
        STAGE STORE
      </text>
      <rect x={522} y={664} width={556} height={8} rx={4} fill="#FFFFFF" />
      {/* первый этаж */}
      <rect x={530} y={672} width={540} height={238} fill="#D4DEEB" />
      {[575, 865].map((x) => (
        <g key={x}>
          <rect x={x - 6} y={696} width={172} height={170} fill="#F4F7FB" />
          <rect x={x} y={702} width={160} height={158} fill="url(#adv-shop)" />
          {/* полки и коробочки в витрине */}
          <rect x={x + 10} y={790} width={140} height={4} fill="#8A4A1E" opacity={0.5} />
          <rect x={x + 22} y={762} width={26} height={28} fill="#7A1626" />
          <rect x={x + 60} y={752} width={34} height={38} fill="#0F3B2E" />
          <rect x={x + 106} y={766} width={24} height={24} fill="#1A2340" />
          <rect x={x + 32} y={762} width={6} height={28} fill="#E2BC72" />
          <rect x={x + 74} y={752} width={6} height={38} fill="#E2BC72" />
          <rect x={x + 30} y={820} width={44} height={36} fill="#E9EFF7" />
          <rect x={x + 90} y={826} width={38} height={30} fill="#7A1626" />
          {/* гирлянда */}
          <path d={`M${x} 708 Q ${x + 40} 728 ${x + 80} 708 T ${x + 160} 708`} fill="none" stroke="#2C5A46" strokeWidth={6} />
          {[14, 40, 66, 94, 120, 146].map((dx, i) => (
            <circle key={dx} cx={x + dx} cy={712 + (i % 2) * 6} r={3.4} fill={["#F2C14E", "#E8505B", "#F7E7C1"][i % 3]} className="adv-tw" style={{ animationDelay: `${i * 0.5}s` }} />
          ))}
        </g>
      ))}
      {/* дверь */}
      <path d="M742 910 V752 a58 58 0 0 1 116 0 V910 Z" fill="#F4F7FB" />
      <path d="M752 910 V756 a48 48 0 0 1 96 0 V910 Z" fill="#7A1626" />
      <path d="M800 708 V910" stroke="#5E0F1C" strokeWidth={3} />
      <rect x={764} y={800} width={28} height={44} fill="none" stroke="#5E0F1C" strokeWidth={3} />
      <rect x={808} y={800} width={28} height={44} fill="none" stroke="#5E0F1C" strokeWidth={3} />
      <circle cx={800} cy={770} r={20} fill="none" stroke="#1E4A3A" strokeWidth={9} />
      <path d="M800 786 l-10 12 M800 786 l10 12" stroke="#E2BC72" strokeWidth={4} strokeLinecap="round" />
      <circle cx={800} cy={786} r={4.5} fill="#E2BC72" />
      <circle cx={790} cy={862} r={3.5} fill="#E2BC72" />
      <circle cx={810} cy={862} r={3.5} fill="#E2BC72" />

      {/* номера окошек */}
      {NUMBERED.map(({ win, n }) => (
        <g key={n} className="adv-num">
          <circle cx={win.x + win.w / 2} cy={win.y + win.h * 0.72} r={12} fill="#13234C" opacity={0.82} />
          <text
            x={win.x + win.w / 2}
            y={win.y + win.h * 0.72 + 4.6}
            textAnchor="middle"
            fontSize={13}
            fontFamily="'Didot','Bodoni 72','Times New Roman',serif"
            fill="#F3DFAE"
          >
            {n}
          </text>
        </g>
      ))}

      {/* снег на земле */}
      <path d="M-220 900 Q -20 884 200 896 Q 420 912 600 898 T 800 896 T 1180 900 T 1620 888 T 1820 896 V1000 H-220 Z" fill="url(#adv-snow)" />
      <path d="M-220 950 Q 20 932 260 944 T 560 948 T 1100 944 T 1620 936 T 1820 944 V1000 H-220 Z" fill="#FFFFFF" />

      <Tree x={705} y={922} s={0.95} />
      <Tree x={895} y={922} s={0.95} />
      <Tree x={130} y={940} s={1.15} />
      <Tree x={1475} y={936} s={1.2} />
      <Gift x={420} y={870} w={130} h={92} box="#1A2C5C" ribbon="#9A1E31" />
      <Gift x={1060} y={892} w={92} h={70} box="#E2BC72" ribbon="#7A1626" />
      <Gift x={1170} y={910} w={64} h={52} box="#F4F7FB" ribbon="#1E4A3A" />

      <style>{`
        .adv-tw{animation:adv-tw 3.2s ease-in-out infinite}
        .adv-star{animation:adv-star 4s ease-in-out infinite}
        @keyframes adv-tw{0%,100%{opacity:1}50%{opacity:.62}}
        @keyframes adv-star{0%,100%{opacity:.85}50%{opacity:.25}}
        @media (prefers-reduced-motion: reduce){.adv-tw,.adv-star{animation:none}}
      `}</style>
    </svg>
  );
}
