// Signals per factor: momentum, trend, cheapness, volatility, skew; then composite and tilt.
// All z-scores use trailing windows only and are capped at +/-3.
import { clamp, isNum, laggedSum, median, nanArray, rollingMeanStd, rollingSkew, rollingZ, sma } from "./stats";

/** Composite weights. Single source of truth: the engine and the Methodology tab both read this. */
export const SIGNAL_WEIGHTS = { mom: 0.4, trend: 0.3, cheap: 0.3 } as const;
export type SignalKey = keyof typeof SIGNAL_WEIGHTS;

export const WINDOWS = {
  momFrom: 252, momTo: 21, // 12 months skipping the latest month
  z: 756, zMin: 504, // 3-year z-score window, at least 2 years of values
  cheap: 1260, // 5 years
  vol: 63, volLevel: 756, volLevelMin: 252,
  skew: 252,
  smooth: 5,
  volScaleMin: 0.5, volScaleMax: 2,
} as const;

/** Sessions of factor history each signal needs before it has a value (used for "n/a" reasons). */
export const SIGNAL_NEEDS: Record<SignalKey | "vol" | "skew", { sessions: number; label: string }> = {
  mom: { sessions: WINDOWS.momFrom + WINDOWS.zMin, label: "Momentum" },
  trend: { sessions: 252 + WINDOWS.zMin, label: "Trend" },
  cheap: { sessions: WINDOWS.cheap, label: "Cheapness" },
  vol: { sessions: WINDOWS.vol, label: "Volatility" },
  skew: { sessions: WINDOWS.skew, label: "Skew" },
};

const sign = (x: number) => (x > 0 ? 1 : x < 0 ? -1 : 0);

export type Signals = {
  momRaw: number[];
  zMom: number[];
  trendRaw: number[];
  zTrend: number[];
  zCheap: number[];
  sma50: number[];
  sma200: number[];
  vol: number[]; // annualised, decimal
  volRatio: number[]; // vol vs its own 3-year average level
  skew: number[];
  composite: number[];
};

/** e: daily residual returns, index: cumulative factor index built from e. */
export function computeSignals(e: number[], index: number[]): Signals {
  const n = e.length;
  const momRaw = laggedSum(e, WINDOWS.momFrom, WINDOWS.momTo);
  const zMom = rollingZ(momRaw, WINDOWS.z, WINDOWS.zMin);

  const sma50 = sma(index, 50), sma200 = sma(index, 200);
  const trendRaw = nanArray(n);
  for (let t = 252; t < n; t++) {
    const x = index[t];
    const parts = [x - sma50[t], x - sma200[t], x - index[t - 21], x - index[t - 63], x - index[t - 126], x - index[t - 252]];
    if (parts.every(isNum)) trendRaw[t] = parts.reduce((a, p) => a + sign(p), 0) / 6;
  }
  const zTrend = rollingZ(trendRaw, WINDOWS.z, WINDOWS.zMin);

  const logIdx = index.map((x) => (x > 0 ? Math.log(x) : NaN));
  const zCheap = rollingZ(logIdx, WINDOWS.cheap, WINDOWS.cheap).map((z) => (isNum(z) ? -z : NaN));

  const { sd } = rollingMeanStd(e, WINDOWS.vol, WINDOWS.vol);
  // rollingMeanStd gives population sd; scale to sample sd then annualise
  const vol = sd.map((s) => s * Math.sqrt(WINDOWS.vol / (WINDOWS.vol - 1)) * Math.sqrt(252));
  const volLevel = sma(vol, WINDOWS.volLevel, WINDOWS.volLevelMin);
  const volRatio = vol.map((v, i) => (isNum(v) && volLevel[i] > 0 ? v / volLevel[i] : NaN));
  const skew = rollingSkew(e, WINDOWS.skew);

  const composite = zMom.map((_, t) => compositeOf({ mom: zMom[t], trend: zTrend[t], cheap: zCheap[t] }));
  return { momRaw, zMom, trendRaw, zTrend, zCheap, sma50, sma200, vol, volRatio, skew, composite };
}

/** Weighted composite; a missing signal's weight is redistributed across the ones available. */
export function compositeOf(z: Record<SignalKey, number>): number {
  let s = 0, w = 0;
  for (const k of Object.keys(SIGNAL_WEIGHTS) as SignalKey[]) {
    if (isNum(z[k])) { s += SIGNAL_WEIGHTS[k] * z[k]; w += SIGNAL_WEIGHTS[k]; }
  }
  return w > 0 ? s / w : NaN;
}

/** Volatility scaling: typical-vol factors keep their composite, wild ones are scaled down. */
export function volScale(medianVol: number, vol: number): number {
  if (!isNum(medianVol) || !(vol > 0)) return NaN;
  return clamp(medianVol / vol, WINDOWS.volScaleMin, WINDOWS.volScaleMax);
}

/**
 * Tilt for a set of factors sharing one calendar.
 * tilt = composite * clamp(median vol across the set that day / own vol, 0.5, 2)
 */
export function computeTilts(set: { composite: number[]; vol: number[] }[]): { tilt: number[]; smooth: number[] }[] {
  if (!set.length) return [];
  const n = set[0].vol.length;
  const med = Array.from({ length: n }, (_, t) => median(set.map((f) => f.vol[t])));
  return set.map((f) => {
    const tilt = f.composite.map((c, t) => (isNum(c) ? c * volScale(med[t], f.vol[t]) : NaN));
    return { tilt, smooth: smoothTilt(tilt) };
  });
}

/** Trailing 5-session mean (at least 3 values), used for rankings so the headline does not flip-flop. */
export function smoothTilt(tilt: number[]): number[] {
  return sma(tilt, WINDOWS.smooth, 3);
}

/** "n/a" reason for a signal, e.g. "Cheapness needs 5.0 years of history; MTUM has 4.2". */
export function missingReason(key: keyof typeof SIGNAL_NEEDS, haveSessions: number, who: string): string {
  const need = SIGNAL_NEEDS[key];
  const yrs = (x: number) => (x / 252).toFixed(1);
  if (haveSessions < 0) return `${need.label}: no data yet for ${who} on this date`;
  return `${need.label} needs ${yrs(need.sessions)} years of history; ${who} has ${yrs(Math.max(0, haveSessions))}`;
}

export { nanArray };
