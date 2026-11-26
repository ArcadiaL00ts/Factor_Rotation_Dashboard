import { describe, expect, it } from "vitest";
import { hitRate, monthEnds, periodReturn, proxyCorrelation, tercileReturns, weekKey, weekly } from "./evaluate";
import { parseFrenchCsv } from "./french";
import { flowScore, isLiquid, rvol } from "./flow";
import { factorReturns, rollingBeta } from "./returns";
import { compositeOf, computeSignals, computeTilts, SIGNAL_WEIGHTS, volScale } from "./signals";
import { laggedSum, rollingMeanStd, rollingSkew, rollingZ, sma } from "./stats";

/** Deterministic pseudo-random normal draws (mulberry32 + Box-Muller). */
function rng(seed: number) {
  let a = seed >>> 0;
  const u = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u());
}
const series = (n: number, seed: number, sd = 0.01, drift = 0) => {
  const g = rng(seed);
  return Array.from({ length: n }, () => drift + sd * g());
};

describe("rolling primitives", () => {
  it("sma matches a hand calculation", () => {
    expect(sma([1, 2, 3, 4, 5], 3)).toEqual([NaN, NaN, 2, 3, 4]);
  });

  it("rolling mean and sd match a hand calculation", () => {
    const { mean, sd } = rollingMeanStd([2, 4, 4, 4, 5, 5, 7, 9], 8);
    expect(mean[7]).toBeCloseTo(5, 12);
    expect(sd[7]).toBeCloseTo(2, 12); // the textbook population sd example
  });

  it("z-score is trailing and capped at +/-3", () => {
    const xs = [1, 2, 3, 4, 5];
    const z = rollingZ(xs, 5, 5);
    // mean 3, population sd sqrt(2)
    expect(z[4]).toBeCloseTo(2 / Math.sqrt(2), 12);
    const spike = [...Array(50).fill(0).map((_, i) => (i % 2 ? 1 : -1)), 100];
    expect(rollingZ(spike, 51, 51).at(-1)).toBe(3);
  });

  it("skewness matches a hand calculation", () => {
    // [1,2,3,10]: mean 4, deviations -3,-2,-1,6, m2 = 50/4 = 12.5, m3 = 180/4 = 45, G1 = g1*sqrt(12)/2
    const g1 = 45 / Math.pow(12.5, 1.5);
    expect(rollingSkew([1, 2, 3, 10], 4).at(-1)).toBeCloseTo((g1 * Math.sqrt(12)) / 2, 10);
  });

  it("lagged sum covers t-from through t-to", () => {
    const xs = [1, 2, 3, 4, 5, 6];
    // at t=5: sum of xs[5-4 .. 5-1] = 2+3+4+5
    expect(laggedSum(xs, 4, 1)[5]).toBe(14);
    expect(laggedSum(xs, 4, 1)[3]).toBeNaN();
  });
});

describe("factor returns", () => {
  it("rolling beta recovers a known beta", () => {
    const mkt = series(800, 1, 0.012);
    const noise = series(800, 2, 0.003);
    const s = mkt.map((m, i) => 0.7 * m + noise[i]);
    const beta = rollingBeta(s, mkt);
    expect(beta[251]).toBeNaN(); // warm-up
    expect(beta[252]).toBeGreaterThan(0.6);
    expect(beta[799]).toBeCloseTo(0.7, 1);
  });

  it("beta at t uses data through t-1 only", () => {
    const mkt = series(400, 3);
    const s = mkt.map((m) => 0.5 * m);
    const a = rollingBeta(s, mkt);
    const s2 = s.slice();
    s2[300] = 5; // a shock on day 300
    const b = rollingBeta(s2, mkt);
    expect(b[300]).toBe(a[300]);
    expect(b[301]).not.toBe(a[301]);
  });

  it("residual strips the market and the index starts at 100", () => {
    const mkt = series(600, 4, 0.012);
    const s = mkt.map((m) => 0.8 * m + 0.0002);
    const fr = factorReturns(s, mkt, true);
    expect(fr.first).toBe(252);
    expect(fr.index[252]).toBe(100);
    expect(Math.abs(fr.e[500] - 0.0002)).toBeLessThan(1e-9);
    const raw = factorReturns(s, mkt, false);
    expect(raw.e[500]).toBe(s[500]);
  });
});

