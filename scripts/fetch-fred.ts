// FRED macro series via the public fredgraph CSV endpoint (no API key), last 5 years.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { FredFile } from "../src/lib/types";
import { FRED_SERIES } from "../src/lib/universe";
import { PATHS } from "./paths";

export async function fetchFred() {
  const from = new Date();
  from.setFullYear(from.getFullYear() - 5);
  const cosd = from.toISOString().slice(0, 10);
  const series: FredFile["series"] = {};
  await Promise.all(FRED_SERIES.map(async (s) => {
    // FRED resets connections that carry Node's default user agent, so send a generic browser one.
    const res = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${s.id}&cosd=${cosd}`, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", Accept: "text/csv,*/*" },
    });
    if (!res.ok) throw new Error(`FRED ${s.id}: HTTP ${res.status}`);
    const d: string[] = [], v: number[] = [];
    for (const line of (await res.text()).split(/\r?\n/).slice(1)) {
      const [date, val] = line.split(",");
      const x = parseFloat(val);
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(x)) { d.push(date); v.push(x); }
    }
    if (!d.length) throw new Error(`FRED ${s.id}: no observations`);
    series[s.id] = { d, v };
  }));
  const payload: FredFile = { fetchedAt: new Date().toISOString(), series };
  await mkdir(dirname(PATHS.fred), { recursive: true });
  await writeFile(PATHS.fred, JSON.stringify(payload));
  return Object.fromEntries(Object.entries(series).map(([k, s]) => [k, s.d.at(-1)]));
}
