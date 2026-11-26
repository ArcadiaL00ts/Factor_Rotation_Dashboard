import { interpolateLab } from "d3-interpolate";

// Diverging scale for z-scores and tilt: orange (disfavored) <- neutral gray at 0 -> blue (favored).
// Symmetric around 0 and capped at +/-3. The two poles pass the colorblind checks as a pair.
export const DIV = { neg: "#ec7a3a", mid: "#34313f", pos: "#3a9ff0", empty: "#17161f" } as const;
const toNeg = interpolateLab(DIV.mid, DIV.neg);
const toPos = interpolateLab(DIV.mid, DIV.pos);

/** Fill for a value on a symmetric scale with the given cap. */
export function diverging(x: number, cap = 3): string {
  if (!Number.isFinite(x)) return DIV.empty;
  const a = Math.min(1, Math.abs(x) / cap);
  return x >= 0 ? toPos(a) : toNeg(a);
}

/** Text ink that stays readable on top of a diverging fill. */
export const inkOn = (x: number, cap = 3) => (Number.isFinite(x) && Math.abs(x) / cap > 0.62 ? "#0b0a10" : "#ecebf2");

export const DIVERGING_STOPS = [DIV.neg, DIV.mid, DIV.pos];

export function withAlpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Fixed tints used by panel emblems (identity only, never data). */
export const TINT = {
  pulse: "#b494ff",
  board: "#3a9ff0",
  score: "#1aa89a",
  orbit: "#d65aa0",
  flow: "#e8792b",
  macro: "#b8921a",
} as const;

/** Neutral steps for the non-highlighted periods in the Scorecard (identity stays with the factor color). */
export const PERIOD_INK = ["#8c8a9e", "#6f6d82", "#55536a"] as const;

export const QUAD_COLORS = {
  Leading: "#3a9ff0",
  Weakening: "#b8921a",
  Lagging: "#ec7a3a",
  Improving: "#9b7cf2",
} as const;
