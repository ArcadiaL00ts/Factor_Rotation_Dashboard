// Read-only helpers that turn the model into what a panel shows on a given session.
import { fmtZ, ordinal } from "./format";
import { macroAt, type FactorSeries, type Model } from "./model";
import { missingReason, SIGNAL_NEEDS } from "./signals";
import { isNum } from "./stats";
import type { Group } from "./universe";

/** Session an academic row actually reads: its own last date if the dashboard date is past it. */
export const sessionFor = (f: FactorSeries, t: number) => (f.def.group === "Academic" ? Math.min(t, f.last) : t);
/** True when the row has no data for this session (before its start, or academic past its file). */
export const outOfRange = (f: FactorSeries, t: number) => f.first < 0 || t < f.first || (f.def.group === "Academic" && t > f.last);

export const at = (f: FactorSeries, arr: number[], t: number) => (outOfRange(f, t) ? NaN : arr[t]);

export type SignalCol = "mom" | "trend" | "cheap" | "vol";
const SIG_ARR = { mom: "zMom", trend: "zTrend", cheap: "zCheap", vol: "vol" } as const;

export function signalAt(f: FactorSeries, col: SignalCol, t: number) {
  return at(f, f.sig[SIG_ARR[col]], t);
}

/** Why a value is "n/a" for this factor on this session. */
export function naReason(m: Model, f: FactorSeries, key: keyof typeof SIGNAL_NEEDS | "tilt", t: number): string {
  if (f.def.group === "Academic" && t > f.last) return `Ken French data ends ${m.dates[f.last]}; this date is past it`;
  if (f.first < 0 || t < f.first) return `${f.def.short} has no data before ${f.first >= 0 ? m.dates[f.first] : "n/a"} (both legs need a year of history first)`;
  if (key === "tilt") return "Tilt needs at least one of momentum, trend or cheapness";
  return missingReason(key, t - f.first, f.def.long + (f.def.short_ ? ` vs ${f.def.short_}` : ""));
}

/** Residual return of the factor index between sessions a and b. */
export function idxReturn(f: FactorSeries, a: number, b: number) {
  const x0 = f.index[a], x1 = f.index[b];
  return isNum(x0) && isNum(x1) && x0 > 0 ? x1 / x0 - 1 : NaN;
}

export type Period = "1M" | "QTD" | "YTD" | "1Y";
export const PERIODS: Period[] = ["1M", "QTD", "YTD", "1Y"];
export const PERIOD_LABEL: Record<Period, string> = { "1M": "1 month", QTD: "Quarter to date", YTD: "Year to date", "1Y": "1 year" };

/** Base session for a period ending at t: the last session before the period starts. */
export function periodBase(dates: string[], t: number, p: Period): number {
  if (p === "1M") return t - 21;
  if (p === "1Y") return t - 252;
  const d = dates[t];
  const y = d.slice(0, 4), mo = +d.slice(5, 7);
  const start = p === "YTD" ? `${y}-01-01` : `${y}-${String(Math.floor((mo - 1) / 3) * 3 + 1).padStart(2, "0")}-01`;
  let k = t;
  while (k > 0 && dates[k] >= start) k--;
  return k;
}

export function periodReturn(m: Model, f: FactorSeries, t: number, p: Period) {
  const s = sessionFor(f, t);
  if (outOfRange(f, s)) return NaN;
  const b = periodBase(m.dates, s, p);
  return b < f.first ? NaN : idxReturn(f, b, s);
}

export function factorsIn(m: Model, group: Group | "All") {
  return m.factors.filter((f) => group === "All" || f.def.group === group);
}

export const smoothAt = (f: FactorSeries, t: number) => at(f, f.smooth, sessionFor(f, t));
export const changeAt = (f: FactorSeries, t: number, lag: number) => {
  const s = sessionFor(f, t);
  return at(f, f.smooth, s) - (s - lag >= f.first ? f.smooth[s - lag] : NaN);
};

