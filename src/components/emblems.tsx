import { motion } from "motion/react";
import { FACTORS } from "../lib/universe";

/* Hand-built panel emblems. Each plays one short animation when its panel is hovered
   (`active`) and settles back. Nothing loops. */

export type EmblemProps = { active: boolean; color: string; size?: number };

const svgProps = (size: number) => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none", "aria-hidden": true as const, className: "overflow-visible",
});

/* ---------- Factor Pulse: a prism shard with one ray leaving it ---------- */
export function Shard({ active, color, size = 20 }: EmblemProps) {
  return (
    <svg {...svgProps(size)}>
      <motion.path d="M9 3l8 9-8 9-3-9z" fill={color} fillOpacity={0.25} stroke={color} strokeWidth={1.5} strokeLinejoin="round"
        style={{ originX: 0.5, originY: 0.5 }} initial={false}
        animate={{ rotate: active ? [0, -12, 4, 0] : 0 }} transition={{ duration: active ? 0.7 : 0.2 }} />
      <path d="M9 3l-3 9h11" stroke={color} strokeOpacity={0.6} strokeWidth={1} />
      <motion.path d="M17 12h5" stroke={color} strokeWidth={1.8} strokeLinecap="round" initial={false}
        animate={{ pathLength: active ? [0, 1] : 1, opacity: active ? [0.2, 1] : 1 }} transition={{ duration: active ? 0.45 : 0, delay: active ? 0.25 : 0 }} />
    </svg>
  );
}

/* ---------- Signal Board: a tile grid whose diagonal lights up in turn ---------- */
const TILE = 5.4, GAP = 1.6, ORIGIN = (24 - (3 * TILE + 2 * GAP)) / 2;
const TILE_OP = [[0.9, 0.35, 0.55], [0.45, 0.8, 0.3], [0.6, 0.3, 0.95]];

export function Tiles({ active, color, size = 20 }: EmblemProps) {
  return (
    <svg {...svgProps(size)}>
      {TILE_OP.flatMap((row, r) => row.map((base, c) => (
        <motion.rect key={`${r}${c}`} x={ORIGIN + c * (TILE + GAP)} y={ORIGIN + r * (TILE + GAP)}
          width={TILE} height={TILE} rx={1.2} fill={color} initial={false}
          animate={{ opacity: active ? [base, r === c ? 1 : 0.15, base] : base }}
          transition={{ duration: active ? 0.7 : 0.2, delay: active ? (r + c) * 0.06 : 0 }} />
      )))}
    </svg>
  );
}

/* ---------- Factor Scorecard: horizontal bars that re-extend ---------- */
const BARS = [{ y: 4, w: 16 }, { y: 10, w: 11 }, { y: 16, w: 6 }];
export function Bars({ active, color, size = 20 }: EmblemProps) {
  return (
    <svg {...svgProps(size)}>
      <path d="M4 2.5v19" stroke={color} strokeOpacity={0.5} strokeWidth={1.2} />
      {BARS.map((b, i) => (
        <motion.rect key={i} x={4} y={b.y} height={4} rx={1.2} fill={color} opacity={1 - i * 0.25} initial={false}
          animate={{ width: active ? [2, b.w + 2, b.w] : b.w }}
          transition={{ duration: active ? 0.55 : 0.2, delay: active ? i * 0.1 : 0, ease: "easeOut" }} />
      ))}
    </svg>
  );
}

/* ---------- Factor Orbit: a point circling a centre once ---------- */
const orbitPt = (a: number) => ({ cx: 12 + 8.5 * Math.cos(a), cy: 12 + 8.5 * Math.sin(a) });
const LAP = Array.from({ length: 33 }, (_, i) => orbitPt(-0.6 + (2 * Math.PI * i) / 32));
export function OrbitMark({ active, color, size = 20 }: EmblemProps) {
  const park = orbitPt(-0.6);
  return (
    <svg {...svgProps(size)}>
      <circle cx={12} cy={12} r={8.5} stroke={color} strokeOpacity={0.4} strokeWidth={1.2} strokeDasharray="2 2.4" />
      <path d="M12 3v18M3 12h18" stroke={color} strokeOpacity={0.25} strokeWidth={1} />
      <motion.circle r={2.4} fill={color} initial={false}
        animate={active ? { cx: LAP.map((p) => p.cx), cy: LAP.map((p) => p.cy) } : { cx: park.cx, cy: park.cy }}
        transition={active ? { duration: 1.1, ease: [0.45, 0, 0.25, 1] } : { duration: 0 }} />
      <circle cx={12} cy={12} r={1.6} fill={color} opacity={0.7} />
    </svg>
  );
}

