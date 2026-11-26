import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BrandMark } from "./components/emblems";
import { Drawer } from "./components/Drawer";
import { FactorOrbit } from "./components/FactorOrbit";
import { FactorPulse } from "./components/FactorPulse";
import { FlowLens } from "./components/FlowLens";
import { MacroBackdrop } from "./components/MacroBackdrop";
import { Methodology } from "./components/Methodology";
import { Scorecard } from "./components/Scorecard";
import { SignalBoard, type BoardGroup } from "./components/SignalBoard";
import { DashContext, Icon, Segmented } from "./components/ui";import { SOURCE_LABEL, useData, type Source } from "./hooks/useData";
import { fmtDate } from "./lib/format";
import type { Model } from "./lib/model";
import { spring } from "./lib/motion";
import { GROUPS } from "./lib/universe";

type View = "dashboard" | "methodology";

function readHash(): { view: View; group: BoardGroup } {
  const p = new URLSearchParams(location.hash.slice(1));
  const g = p.get("group") as BoardGroup | null;
  return {
    view: p.get("view") === "methodology" ? "methodology" : "dashboard",
    group: g && (g === "All" || GROUPS.includes(g as never)) ? g : "Style",
  };
}

/** Weekdays between two ISO dates (a rough count of missed sessions). */
function weekdaysBetween(a: string, b: Date) {
  let n = 0;
  const d = new Date(a + "T12:00:00Z");
  while (true) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d > b) break;
    if (d.getUTCDay() % 6) n++;
  }
  return n;
}

function staleNotes(m: Model): { source: Source; text: string }[] {
  const out: { source: Source; text: string }[] = [];
  const now = new Date();
  if (m.sources.yahoo && weekdaysBetween(m.sources.yahoo.through, now) > 3) {
    out.push({ source: "yahoo", text: `Prices end ${fmtDate(m.sources.yahoo.through)}, more than 3 sessions ago. Refresh data to pull the latest sessions.` });
  }
  if (m.sources.french && (now.getTime() - Date.parse(m.sources.french.through)) / 864e5 > 75) {
    out.push({ source: "french", text: `Ken French data ends ${fmtDate(m.sources.french.through)}, older than the usual two-month lag.` });
  }
  return out;
}

