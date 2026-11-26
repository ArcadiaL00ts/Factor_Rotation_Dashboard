// Prints the latest signals for every factor: `npx tsx scripts/inspect.ts`. A sanity check on real data.
import { readFile } from "node:fs/promises";
import { buildModel } from "../src/lib/model";
import { PATHS } from "./paths";

const read = async (p: string) => JSON.parse(await readFile(p, "utf8"));
const t0 = performance.now();
const m = buildModel(await read(PATHS.yahoo), await read(PATHS.french), await read(PATHS.fred));
console.log(`buildModel ${(performance.now() - t0).toFixed(0)}ms, ${m.dates.length} sessions to ${m.dates.at(-1)}`);
const t = m.dates.length - 1;
const f2 = (x: number) => (Number.isFinite(x) ? (x >= 0 ? "+" : "") + x.toFixed(2) : "n/a");
console.table(m.factors.map((f) => {
  const i = f.def.group === "Academic" ? f.last : t;
  return {
    id: f.def.id, from: m.dates[f.first], mom: f2(f.sig.zMom[i]), trend: f2(f.sig.zTrend[i]), cheap: f2(f.sig.zCheap[i]),
    vol: (f.sig.vol[i] * 100).toFixed(1) + "%", beta: f2(f.beta[i]), tilt: f2(f.smooth[i]),
    idx1y: ((f.index[i] / f.index[i - 252] - 1) * 100).toFixed(1) + "%",
  };
}));
console.table(m.evaluation.etf.concat(m.evaluation.french).map((h) => ({ id: h.id, n: h.hit.n, rate: (h.hit.rate * 100).toFixed(1) })));
console.log("pooled", m.evaluation.pooledEtf.rate, m.evaluation.pooledFrench.rate, m.evaluation.tercEtf, m.evaluation.tercFrench);
console.table(m.evaluation.proxy.map((p) => ({ id: p.id, twin: p.twin, r: p.r.toFixed(2), n: p.n, from: p.from })));
