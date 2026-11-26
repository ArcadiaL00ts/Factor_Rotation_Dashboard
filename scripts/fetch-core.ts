// Runs every source independently: one failing source never blocks the others.
import { fetchFred } from "./fetch-fred";
import { fetchFrench } from "./fetch-french";
import { fetchYahoo } from "./fetch-yahoo";

export type SourceResult = { ok: true; result: unknown } | { ok: false; error: string };
export type FetchReport = Record<"yahoo" | "french" | "fred", SourceResult>;

async function run(fn: () => Promise<unknown>): Promise<SourceResult> {
  try {
    return { ok: true, result: await fn() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function fetchAll(opts: { full?: boolean; force?: boolean } = {}): Promise<FetchReport> {
  const [yahoo, french, fred] = await Promise.all([
    run(() => fetchYahoo({ full: opts.full })),
    run(() => fetchFrench({ force: opts.force })),
    run(() => fetchFred()),
  ]);
  return { yahoo, french, fred };
}