export default function App() {
  const { model, errors, refreshing, building, refresh } = useData();
  const init = useMemo(readHash, []);
  const [view, setView] = useState<View>(init.view);
  const [group, setGroup] = useState<BoardGroup>(init.group);
  const [asOfRaw, setAsOf] = useState<number | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<string | null>(null);
  const [brandHover, setBrandHover] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const onHash = () => { const h = readHash(); setView(h.view); setGroup(h.group); };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    const p = new URLSearchParams({ view, group });
    history.replaceState(null, "", `#${p.toString()}`);
  }, [view, group]);

  const changeView = (v: View) => {
    setView(v);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const last = model ? model.dates.length - 1 : 0;
  const asOf = asOfRaw == null ? last : Math.max(0, Math.min(last, asOfRaw));
  const isLatest = asOf === last;
  const pick = useCallback((i: number) => setAsOf(i), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawer(null);
      const tag = (e.target as HTMLElement)?.tagName;
      if (!model || view !== "dashboard" || tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft") { e.preventDefault(); setAsOf(Math.max(0, asOf - 1)); }
      if (e.key === "ArrowRight") { e.preventDefault(); setAsOf(Math.min(last, asOf + 1)); }
      if (e.key === "Home" && !drawer) setAsOf(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [model, drawer, view, asOf, last]);

  const ctx = useMemo(() => ({ hoverId, setHoverId, openFactor: setDrawer }), [hoverId]);
  const banners = [
    ...(Object.entries(errors) as [Source, string][]).map(([s, text]) => ({ kind: "error" as const, source: s, text })),
    ...(model ? staleNotes(model).map((n) => ({ kind: "stale" as const, ...n })) : []),
  ];

  return (
    <MotionConfig reducedMotion="user">
      <DashContext.Provider value={ctx}>
        <div className="mx-auto max-w-[1560px] px-4 pb-16 sm:px-6 lg:px-8">
          <header className="flex flex-wrap items-end justify-between gap-4 py-6 sm:py-8">
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={spring.gentle}
              className="flex items-center gap-3" onHoverStart={() => setBrandHover(true)} onHoverEnd={() => setBrandHover(false)}>
              <BrandMark active={brandHover} size={44} />
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">Factor Rotation Dashboard</h1>
                <p className="text-sm text-ink-2">Which equity factors are in favor, which are cheap, and how that is changing</p>
              </div>
            </motion.div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Segmented<View> label="View" value={view} onChange={changeView}
                options={[{ value: "dashboard", label: "Dashboard" }, { value: "methodology", label: "Methodology" }]} />
              <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }} transition={spring.snappy}
                onClick={refresh} disabled={refreshing}
                className="group flex cursor-pointer items-center gap-2 rounded-xl border border-line-2 bg-surface-2 px-3.5 py-2 text-xs font-medium text-ink hover:bg-surface-3 disabled:cursor-wait disabled:opacity-75">
                <motion.span animate={refreshing && !reduceMotion ? { rotate: 360 } : { rotate: 0 }}
                  transition={refreshing && !reduceMotion ? { repeat: Infinity, duration: 0.9, ease: "linear" } : spring.snappy}>
                  <Icon name="refresh" size={14} />
                </motion.span>
                {refreshing ? "Refreshing" : "Refresh data"}
              </motion.button>
            </div>
          </header>

          {model && (
            <div className="-mt-2 mb-4 flex flex-wrap items-center gap-2 text-[11px] text-ink-3">
              <span>Data through:</span>
              {(["yahoo", "french", "fred"] as Source[]).map((s) => (
                <span key={s} className="rounded-lg border border-line bg-surface px-2 py-1">
                  {SOURCE_LABEL[s]} <span className="tabular text-ink-2">{model.sources[s] ? fmtDate(model.sources[s]!.through) : "n/a"}</span>
                </span>
              ))}
              <AnimatePresence mode="popLayout">
                {view === "dashboard" && (
                  <motion.span layout key={isLatest ? "latest" : "past"} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
                    transition={spring.snappy}
                    className={`ml-auto flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs ${isLatest ? "border-line bg-surface-2 text-ink-2" : "border-warn/50 bg-warn/12 text-warn"}`}>
                    {!isLatest && <Icon name="history" size={13} />}
                    <span className="tabular">{isLatest ? "Latest session" : "Viewing"} {fmtDate(model.dates[asOf], { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</span>
                    {!isLatest && (
                      <button onClick={() => setAsOf(null)} className="cursor-pointer rounded-md bg-warn/20 px-1.5 py-0.5 font-medium hover:bg-warn/30">Back to latest</button>
                    )}
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
          )}

          <AnimatePresence>
            {banners.map((b) => (
              <motion.div key={b.kind + b.source} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-3 overflow-hidden">
                <div role={b.kind === "error" ? "alert" : "status"}
                  className={`flex flex-wrap items-center gap-3 rounded-xl border px-4 py-2.5 text-sm ${b.kind === "error" ? "border-neg/40 bg-neg/10 text-neg" : "border-warn/40 bg-warn/10 text-warn"}`}>
                  <Icon name="alert" size={15} />
                  <span className="min-w-0 flex-1"><strong className="font-semibold">{SOURCE_LABEL[b.source]}:</strong> {b.text}</span>
                  <button onClick={refresh} disabled={refreshing} className="cursor-pointer rounded-md border border-current/30 px-2 py-0.5 text-xs font-medium hover:bg-white/5">
                    {refreshing ? "Retrying" : "Retry"}
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            {view === "methodology" ? (
              <motion.div key="methodology" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={spring.soft}>
                <Methodology model={model} />
                <Footer model={model} onMethod={() => changeView("dashboard")} methodLabel="Back to the dashboard" />
              </motion.div>
            ) : (
              <motion.div key="dashboard" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={spring.soft}>
                {!model && building && <Skeleton />}
                {!model && !building && <EmptyState onRefresh={refresh} refreshing={refreshing} />}
                {model && (
                  <div className="flex flex-col gap-5">
                    <FactorPulse index={0} model={model} asOf={asOf} />
                    <SignalBoard index={1} model={model} asOf={asOf} group={group} setGroup={setGroup} />
                    <div className="grid gap-5 xl:grid-cols-2">
                      <Scorecard index={2} model={model} asOf={asOf} group={group} />
                      <FactorOrbit index={3} model={model} asOf={asOf} setAsOf={pick} />
                    </div>
                    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                      <FlowLens index={4} model={model} asOf={asOf} />
                      <MacroBackdrop index={5} model={model} asOf={asOf} />
                    </div>
                    <Footer model={model} onMethod={() => changeView("methodology")} methodLabel="How every metric is calculated" />
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {model && <Drawer model={model} id={drawer} asOf={asOf} setAsOf={pick} onClose={() => setDrawer(null)} />}
      </DashContext.Provider>
    </MotionConfig>
  );
}

function Footer({ model, onMethod, methodLabel }: { model: Model | null; onMethod: () => void; methodLabel: string }) {
  return (
    <footer className="mt-6 space-y-1 border-t border-line pt-4 text-center text-[11px] leading-relaxed text-ink-3">
      <p>
        Data: Yahoo Finance, Kenneth R. French Data Library, FRED (Federal Reserve Bank of St. Louis).
        {model?.sources.yahoo && <> Prices fetched {new Date(model.sources.yahoo.fetchedAt).toLocaleString()}.</>}{" "}
        <button onClick={onMethod} className="cursor-pointer text-ink-2 underline decoration-line-2 underline-offset-2 hover:text-ink">{methodLabel}</button>.
      </p>
      <p>Keys: Left and Right arrows step one session back or forward, Home returns to the latest, Escape closes the detail drawer. Click any factor for its history.</p>
      <p className="text-ink-2">For information only. Not investment advice.</p>
    </footer>
  );
}

function Skeleton() {
  const reduce = useReducedMotion();
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading data and computing signals">
      {[170, 520, 380, 360].map((h, i) => (
        <motion.div key={i} className="rounded-2xl border border-line bg-surface" style={{ height: h }}
          animate={reduce ? { opacity: 0.6 } : { opacity: [0.45, 0.85, 0.45] }}
          transition={reduce ? { duration: 0 } : { repeat: Infinity, duration: 1.6, delay: i * 0.15 }} />
      ))}
      <p className="text-center text-xs text-ink-3">Computing signals for 31 factors...</p>
    </div>
  );
}

function EmptyState({ onRefresh, refreshing }: { onRefresh: () => void; refreshing: boolean }) {
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-line bg-surface p-8 text-center">
      <h2 className="text-lg font-semibold text-ink">No market data yet</h2>
      <p className="mt-2 text-sm text-ink-2">The price file has not been fetched. Fetch it now (about a minute the first time), or run <code className="tabular text-ink">npm run fetch</code> in a terminal.</p>
      <button onClick={onRefresh} disabled={refreshing} className="mt-4 cursor-pointer rounded-xl border border-line-2 bg-surface-2 px-4 py-2 text-sm font-medium text-ink hover:bg-surface-3 disabled:opacity-70">
        {refreshing ? "Fetching..." : "Fetch data"}
      </button>
    </div>
  );
}
