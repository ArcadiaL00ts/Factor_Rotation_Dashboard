// Volume indicators, ported from the Sector Rotation Monitor. Framed as participation, not direction.
import { LIQUIDITY_MIN } from "./universe";
import { clamp, isNum, nanArray, sma } from "./stats";

/** Wilder RSI. Works on price or volume. Expects a contiguous series after its first value. */
export function rsi(xs: number[], n = 14): number[] {
  const out = nanArray(xs.length);
  const start = xs.findIndex(isNum);
  if (start < 0 || xs.length - start <= n) return out;
  let gain = 0, loss = 0;
  for (let i = start + 1; i <= start + n; i++) {
    const d = xs[i] - xs[i - 1];
    if (d > 0) gain += d; else loss -= d;
  }
  gain /= n; loss /= n;
  const val = (g: number, l: number) => (l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l));
  out[start + n] = val(gain, loss);
  for (let i = start + n + 1; i < xs.length; i++) {
    const d = xs[i] - xs[i - 1];
    if (!isNum(d)) { out[i] = out[i - 1]; continue; }
    gain = (gain * (n - 1) + Math.max(d, 0)) / n;
    loss = (loss * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = val(gain, loss);
  }
  return out;
}

/** Relative volume: today's volume over the average of the prior n sessions. */
export function rvol(v: number[], n = 20): number[] {
  const prior = sma(v, n);
  return v.map((x, i) => (i > 0 && isNum(x) && prior[i - 1] > 0 ? x / prior[i - 1] : NaN));
}

/** Volume on up closes divided by volume on down closes, over a rolling window. */
export function upDownVolRatio(c: number[], v: number[], n = 20): number[] {
  const out = nanArray(c.length);
  for (let i = n; i < c.length; i++) {
    let up = 0, dn = 0, ok = true;
    for (let j = i - n + 1; j <= i; j++) {
      if (!isNum(c[j]) || !isNum(c[j - 1]) || !isNum(v[j])) { ok = false; break; }
      if (c[j] > c[j - 1]) up += v[j];
      else if (c[j] < c[j - 1]) dn += v[j];
    }
    if (ok) out[i] = dn === 0 ? (up > 0 ? 3 : 1) : up / dn;
  }
  return out;
}

/** Percentile rank of the latest value within a trailing window (0..100). */
export function rollingPercentile(xs: number[], n = 120): number[] {
  const out = nanArray(xs.length);
  for (let i = 0; i < xs.length; i++) {
    if (!isNum(xs[i])) continue;
    let below = 0, k = 0;
    for (let j = Math.max(0, i - n + 1); j <= i; j++) {
      if (!isNum(xs[j])) continue;
      k++;
      if (xs[j] <= xs[i]) below++;
    }
    if (k >= 20) out[i] = (below / k) * 100;
  }
  return out;
}

/** Flow Score weights, same as the sector dashboard. Read by the score and the Methodology tab. */
export const FLOW_WEIGHTS = { volRsi: 0.35, rvol: 0.33, upDown: 0.17, rsMom: 0.15 } as const;

/** Maps the up/down volume ratio to 0..100 (1 = 50, 2 = 90, 0.5 = 10). */
export const udToScore = (ratio: number) => clamp(50 + Math.log2(ratio) * 40, 0, 100);
/** Maps RS-Momentum to 0..100 (100 = 50, +2 SD = 100, -2 SD = 0). */
export const momToScore = (rsMom: number) => clamp(50 + (rsMom - 100) * 25, 0, 100);

/** Composite Flow Score 0..100. Higher means heavier, more one-sided participation. */
export function flowScore(rvolPct: number, volRsi: number, udRatio: number, rsMom: number): number {
  if (![rvolPct, volRsi, udRatio, rsMom].every(isNum)) return NaN;
  const w = FLOW_WEIGHTS;
  return clamp(w.rvol * rvolPct + w.volRsi * volRsi + w.upDown * udToScore(udRatio) + w.rsMom * momToScore(rsMom), 0, 100);
}

/** Liquidity gate: only ETFs trading at least $50M a day (60-session average) get volume signals. */
export const isLiquid = (avgDollar60: number) => isNum(avgDollar60) && avgDollar60 >= LIQUIDITY_MIN;