/** Percentile (0..100) of a value within the trailing 3 years of a FRED series, as of a date. */
export function macroStats(m: Model["macro"][number], iso: string) {
  const i = macroAt(m, iso);
  if (i < 0) return null;
  const d0 = new Date(Date.parse(m.d[i]) - 3 * 365.25 * 864e5).toISOString().slice(0, 10);
  const m1 = new Date(Date.parse(m.d[i]) - 30.4 * 864e5).toISOString().slice(0, 10);
  let below = 0, k = 0;
  for (let j = i; j >= 0 && m.d[j] >= d0; j--) { k++; if (m.v[j] <= m.v[i]) below++; }
  const j1 = macroAt(m, m1);
  const y0 = new Date(Date.parse(m.d[i]) - 365.25 * 864e5).toISOString().slice(0, 10);
  let s = i;
  while (s > 0 && m.d[s - 1] >= y0) s--;
  return {
    i, date: m.d[i], value: m.v[i],
    chg1m: j1 >= 0 ? m.v[i] - m.v[j1] : NaN,
    pct3y: k >= 20 ? (below / k) * 100 : NaN,
    spark: m.v.slice(s, i + 1),
  };
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const nameOf = (f: FactorSeries, first: boolean) => (first ? f.def.name : lower(f.def.name));

/** The plain-language read at the top of the page. Uses smoothed tilts so it does not flip daily. */
export function summarize(m: Model, t: number): string[] {
  const style = m.factors.filter((f) => f.def.group === "Style" && isNum(smoothAt(f, t)));
  if (!style.length) return ["Not enough history on this date for a read on the style factors."];
  const ranked = [...style].sort((a, b) => smoothAt(b, t) - smoothAt(a, t));
  const lead = ranked.filter((f) => smoothAt(f, t) > 0.25).slice(0, 2);
  const out: string[] = [];

  if (lead.length === 2) out.push(`${nameOf(lead[0], true)} and ${nameOf(lead[1], false)} lead on a risk-weighted basis.`);
  else if (lead.length === 1) out.push(`${nameOf(lead[0], true)} leads on a risk-weighted basis; no other style factor has a clear positive tilt.`);
  else out.push("No style factor has a clear positive tilt; signals are mixed.");

  const lag = ranked.at(-1)!;
  if (smoothAt(lag, t) < -0.25) out[0] = out[0].replace(/\.$/, `, while ${lower(lag.def.name)} is the weakest (${fmtZ(smoothAt(lag, t))}).`);

  const cheap = [...style].filter((f) => isNum(signalAt(f, "cheap", t))).sort((a, b) => signalAt(b, "cheap", t) - signalAt(a, "cheap", t))[0];
  if (cheap && signalAt(cheap, "cheap", t) > 0.75) {
    const tr = signalAt(cheap, "trend", t);
    const how = signalAt(cheap, "cheap", t) > 1.5 ? "unusually cheap" : "on the cheap side";
    out.push(`${nameOf(cheap, true)} looks ${how} versus its 5-year path${isNum(tr) ? (tr < 0 ? ", but its trend is still negative" : ", and its trend is positive") : ""}.`);
  } else {
    out.push("No style factor looks especially cheap versus its 5-year path.");
  }

  const mover = [...style].filter((f) => isNum(changeAt(f, t, 21))).sort((a, b) => Math.abs(changeAt(b, t, 21)) - Math.abs(changeAt(a, t, 21)))[0];
  if (mover && Math.abs(changeAt(mover, t, 21)) > 0.5) {
    const c = changeAt(mover, t, 21);
    out.push(`Biggest shift this month: ${lower(mover.def.name)} ${c > 0 ? "strengthened" : "weakened"} by ${fmtZ(Math.abs(c)).replace("+", "")}.`);
  }

  const hy = m.macro.find((s) => s.id === "BAMLH0A0HYM2");
  const st = hy ? macroStats(hy, m.dates[t]) : null;
  if (st && isNum(st.pct3y)) {
    const word = st.pct3y < 33 ? "calm" : st.pct3y > 67 ? "wide" : "middling";
    out.push(`Credit spreads are ${word} (${ordinal(st.pct3y)} percentile of the last 3 years).`);
  }
  return out;
}
