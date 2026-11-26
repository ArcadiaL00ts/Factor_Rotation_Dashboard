// buildModel: the three raw files in, every derived series out. Panels only read from this.
import {
  hitRate, monthEnds, pooledHitRate, proxyCorrelation, tercileReturns, weekly, type HitRate, type Terciles,
} from "./evaluate";
import { flowScore, isLiquid, rollingPercentile, rsi, rvol, upDownVolRatio } from "./flow";
import { factorReturns, forwardFill, pctReturns } from "./returns";
import { rotation } from "./rotation";
import { computeSignals, computeTilts, type Signals } from "./signals";
import { isNum, nanArray, sma } from "./stats";
import type { FredFile, FrenchFile, YahooFile } from "./types";
import { BENCHMARK, FACTORS, FRED_SERIES, type FactorDef } from "./universe";

export type FactorSeries = {
  def: FactorDef;
  /** First session (master calendar) with an index value; -1 if none. */
  first: number;
  /** Last session with an index value (academic factors stop at the file's end). */
  last: number;
  e: number[];
  index: number[];
  beta: number[];
  sig: Signals;
  tilt: number[];
  smooth: number[];
  rsRatio: number[];
  rsMom: number[];
};

export type FlowSeries = {
  ticker: string;
  factorId: string;
  close: number[];
  volume: number[];
  dollar60: number[];
  rvol: number[];
  volRsi: number[];
  udRatio: number[];
  shareDev: number[];
  flow: number[];
};

export type MacroSeries = { id: string; name: string; short: string; unit: string; why: string; d: string[]; v: number[] };

export type Evaluation = {
  etf: { id: string; hit: HitRate }[];
  french: { id: string; hit: HitRate }[];
  pooledEtf: HitRate;
  pooledFrench: HitRate;
  tercEtf: Terciles;
  tercFrench: Terciles;
  firstEtfMonth: string | null;
  firstFrenchMonth: string | null;
  proxy: { id: string; twin: string; note?: string; r: number; n: number; from: string | null; to: string | null }[];
};

export type SourceInfo = { fetchedAt: string; through: string } | null;

export type Model = {
  dates: string[];
  factors: FactorSeries[];
  byId: Record<string, FactorSeries>;
  /** Forward-filled adjusted closes per ticker on the master calendar. */
  closes: Record<string, number[]>;
  flow: FlowSeries[];
  macro: MacroSeries[];
  evaluation: Evaluation;
  sources: { yahoo: SourceInfo; french: SourceInfo; fred: SourceInfo };
};

type Built = Omit<FactorSeries, "tilt" | "smooth"> & { tilt?: number[]; smooth?: number[] };

function buildFactor(def: FactorDef, s: number[], m: number[]): Built {
  const fr = factorReturns(s, m, def.betaAdjust);
  const sig = computeSignals(fr.e, fr.index);
  const { ratio, momentum } = rotation(fr.index);
  let last = -1;
  for (let t = fr.index.length - 1; t >= 0; t--) if (isNum(fr.index[t])) { last = t; break; }
  return { def, first: fr.first, last, e: fr.e, index: fr.index, beta: fr.beta, sig, rsRatio: ratio, rsMom: momentum };
}

function withTilts(built: Built[]): FactorSeries[] {
  const tilts = computeTilts(built.map((b) => ({ composite: b.sig.composite, vol: b.sig.vol })));
  return built.map((b, k) => ({ ...b, tilt: tilts[k].tilt, smooth: tilts[k].smooth }));
}

/** Re-index a native-calendar series onto the master calendar by date. */
function remap(src: number[], srcIdx: (number | undefined)[]): number[] {
  return srcIdx.map((k) => (k == null ? NaN : src[k]));
}

