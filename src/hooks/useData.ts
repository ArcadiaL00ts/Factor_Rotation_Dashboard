import { useCallback, useEffect, useRef, useState } from "react";
import type { Model } from "../lib/model";
import type { FredFile, FrenchFile, YahooFile } from "../lib/types";

export type Source = "yahoo" | "french" | "fred";
export const SOURCE_LABEL: Record<Source, string> = { yahoo: "Yahoo Finance", french: "Ken French Data Library", fred: "FRED" };
const FILES: Record<Source, string> = { yahoo: "ohlcv.json", french: "french.json", fred: "fred.json" };

type Raw = { yahoo: YahooFile | null; french: FrenchFile | null; fred: FredFile | null };
type RefreshReport = Record<Source, { ok: boolean; error?: string }>;

async function getJson<T>(name: string): Promise<T> {
  const res = await fetch(`/data/${name}?t=${Date.now()}`);
  if (!res.ok) throw new Error(`No ${name} yet (HTTP ${res.status}). Run "npm run fetch".`);
  return res.json();
}

/**
 * Loads the three data files independently, builds the model in a worker, and refreshes on demand.
 * A failing source keeps its last good data (if any) and reports its own error.
 */
export function useData() {
  const [model, setModel] = useState<Model | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Source, string>>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [building, setBuilding] = useState(true);
  const raw = useRef<Raw>({ yahoo: null, french: null, fred: null });
  const worker = useRef<Worker | null>(null);

  const build = useCallback(() => new Promise<void>((resolve) => {
    const r = raw.current;
    if (!r.yahoo) { setBuilding(false); return resolve(); }
    worker.current ??= new Worker(new URL("../lib/model.worker.ts", import.meta.url), { type: "module" });
    setBuilding(true);
    worker.current.onmessage = (ev: MessageEvent<{ ok: boolean; model?: Model; error?: string }>) => {
      if (ev.data.ok && ev.data.model) setModel(ev.data.model);
      else setErrors((e) => ({ ...e, yahoo: `Could not compute signals: ${ev.data.error}` }));
      setBuilding(false);
      resolve();
    };
    worker.current.postMessage(r);
  }), []);

  const load = useCallback(async (failed: Partial<Record<Source, string>> = {}) => {
    const next: Partial<Record<Source, string>> = { ...failed };
    await Promise.all((Object.keys(FILES) as Source[]).map(async (s) => {
      try {
        const data = await getJson<never>(FILES[s]);
        raw.current = { ...raw.current, [s]: data };
      } catch (e) {
        next[s] ??= e instanceof Error ? e.message : String(e);
      }
    }));
    setErrors(next);
    await build();
  }, [build]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    const failed: Partial<Record<Source, string>> = {};
    try {
      const res = await fetch("/api/refresh", { method: "POST" });
      const body: { ok: boolean; report?: RefreshReport; error?: string } = await res.json().catch(() => ({ ok: false }));
      if (!res.ok || !body.ok) throw new Error(body.error ?? `Refresh failed (HTTP ${res.status}). Is the dev server running?`);
      for (const [s, r] of Object.entries(body.report ?? {})) {
        if (!r.ok) failed[s as Source] = `Refresh failed: ${r.error}. Showing the last good data.`;
      }
    } catch (e) {
      failed.yahoo = e instanceof Error ? e.message : String(e);
    }
    await load(failed);
    setRefreshing(false);
  }, [load]);

  useEffect(() => {
    load();
    return () => worker.current?.terminate();
  }, [load]);

  return { model, errors, refreshing, building, refresh };
}
