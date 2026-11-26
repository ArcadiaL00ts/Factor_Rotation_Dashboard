// Relative rotation coordinates, ported from the Sector Rotation Monitor.
// Input here is a factor index, which is already relative to its short leg.
import { isNum, nanArray, rollingZ } from "./stats";

export function ema(xs: number[], n: number): number[] {
  const out = nanArray(xs.length);
  const k = 2 / (n + 1);
  const start = xs.findIndex(isNum);
  if (start < 0) return out;
  let prev = NaN;
  for (let i = start + n - 1; i < xs.length; i++) {
    if (!isNum(xs[i])) { out[i] = prev; continue; }
    if (!isNum(prev)) {
      let s = 0, c = 0;
      for (let j = i - n + 1; j <= i; j++) if (isNum(xs[j])) { s += xs[j]; c++; }
      prev = s / c;
    } else {
      prev = xs[i] * k + prev * (1 - k);
    }
    out[i] = prev;
  }
  return out;
}

/**
 * RS-Ratio: smoothed index vs its slower trend, z-scored over a trailing window, centred on 100.
 * RS-Momentum: rate of change of RS-Ratio, z-scored the same way, centred on 100.
 */
export function rotation(index: number[], smooth = 10, window = 52, mom = 5) {
  const fast = ema(index, smooth);
  const slow = ema(index, smooth * 3);
  const rel = fast.map((x, i) => (isNum(x) && isNum(slow[i]) ? (x / slow[i] - 1) * 100 : NaN));
  const ratio = rollingZ(rel, window, Math.ceil(window * 0.8), 99).map((z) => 100 + z);
  const roc = ratio.map((x, i) => (i < mom ? NaN : x - ratio[i - mom]));
  const momentum = rollingZ(roc, window, Math.ceil(window * 0.8), 99).map((z) => 100 + z);
  return { ratio, momentum };
}

export type Quadrant = "Leading" | "Weakening" | "Lagging" | "Improving";
export function quadrant(ratio: number, momentum: number): Quadrant | null {
  if (!isNum(ratio) || !isNum(momentum)) return null;
  if (ratio >= 100) return momentum >= 100 ? "Leading" : "Weakening";
  return momentum >= 100 ? "Improving" : "Lagging";
}