export function buildModel(yahoo: YahooFile, french: FrenchFile | null, fred: FredFile | null): Model {
  const dates = yahoo.dates;
  const n = dates.length;

  // ---- prices on the master calendar ----
  const rawClose: Record<string, number[]> = {};
  const volume: Record<string, number[]> = {};
  const closes: Record<string, number[]> = {};
  for (const [t, s] of Object.entries(yahoo.series)) {
    const c = nanArray(n), v = nanArray(n);
    s.c.forEach((x, k) => { if (x != null) c[s.start + k] = x; });
    s.v.forEach((x, k) => { if (x != null) v[s.start + k] = x; });
    rawClose[t] = c;
    volume[t] = v;
    closes[t] = forwardFill(c);
  }
  const rets: Record<string, number[]> = Object.fromEntries(Object.entries(closes).map(([t, c]) => [t, pctReturns(c)]));
  const mkt = rets[BENCHMARK];

  // ---- ETF factors ----
  const etfDefs = FACTORS.filter((f) => f.group !== "Academic");
  const etf = withTilts(etfDefs.map((def) => {
    const rl = rets[def.long], rs = def.short_ ? rets[def.short_] : null;
    const s = rl.map((x, t) => (rs ? x - rs[t] : x));
    return buildFactor(def, s, mkt);
  }));

  // ---- academic factors on their own calendar, then mapped onto the master calendar ----
  let frenchNative: FactorSeries[] = [];
  let academic: FactorSeries[] = [];
  if (french) {
    const col = (c: string) => (french.factors[c] ?? []).map((x) => (x == null ? NaN : x));
    const fm = col("Mkt-RF");
    frenchNative = withTilts(FACTORS.filter((f) => f.group === "Academic").map((def) => buildFactor(def, col(def.long), fm)));
    const pos = new Map(french.dates.map((d, i) => [d, i]));
    const srcIdx = dates.map((d) => pos.get(d));
    academic = frenchNative.map((f) => {
      const index = remap(f.index, srcIdx);
      const first = index.findIndex(isNum);
      let last = -1;
      for (let t = n - 1; t >= 0; t--) if (isNum(index[t])) { last = t; break; }
      const sig = Object.fromEntries(Object.entries(f.sig).map(([k, arr]) => [k, remap(arr, srcIdx)])) as Signals;
      return {
        def: f.def, first, last, index, sig,
        e: remap(f.e, srcIdx), beta: remap(f.beta, srcIdx), tilt: remap(f.tilt, srcIdx), smooth: remap(f.smooth, srcIdx),
        rsRatio: remap(f.rsRatio, srcIdx), rsMom: remap(f.rsMom, srcIdx),
      };
    });
  }
  const factors = [...etf, ...academic];
  const byId = Object.fromEntries(factors.map((f) => [f.def.id, f]));

  // ---- Flow Lens: one row per long-leg ETF ----
  const flowTickers = [...new Map(etfDefs.map((d) => [d.long, d.id])).entries()];
  const dollar = Object.fromEntries(flowTickers.map(([t]) => [t, rawClose[t].map((c, i) => c * volume[t][i])]));
  const total = Array.from({ length: n }, (_, i) => flowTickers.reduce((a, [t]) => a + (isNum(dollar[t][i]) ? dollar[t][i] : 0), 0));
  const flow: FlowSeries[] = flowTickers.map(([ticker, factorId]) => {
    const c = rawClose[ticker], v = volume[ticker];
    const share = dollar[ticker].map((d, i) => (isNum(d) && total[i] > 0 ? d / total[i] : NaN));
    const shareAvg = sma(share, 60);
    const rv = rvol(v);
    const rvPct = rollingPercentile(rv, 120);
    const volRsi = rsi(v, 14);
    const ud = upDownVolRatio(c, v, 20);
    const rsMom = byId[factorId].rsMom;
    return {
      ticker, factorId, close: c, volume: v,
      dollar60: sma(dollar[ticker], 60),
      rvol: rv, volRsi, udRatio: ud,
      shareDev: share.map((s, i) => (isNum(s) && shareAvg[i] > 0 ? (s / shareAvg[i] - 1) * 100 : NaN)),
      flow: rv.map((_, i) => flowScore(rvPct[i], volRsi[i], ud[i], rsMom[i])),
    };
  });

  // ---- macro ----
  const macro: MacroSeries[] = fred
    ? FRED_SERIES.filter((s) => fred.series[s.id]).map((s) => ({ ...s, d: fred.series[s.id].d, v: fred.series[s.id].v }))
    : [];

  // ---- evaluation ----
  const ends = monthEnds(dates);
  const etfHits = etf.map((f) => ({ id: f.def.id, hit: hitRate(f.smooth, f.e, ends) }));
  const fEnds = french ? monthEnds(french.dates) : [];
  const frHits = frenchNative.map((f) => ({ id: f.def.id, hit: hitRate(f.smooth, f.e, fEnds) }));
  const firstMonth = (set: FactorSeries[], ds: string[], es: number[]) => {
    const k = es.find((i) => set.some((f) => isNum(f.smooth[i])));
    return k == null ? null : ds[k].slice(0, 7);
  };
  const frWeekly = french ? Object.fromEntries(frenchNative.map((f) => [f.def.long, weekly(french.dates, f.e)])) : {};
  const proxy = etf
    .filter((f) => f.def.twin && frWeekly[f.def.twin.col])
    .map((f) => {
      const tw = f.def.twin!;
      return { id: f.def.id, twin: tw.col, note: tw.note, ...proxyCorrelation(weekly(dates, f.e), frWeekly[tw.col], tw.sign) };
    });

  const evaluation: Evaluation = {
    etf: etfHits,
    french: frHits,
    pooledEtf: pooledHitRate(etfHits.map((h) => h.hit)),
    pooledFrench: pooledHitRate(frHits.map((h) => h.hit)),
    tercEtf: tercileReturns(etf.map((f) => ({ signal: f.smooth, e: f.e })), ends),
    tercFrench: tercileReturns(frenchNative.map((f) => ({ signal: f.smooth, e: f.e })), fEnds),
    firstEtfMonth: firstMonth(etf, dates, ends),
    firstFrenchMonth: french ? firstMonth(frenchNative, french.dates, fEnds) : null,
    proxy,
  };

  const lastMacro = macro.length ? macro.map((m) => m.d.at(-1)!).sort().at(-1)! : "";
  return {
    dates, factors, byId, closes, flow, macro, evaluation,
    sources: {
      yahoo: { fetchedAt: yahoo.fetchedAt, through: dates.at(-1)! },
      french: french ? { fetchedAt: french.fetchedAt, through: french.dates.at(-1)! } : null,
      fred: fred ? { fetchedAt: fred.fetchedAt, through: lastMacro } : null,
    },
  };
}

/** Flow rows that pass the liquidity gate on a given session, and the ones that do not. */
export function flowAt(model: Model, t: number) {
  const live = model.flow.filter((f) => isNum(f.dollar60[t]));
  return { liquid: live.filter((f) => isLiquid(f.dollar60[t])), thin: live.filter((f) => !isLiquid(f.dollar60[t])) };
}

/** Value of a FRED series on or before a date, and its index. */
export function macroAt(m: MacroSeries, iso: string): number {
  let lo = 0, hi = m.d.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (m.d[mid] <= iso) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}
