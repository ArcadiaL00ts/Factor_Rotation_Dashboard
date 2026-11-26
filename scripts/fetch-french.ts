// Ken French daily factors: the 5-factor 2x3 file plus the momentum file, merged on date.
import { strFromU8, unzipSync } from "fflate";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { parseFrenchCsv } from "../src/lib/french";
import type { FrenchFile } from "../src/lib/types";
import { FRENCH_COLS } from "../src/lib/universe";
import { PATHS } from "./paths";

const BASE = "https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/";
const FILES = ["F-F_Research_Data_5_Factors_2x3_daily_CSV.zip", "F-F_Momentum_Factor_daily_CSV.zip"];
const MAX_AGE_DAYS = 7;

async function download(name: string) {
  const res = await fetch(BASE + name);
  if (!res.ok) throw new Error(`Ken French ${name}: HTTP ${res.status}`);
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
  const csv = Object.entries(files).find(([n]) => /\.csv$/i.test(n));
  if (!csv) throw new Error(`Ken French ${name}: no CSV inside the zip`);
  return parseFrenchCsv(strFromU8(csv[1]));
}

export async function fetchFrench(opts: { force?: boolean } = {}) {
  if (!opts.force && existsSync(PATHS.french)) {
    const old: FrenchFile = JSON.parse(await readFile(PATHS.french, "utf8"));
    const age = (Date.now() - Date.parse(old.fetchedAt)) / 864e5;
    if (age < MAX_AGE_DAYS) return { skipped: true, reason: `fetched ${age.toFixed(1)} days ago`, last: old.dates.at(-1) };
  }
  const [ff5, mom] = await Promise.all(FILES.map(download));
  const dates = [...ff5.rows.keys()].sort();
  const factors: FrenchFile["factors"] = {};
  for (const col of FRENCH_COLS) {
    const src = col === "Mom" ? mom : ff5;
    const k = src.cols.findIndex((c) => c.toLowerCase() === col.toLowerCase());
    if (k < 0) throw new Error(`Ken French: column ${col} not found (have ${src.cols.join(", ")})`);
    factors[col] = dates.map((d) => {
      const x = src.rows.get(d)?.[k];
      return x == null || Number.isNaN(x) ? null : +x.toFixed(6);
    });
  }
  const payload: FrenchFile = { fetchedAt: new Date().toISOString(), dates, factors };
  await mkdir(dirname(PATHS.french), { recursive: true });
  await writeFile(PATHS.french, JSON.stringify(payload));
  return { skipped: false, sessions: dates.length, first: dates[0], last: dates.at(-1) };
}
