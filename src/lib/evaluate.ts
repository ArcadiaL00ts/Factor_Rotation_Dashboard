// Does the signal work? Month-end hit rates, tercile returns, and ETF vs academic proxy checks.
import { correlation, isNum } from "./stats";

/** Indices of the last session of each calendar month. The final month counts only once it has ended. */
export function monthEnds(dates: string[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < dates.length - 1; i++) if (dates[i].slice(0, 7) !== dates[i + 1].slice(0, 7)) out.push(i);
  return out;
}

/** Compounded return of e over sessions (a, b]. NaN if any value is missing. */
export function periodReturn(e: number[], a: number, b: number): number {
  let g = 1;
  for (let t = a + 1; t <= b; t++) {
    if (!isNum(e[t])) return NaN;
    g *= 1 + e[t];
  }
  return g - 1;
}

export type HitRate = { n: number; hits: number; rate: number; avgWhenPos: number; avgWhenNeg: number };

/**
 * At each month-end, the sign of the smoothed tilt is the call; the factor's next-month
 * residual return is the outcome. A hit is a matching sign. 50% means no skill.
 */
export function hitRate(signal: number[], e: number[], ends: number[]): HitRate {
  let n = 0, hits = 0, sp = 0, np = 0, sn = 0, nn = 0;
  for (let k = 0; k < ends.length - 1; k++) {
    const s = signal[ends[k]];
    const r = periodReturn(e, ends[k], ends[k + 1]);
    if (!isNum(s) || !isNum(r) || s === 0) continue;
    n++;
    if (Math.sign(s) === Math.sign(r)) hits++;
    if (s > 0) { sp += r; np++; } else { sn += r; nn++; }
  }
  return { n, hits, rate: n ? hits / n : NaN, avgWhenPos: np ? sp / np : NaN, avgWhenNeg: nn ? sn / nn : NaN };
}

export function pooledHitRate(rates: HitRate[]): HitRate {
  const n = rates.reduce((a, r) => a + r.n, 0), hits = rates.reduce((a, r) => a + r.hits, 0);
  return { n, hits, rate: n ? hits / n : NaN, avgWhenPos: NaN, avgWhenNeg: NaN };
}

export type Terciles = { top: number; mid: number; bottom: number; months: number };

/**
 * At each month-end, rank the factors with a signal into thirds by smoothed tilt and record
 * each third's average next-month residual return. Reported as the average across months.
 */
export function tercileReturns(set: { signal: number[]; e: number[] }[], ends: number[]): Terciles {
  const acc = { top: 0, mid: 0, bottom: 0 };
  let months = 0;
  for (let k = 0; k < ends.length - 1; k++) {
    const rows = set
      .map((f) => ({ s: f.signal[ends[k]], r: periodReturn(f.e, ends[k], ends[k + 1]) }))
      .filter((x) => isNum(x.s) && isNum(x.r))
      .sort((a, b) => b.s - a.s);
    if (rows.length < 3) continue;
    const third = Math.floor(rows.length / 3);
    const avg = (xs: typeof rows) => xs.reduce((a, x) => a + x.r, 0) / xs.length;
    acc.top += avg(rows.slice(0, third));
    acc.bottom += avg(rows.slice(rows.length - third));
    acc.mid += avg(rows.slice(third, rows.length - third));
    months++;
  }
  return months
    ? { top: acc.top / months, mid: acc.mid / months, bottom: acc.bottom / months, months }
    : { top: NaN, mid: NaN, bottom: NaN, months: 0 };
}

/** Week key: the Monday (UTC) of the week containing an ISO date. */
export function weekKey(iso: string): string {
  const d = new Date(iso + "T00:00:00Z");
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - back * 864e5).toISOString().slice(0, 10);
}

/** Compound daily returns into weeks. Weeks with a missing day are dropped. */
export function weekly(dates: string[], e: number[]): Map<string, number> {
  const out = new Map<string, number>();
  const bad = new Set<string>();
  dates.forEach((d, i) => {
    const w = weekKey(d);
    if (!isNum(e[i])) { bad.add(w); return; }
    out.set(w, (out.get(w) ?? 1) * (1 + e[i]));
  });
  for (const w of bad) out.delete(w);
  for (const [w, g] of out) out.set(w, g - 1);
  return out;
}

/** Correlation of weekly residual returns over the weeks both series have. */
export function proxyCorrelation(a: Map<string, number>, b: Map<string, number>, sign: 1 | -1 = 1) {
  const keys = [...a.keys()].filter((k) => b.has(k)).sort();
  const res = correlation(keys.map((k) => a.get(k)!), keys.map((k) => sign * b.get(k)!));
  return { ...res, from: keys[0] ?? null, to: keys.at(-1) ?? null };
}