describe("signals", () => {
  const n = 2600;
  const e = series(n, 7, 0.004, 0.0001);
  const build = (xs: number[]) => {
    const index: number[] = [];
    let lvl = 100;
    xs.forEach((x, i) => { if (i) lvl *= 1 + x; index.push(lvl); });
    return computeSignals(xs, index);
  };

  it("never looks ahead: appending future data does not change past values", () => {
    const cut = 2000;
    const short = build(e.slice(0, cut));
    const long = build(e);
    for (const k of Object.keys(short) as (keyof typeof short)[]) {
      for (let t = 0; t < cut; t++) {
        const a = short[k][t], b = long[k][t];
        if (Number.isNaN(a)) expect(b, `${k}[${t}]`).toBeNaN();
        else expect(b, `${k}[${t}]`).toBe(a);
      }
    }
  });

  it("each signal appears only after its minimum history", () => {
    const s = build(e);
    expect(s.zMom[252 + 504 - 3]).toBeNaN();
    expect(s.zMom[252 + 504 + 5]).not.toBeNaN();
    expect(s.zCheap[1258]).toBeNaN();
    expect(s.zCheap[1260]).not.toBeNaN();
    expect(s.vol[61]).toBeNaN();
    expect(s.vol[62]).not.toBeNaN();
  });

  it("annualised volatility is close to the true value", () => {
    const s = build(e);
    expect(s.vol[2500]).toBeGreaterThan(0.004 * Math.sqrt(252) * 0.7);
    expect(s.vol[2500]).toBeLessThan(0.004 * Math.sqrt(252) * 1.3);
  });

  it("composite renormalises weights when a signal is missing", () => {
    expect(compositeOf({ mom: 1, trend: 1, cheap: 1 })).toBeCloseTo(1, 12);
    expect(compositeOf({ mom: 1, trend: 2, cheap: NaN })).toBeCloseTo((0.4 * 1 + 0.3 * 2) / 0.7, 12);
    expect(compositeOf({ mom: NaN, trend: NaN, cheap: -2 })).toBeCloseTo(-2, 12);
    expect(compositeOf({ mom: NaN, trend: NaN, cheap: NaN })).toBeNaN();
    expect(SIGNAL_WEIGHTS.mom + SIGNAL_WEIGHTS.trend + SIGNAL_WEIGHTS.cheap).toBeCloseTo(1, 12);
  });

  it("tilt scales by volatility within the 0.5 to 2 clamp", () => {
    expect(volScale(0.1, 0.1)).toBe(1);
    expect(volScale(0.1, 0.4)).toBe(0.5);
    expect(volScale(0.1, 0.02)).toBe(2);
    const [calm, mid, wild] = computeTilts([
      { composite: [1], vol: [0.05] },
      { composite: [1], vol: [0.1] },
      { composite: [1], vol: [0.3] },
    ]);
    expect(calm.tilt[0]).toBe(2);
    expect(mid.tilt[0]).toBe(1);
    expect(wild.tilt[0]).toBe(0.5);
  });
});

describe("Ken French parser", () => {
  const sample = [
    "This file was created by using the 202609 CRSP database.",
    "The Tbill return is the simple daily rate.",
    "",
    ",Mkt-RF,SMB,HML,RMW,CMA,RF",
    "19630701,   -0.67,    0.00,   -0.33,   -0.01,    0.16,    0.01",
    "19630702,    0.79,   -0.26,  -99.99,   -0.07,   -0.20,    0.01",
    "",
    "Copyright 2026 Eugene F. Fama and Kenneth R. French",
  ].join("\r\n");

  it("reads header, converts percent to decimal and dates to ISO", () => {
    const t = parseFrenchCsv(sample);
    expect(t.cols).toEqual(["Mkt-RF", "SMB", "HML", "RMW", "CMA", "RF"]);
    expect([...t.rows.keys()]).toEqual(["1963-07-01", "1963-07-02"]);
    expect(t.rows.get("1963-07-01")![0]).toBeCloseTo(-0.0067, 12);
    expect(t.rows.get("1963-07-02")![2]).toBeNaN(); // -99.99 is missing
  });
});

describe("Flow Lens", () => {
  it("liquidity gate is inclusive at $50M", () => {
    expect(isLiquid(50e6)).toBe(true);
    expect(isLiquid(49.9e6)).toBe(false);
    expect(isLiquid(NaN)).toBe(false);
  });

  it("relative volume compares with the prior sessions only", () => {
    const v = [...Array(20).fill(100), 200];
    expect(rvol(v, 20)[20]).toBe(2);
  });

  it("flow score is n/a when an input is missing", () => {
    expect(flowScore(50, 50, 1, 100)).toBeCloseTo(50, 10);
    expect(flowScore(NaN, 50, 1, 100)).toBeNaN();
  });
});

describe("evaluation", () => {
  const dates = ["2020-01-30", "2020-01-31", "2020-02-03", "2020-02-28", "2020-03-02", "2020-03-31", "2020-04-01"];

  it("finds month-end sessions", () => {
    expect(monthEnds(dates)).toEqual([1, 3, 5]);
  });

  it("hit rate matches a hand-built example", () => {
    // month 1 (after idx 1): +1% then +2%, signal +  -> hit
    // month 2 (after idx 3): -1% then -1%, signal +  -> miss
    const e = [0, 0, 0.01, 0.02, -0.01, -0.01, 0.05];
    const signal = [0, 1, 0, 1, 0, -1, 0];
    const h = hitRate(signal, e, monthEnds(dates));
    expect(h.n).toBe(2);
    expect(h.hits).toBe(1);
    expect(h.rate).toBe(0.5);
    expect(periodReturn(e, 1, 3)).toBeCloseTo(1.01 * 1.02 - 1, 12);
  });

  it("terciles average next-month returns by signal rank", () => {
    const ends = [0, 1];
    const set = [3, 2, 1].map((s) => ({ signal: [s, 0], e: [0, s / 100] }));
    const t = tercileReturns(set, ends);
    expect(t.months).toBe(1);
    expect(t.top).toBeCloseTo(0.03, 12);
    expect(t.mid).toBeCloseTo(0.02, 12);
    expect(t.bottom).toBeCloseTo(0.01, 12);
  });

  it("weekly compounding and proxy correlation", () => {
    expect(weekKey("2026-11-27")).toBe("2026-11-23");
    const ds = ["2026-11-23", "2026-11-24", "2026-11-30", "2026-12-01", "2026-12-07", "2026-12-08"];
    const a = weekly(ds, [0.01, 0.01, -0.02, 0, 0.03, 0.01]);
    expect(a.get("2026-11-23")).toBeCloseTo(1.01 * 1.01 - 1, 12);
    const b = new Map([...a].map(([k, v]) => [k, -v]));
    expect(proxyCorrelation(a, b, -1).r).toBeCloseTo(1, 10);
  });
});