/* ---------- Flow Lens: a pulse wave that redraws ---------- */
export function Wave({ active, color, size = 20 }: EmblemProps) {
  return (
    <svg {...svgProps(size)}>
      <path d="M2 18h20" stroke={color} strokeOpacity={0.3} strokeWidth={1} />
      <motion.path d="M2 13h4l2.5-6 4 11 3-8 2 3H22" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round"
        initial={false} animate={{ pathLength: active ? [0, 1] : 1 }} transition={{ duration: active ? 0.7 : 0, ease: "easeInOut" }} />
    </svg>
  );
}

/* ---------- Macro Backdrop: a gauge needle that swings and settles ---------- */
export function Dial({ active, color, size = 20 }: EmblemProps) {
  return (
    <svg {...svgProps(size)}>
      <path d="M3.5 17a8.5 8.5 0 0 1 17 0" stroke={color} strokeOpacity={0.45} strokeWidth={1.6} strokeLinecap="round" />
      {[-60, -20, 20, 60].map((a) => {
        const r = (a - 90) * (Math.PI / 180);
        return <path key={a} d={`M${12 + 6 * Math.cos(r)} ${17 + 6 * Math.sin(r)}L${12 + 7.8 * Math.cos(r)} ${17 + 7.8 * Math.sin(r)}`} stroke={color} strokeOpacity={0.6} strokeWidth={1.2} />;
      })}
      <motion.g style={{ originX: "12px", originY: "17px" }} initial={false}
        animate={{ rotate: active ? [25, -50, 35, 10] : 25 }} transition={{ duration: active ? 0.9 : 0.25, ease: "easeInOut" }}>
        <path d="M12 17V9.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      </motion.g>
      <circle cx={12} cy={17} r={1.8} fill={color} />
    </svg>
  );
}

export const EMBLEMS = { shard: Shard, tiles: Tiles, bars: Bars, orbit: OrbitMark, wave: Wave, dial: Dial } as const;
export type EmblemName = keyof typeof EMBLEMS;

/* ---------- brand mark: a prism splitting one beam (the market) into factor-colored rays ---------- */
const RAYS = FACTORS.filter((f) => f.group === "Style").map((f) => f.color);
export function BrandMark({ active, size = 40 }: { active: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="overflow-visible">
      <path d="M1 22.5h13" stroke="var(--color-ink)" strokeWidth={2} strokeLinecap="round" />
      {RAYS.map((c, i) => {
        const a = (-28 + (56 * i) / (RAYS.length - 1)) * (Math.PI / 180);
        const x0 = 25, y0 = 21 + i * 0.25;
        return (
          <motion.path key={c} d={`M${x0} ${y0}L${x0 + 15 * Math.cos(a)} ${y0 + 15 * Math.sin(a)}`} stroke={c} strokeWidth={1.7}
            strokeLinecap="round" initial={false}
            animate={{ pathLength: active ? [0, 1] : 1, opacity: 1 }}
            transition={{ duration: active ? 0.5 : 0, delay: active ? 0.15 + i * 0.035 : 0, ease: "easeOut" }} />
        );
      })}
      <motion.path d="M19 6l9 26H10z" fill="var(--color-surface)" fillOpacity={0.9} stroke="var(--color-ink)" strokeWidth={1.8}
        strokeLinejoin="round" style={{ originX: "19px", originY: "22px" }} initial={false}
        animate={{ rotate: active ? [0, -6, 2, 0] : 0 }} transition={{ duration: active ? 0.8 : 0.2 }} />
      <path d="M19 6l-3.2 26" stroke="var(--color-ink)" strokeOpacity={0.25} strokeWidth={1} />
    </svg>
  );
}
