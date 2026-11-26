// Daily adjusted close and volume for every ticker in the universe, full history.
// First run fetches everything; later runs fetch only recent sessions (with an overlap)
// and rescale stored history if Yahoo has re-adjusted for a new dividend.
import YahooFinance from "yahoo-finance2";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { YahooFile } from "../src/lib/types";
import { TICKERS } from "../src/lib/universe";
import { PATHS } from "./paths";

type Bar = [c: number, v: number];

/** The New York date (YYYY-MM-DD) if the regular session has not closed yet, else null. */
export function sessionInProgress(now = new Date()): string | null {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false,
    }).formatToParts(now).map((p) => [p.type, p.value]),
  );
  const minutes = (+parts.hour % 24) * 60 + +parts.minute;
  return minutes < 16 * 60 + 15 ? `${parts.year}-${parts.month}-${parts.day}` : null;
}

async function loadExisting(): Promise<Record<string, Map<string, Bar>> | null> {
  if (!existsSync(PATHS.yahoo)) return null;
  try {
    const f: YahooFile = JSON.parse(await readFile(PATHS.yahoo, "utf8"));
    const out: Record<string, Map<string, Bar>> = {};
    for (const [t, s] of Object.entries(f.series)) {
      const m = new Map<string, Bar>();
      s.c.forEach((c, k) => {
        const v = s.v[k];
        if (c != null && v != null) m.set(f.dates[s.start + k], [c, v]);
      });
      out[t] = m;
    }
    return out;
  } catch {
    return null;
  }
}

const OVERLAP_DAYS = 10; // calendar days, so at least 5 sessions overlap

export async function fetchYahoo(opts: { full?: boolean } = {}) {
  const yf = new YahooFinance({ suppressNotices: ["yahooSurvey"] });
  const existing = opts.full ? null : await loadExisting();
  const store: Record<string, Map<string, Bar>> = {};
  let newBars = 0;

  for (const t of TICKERS) {
    const old = existing?.[t];
    const lastOld = old && old.size ? [...old.keys()].sort().at(-1)! : null;
    const period1 = lastOld ? new Date(Date.parse(lastOld) - OVERLAP_DAYS * 864e5) : new Date("1990-01-01");
    const res = await yf.chart(t, { period1, interval: "1d" });
    const fresh = new Map<string, Bar>();
    for (const q of res.quotes) {
      const c = q.adjclose ?? q.close;
      if (c == null || q.volume == null) continue;
      fresh.set(new Date(q.date).toISOString().slice(0, 10), [+c.toFixed(4), q.volume]);
    }
    const m = new Map(old ?? []);
    if (old && fresh.size) {
      // Yahoo rescales all past adjusted closes after a dividend. Compare on the earliest
      // overlapping date and apply the same ratio to everything stored before the overlap.
      const firstFresh = [...fresh.keys()].sort()[0];
      const prev = old.get(firstFresh);
      const ratio = prev ? fresh.get(firstFresh)![0] / prev[0] : 1;
      if (Math.abs(ratio - 1) > 1e-4) {
        for (const [d, [c, v]] of m) if (d < firstFresh) m.set(d, [+(c * ratio).toFixed(4), v]);
      }
    }
    for (const [d, b] of fresh) {
      if (!m.has(d)) newBars++;
      m.set(d, b);
    }
    store[t] = m;
  }

  // Drop the current bar while the US session is running: partial volume and prices would skew signals.
  const inProgress = sessionInProgress();
  if (inProgress) for (const m of Object.values(store)) m.delete(inProgress);

  const dates = [...new Set(Object.values(store).flatMap((m) => [...m.keys()]))].sort();
  const pos = new Map(dates.map((d, i) => [d, i]));
  const series: YahooFile["series"] = {};
  for (const t of TICKERS) {
    const keys = [...store[t].keys()].sort();
    if (!keys.length) throw new Error(`No Yahoo data for ${t}`);
    const start = pos.get(keys[0])!;
    const end = pos.get(keys.at(-1)!)!;
    const c: (number | null)[] = [], v: (number | null)[] = [];
    for (let i = start; i <= end; i++) {
      const b = store[t].get(dates[i]);
      c.push(b ? b[0] : null);
      v.push(b ? b[1] : null);
    }
    series[t] = { start, c, v };
  }

  const payload: YahooFile = { fetchedAt: new Date().toISOString(), dates, series };
  await mkdir(dirname(PATHS.yahoo), { recursive: true });
  await writeFile(PATHS.yahoo, JSON.stringify(payload));
  return { tickers: TICKERS.length, sessions: dates.length, first: dates[0], last: dates.at(-1), newBars };
}
