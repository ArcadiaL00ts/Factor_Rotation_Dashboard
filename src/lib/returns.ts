// Factor return series: spread return, rolling beta to the market, residual, cumulative index.
import { isNum, nanArray } from "./stats";

export const BETA_WINDOW = 252;

/** Fill holes inside a price series with the last close (a hole becomes a 0% day). */
export function forwardFill(c: number[]): number[] {
  const out = c.slice();
  let last = NaN;
  for (let i = 0; i < out.length; i++) {
    if (isNum(out[i])) last = out[i];
    else if (isNum(last)) out[i] = last;
  }
  return out;
}

export function pctReturns(c: number[]): number[] {
  return c.map((x, i) => (i === 0 || !isNum(x) || !isNum(c[i - 1]) || c[i - 1] === 0 ? NaN : x / c[i - 1] - 1));
}

/**
 * OLS beta of s on m over the trailing n sessions ending at t-1 (never uses day t itself).
 * Needs n finite pairs, so the first n sessions of every series are warm-up.
 */
export function rollingBeta(s: number[], m: number[], n = BETA_WINDOW): number[] {
  const out = nanArray(s.length);
  let sx = 0, sy = 0, sxx = 0, sxy = 0, k = 0;
  const ok = (i: number) => isNum(s[i]) && isNum(m[i]);
  for (let t = 0; t < s.length; t++) {
    // window is [t-n, t-1]
    if (k >= n) {
      const den = k * sxx - sx * sx;
      if (den > 1e-18) out[t] = (k * sxy - sx * sy) / den;
    }
    if (ok(t)) { sx += m[t]; sy += s[t]; sxx += m[t] * m[t]; sxy += m[t] * s[t]; k++; }
    const o = t - n;
    if (o >= 0 && ok(o)) { sx -= m[o]; sy -= s[o]; sxx -= m[o] * m[o]; sxy -= m[o] * s[o]; k--; }
  }
  return out;
}

export type FactorReturns = { s: number[]; beta: number[]; e: number[]; index: number[]; first: number };

/**
 * s: daily spread return (long minus short), m: market return.
 * betaAdjust false keeps s as is (still applies the same warm-up so every series starts alike).
 */
export function factorReturns(s: number[], m: number[], betaAdjust: boolean): FactorReturns {
  const beta = rollingBeta(s, m);
  const e = s.map((x, t) => (isNum(x) && isNum(beta[t]) && isNum(m[t]) ? x - (betaAdjust ? beta[t] * m[t] : 0) : NaN));
  const index = nanArray(s.length);
  let level = NaN, first = -1;
  for (let t = 0; t < e.length; t++) {
    if (!isNum(level)) {
      if (isNum(e[t])) { level = 100; first = t; index[t] = level; }
      continue;
    }
    if (isNum(e[t])) level *= 1 + e[t];
    index[t] = level;
  }
  return { s, beta, e, index, first };
}
