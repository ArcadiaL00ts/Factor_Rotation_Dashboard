// Rolling-window primitives. Arrays are aligned by session; NaN marks "no value".
// Every window is trailing (ends at t, inclusive) so no value ever uses data after its own date.
// Running sums keep each function O(n) even for 5-year windows on 60 years of data.

export const nanArray = (n: number) => new Array<number>(n).fill(NaN);
export const isNum = (x: number) => Number.isFinite(x);
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Rolling mean and population standard deviation over finite values in [t-n+1, t]. */
export function rollingMeanStd(xs: number[], n: number, minCount = n) {
  const mean = nanArray(xs.length), sd = nanArray(xs.length);
  let s = 0, s2 = 0, k = 0;
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    if (isNum(x)) { s += x; s2 += x * x; k++; }
    if (i >= n) {
      const o = xs[i - n];
      if (isNum(o)) { s -= o; s2 -= o * o; k--; }
    }
    if (k >= minCount && k > 1) {
      const m = s / k;
      mean[i] = m;
      sd[i] = Math.sqrt(Math.max(s2 / k - m * m, 0));
    }
  }
  return { mean, sd };
}

export function sma(xs: number[], n: number, minCount = n): number[] {
  const out = nanArray(xs.length);
  let s = 0, k = 0;
  for (let i = 0; i < xs.length; i++) {
    if (isNum(xs[i])) { s += xs[i]; k++; }
    if (i >= n && isNum(xs[i - n])) { s -= xs[i - n]; k--; }
    if (k >= minCount) out[i] = s / k;
  }
  return out;
}

/** Sum over [t-from, t-to] inclusive (from > to >= 0), requiring every value to be finite. */
export function laggedSum(xs: number[], from: number, to: number): number[] {
  const out = nanArray(xs.length);
  const pre = new Array<number>(xs.length + 1);
  const bad = new Array<number>(xs.length + 1);
  pre[0] = 0; bad[0] = 0;
  for (let i = 0; i < xs.length; i++) {
    const ok = isNum(xs[i]);
    pre[i + 1] = pre[i] + (ok ? xs[i] : 0);
    bad[i + 1] = bad[i] + (ok ? 0 : 1);
  }
  for (let t = from; t < xs.length; t++) {
    const a = t - from, b = t - to; // inclusive range [a, b]
    if (bad[b + 1] - bad[a] === 0) out[t] = pre[b + 1] - pre[a];
  }
  return out;
}

/** Trailing z-score of xs[t] against [t-n+1, t], capped at +/-cap. */
export function rollingZ(xs: number[], n: number, minCount: number, cap = 3): number[] {
  const { mean, sd } = rollingMeanStd(xs, n, minCount);
  return xs.map((x, i) => {
    if (!isNum(x) || !isNum(mean[i]) || !(sd[i] > 1e-12)) return NaN;
    return clamp((x - mean[i]) / sd[i], -cap, cap);
  });
}

/** Rolling sample skewness (adjusted Fisher-Pearson) over finite values in the window. */
export function rollingSkew(xs: number[], n: number, minCount = n): number[] {
  const out = nanArray(xs.length);
  let s1 = 0, s2 = 0, s3 = 0, k = 0;
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    if (isNum(x)) { s1 += x; s2 += x * x; s3 += x * x * x; k++; }
    if (i >= n) {
      const o = xs[i - n];
      if (isNum(o)) { s1 -= o; s2 -= o * o; s3 -= o * o * o; k--; }
    }
    if (k >= minCount && k > 2) {
      const m = s1 / k;
      const m2 = s2 / k - m * m;
      const m3 = s3 / k - 3 * m * (s2 / k) + 2 * m * m * m;
      if (m2 > 1e-18) out[i] = (Math.sqrt(k * (k - 1)) / (k - 2)) * (m3 / Math.pow(m2, 1.5));
    }
  }
  return out;
}

export function median(xs: number[]): number {
  const v = xs.filter(isNum).sort((a, b) => a - b);
  if (!v.length) return NaN;
  const h = v.length >> 1;
  return v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2;
}

export function correlation(a: number[], b: number[]): { r: number; n: number } {
  let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, n = 0;
  for (let i = 0; i < a.length; i++) {
    if (!isNum(a[i]) || !isNum(b[i])) continue;
    sa += a[i]; sb += b[i]; saa += a[i] * a[i]; sbb += b[i] * b[i]; sab += a[i] * b[i]; n++;
  }
  if (n < 3) return { r: NaN, n };
  const cov = sab / n - (sa / n) * (sb / n);
  const va = saa / n - (sa / n) ** 2, vb = sbb / n - (sb / n) ** 2;
  return { r: va > 0 && vb > 0 ? cov / Math.sqrt(va * vb) : NaN, n };
}
