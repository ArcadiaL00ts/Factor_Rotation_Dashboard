import { AnimatePresence, motion } from "motion/react";
import { scaleLinear } from "d3-scale";
import { area, line } from "d3-shape";
import { useEffect, useRef, useState } from "react";
import { DIV } from "../lib/colors";
import { fmtDate, fmtNum, fmtPctAbs, fmtRet, fmtZ, tone, toneClass } from "../lib/format";
import type { FactorSeries, Model } from "../lib/model";
import { spring } from "../lib/motion";
import { quadrant } from "../lib/rotation";
import { isNum } from "../lib/stats";
import { at, naReason, periodReturn, sessionFor, smoothAt } from "../lib/view";
import { Icon, QuadrantPill, Segmented, Swatch, useWidth } from "./ui";

type Range = "1Y" | "3Y" | "5Y" | "Max";
const RANGE: Record<Range, number> = { "1Y": 252, "3Y": 756, "5Y": 1260, Max: Infinity };

type Props = { model: Model; id: string | null; asOf: number; setAsOf: (i: number) => void; onClose: () => void };

export function Drawer({ model, id, asOf, setAsOf, onClose }: Props) {
  const f = id ? model.byId[id] : null;
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (f) closeRef.current?.focus(); }, [f]);
  return (
    <AnimatePresence>
      {f && (
        <>
          <motion.div key="backdrop" className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px]"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside key="drawer" role="dialog" aria-modal="true" aria-label={`${f.def.name} detail`}
            initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={spring.soft}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[720px] flex-col overflow-y-auto border-l border-line-2 bg-bg shadow-2xl">
            <DrawerBody f={f} model={model} asOf={asOf} setAsOf={setAsOf} onClose={onClose} closeRef={closeRef} />
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function DrawerBody({ f, model, asOf, setAsOf, onClose, closeRef }: {
  f: FactorSeries; model: Model; asOf: number; setAsOf: (i: number) => void; onClose: () => void; closeRef: React.RefObject<HTMLButtonElement | null>;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [range, setRange] = useState<Range>("3Y");
  const [hi, setHi] = useState<number | null>(null);
  const end = f.def.group === "Academic" ? f.last : model.dates.length - 1;
  const lo = Math.max(f.first, end - RANGE[range] + 1);
  const idx = lo >= 0 ? Array.from({ length: end - lo + 1 }, (_, k) => lo + k) : [];
  const t = sessionFor(f, asOf);
  const i = hi ?? t;
  const c = f.def.color;
  const q = quadrant(f.rsRatio[t], f.rsMom[t]);

  const stats: { label: string; value: string; tone?: ReturnType<typeof tone>; reason?: string }[] = [
    { label: "Tilt", value: fmtZ(smoothAt(f, asOf)), tone: tone(smoothAt(f, asOf)) },
    { label: "1Y return", value: fmtRet(periodReturn(model, f, asOf, "1Y")), tone: tone(periodReturn(model, f, asOf, "1Y")) },
    { label: "Volatility", value: fmtPctAbs(at(f, f.sig.vol, t)) },
    { label: "Beta", value: fmtNum(at(f, f.beta, t)), reason: f.def.betaAdjust ? "Removed from the residual" : "Not removed (market factor)" },
    { label: "Skew", value: fmtZ(at(f, f.sig.skew, t)), reason: "Negative: steady gains with occasional crashes. Positive: lottery-like" },
  ];

  const legs = f.def.group === "Academic" ? [] : [f.def.long, ...(f.def.short_ ? [f.def.short_] : [])];
  const legIdx = (tk: string) => {
    const s = model.closes[tk], base = s[lo];
    return s.map((x) => (isNum(base) && base > 0 ? (x / base) * 100 : NaN));
  };

  return (
    <div className="flex flex-col">
      <div className="sticky top-0 z-10 border-b border-line bg-bg/92 px-5 py-4 backdrop-blur sm:px-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <Swatch color={c} size={13} />
              <h3 className="text-xl font-semibold tracking-tight text-ink">{f.def.name}</h3>
              <QuadrantPill q={q} />
            </div>
            <p className="mt-0.5 text-sm text-ink-2">
              {f.def.group === "Academic" ? "Ken French long/short factor" : `${f.def.long}${f.def.short_ ? ` vs ${f.def.short_}` : ", already long/short"}`} · {fmtDate(model.dates[t], { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
            </p>
            <p className="mt-1 text-xs text-ink-3">{f.def.blurb}.</p>
          </div>
          <motion.button ref={closeRef} whileHover={{ rotate: 90, scale: 1.08 }} whileTap={{ scale: 0.9 }} transition={spring.snappy}
            onClick={onClose} className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl border border-line-2 text-ink-2 hover:text-ink" aria-label="Close detail (Escape)">
            <Icon name="close" size={16} />
          </motion.button>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {stats.map((s) => (
            <div key={s.label} className="rounded-lg bg-surface-2 px-2.5 py-2" title={s.reason}>
              <div className="text-[10px] uppercase tracking-wider text-ink-3">{s.label}</div>
              <div className={`tabular text-sm font-semibold ${toneClass(s.tone ?? null)}`}>{s.value}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-ink-3">Click any chart to rewind the dashboard to that date</span>
          <Segmented<Range> label="Chart range" size="xs" value={range} onChange={setRange} options={(Object.keys(RANGE) as Range[]).map((r) => ({ value: r, label: r }))} />
        </div>
      </div>

      <div ref={ref} className="px-5 py-5 sm:px-6" onMouseLeave={() => setHi(null)}>
        {width > 0 && idx.length > 1 && (
          <>
            <Pane title="Factor index (residual, starts at 100) with 50 and 200-session averages" legend={[["Index", c], ["50-session", "var(--color-ink)"], ["200-session", "var(--color-ink-3)"]]}>
              <TimeChart width={width} height={190} idx={idx} hi={hi} setHi={setHi} asOf={t} onPick={setAsOf} dates={model.dates}
                series={[
                  { v: f.sig.sma200, color: "var(--color-ink-3)", w: 1.5, dash: "4 4", label: "200-session" },
                  { v: f.sig.sma50, color: "var(--color-ink)", w: 1.25, label: "50-session" },
                  { v: f.index, color: c, w: 2, label: "Index" },
                ]} />
            </Pane>
            {legs.length > 0 && (
              <Pane title="The two legs, indexed to 100 at the start of the range" legend={legs.map((tk, k) => [tk, k === 0 ? c : "var(--color-ink-2)"] as [string, string])}>
                <TimeChart width={width} height={150} idx={idx} hi={hi} setHi={setHi} asOf={t} onPick={setAsOf} dates={model.dates}
                  series={legs.map((tk, k) => ({ v: legIdx(tk), color: k === 0 ? c : "var(--color-ink-2)", w: k === 0 ? 2 : 1.5, dash: k ? "5 3" : undefined, label: tk }))} />
              </Pane>
            )}
            <Pane title="Signal history (z-scores) with 1 and 2 standard deviation bands"
              legend={[["Momentum", c], ["Trend", "var(--color-ink)"], ["Cheapness", "var(--color-ink-3)"]]}>
              <TimeChart width={width} height={170} idx={idx} hi={hi} setHi={setHi} asOf={t} onPick={setAsOf} dates={model.dates} domain={[-3, 3]} bands
                series={[
                  { v: f.sig.zCheap, color: "var(--color-ink-3)", w: 1.5, dash: "2 3", label: "Cheapness" },
                  { v: f.sig.zTrend, color: "var(--color-ink)", w: 1.25, label: "Trend" },
                  { v: f.sig.zMom, color: c, w: 2, label: "Momentum" },
                ]} />
              {!isNum(at(f, f.sig.zCheap, t)) && <p className="mt-1 text-[11px] text-ink-3">{naReason(model, f, "cheap", t)}.</p>}
            </Pane>
            <Pane title="Smoothed tilt (risk-weighted composite)">
              <TimeChart width={width} height={120} idx={idx} hi={hi} setHi={setHi} asOf={t} onPick={setAsOf} dates={model.dates} zeroFill
                series={[{ v: f.smooth, color: c, w: 1.75, label: "Tilt" }]} />
            </Pane>
            <div className="grid gap-x-5 sm:grid-cols-3">
              {([
                ["Volatility (annualised)", f.sig.vol, (x: number) => fmtPctAbs(x, 0)],
                ["Beta to SPY (1 year)", f.beta, (x: number) => fmtNum(x)],
                ["Skew (1 year)", f.sig.skew, (x: number) => fmtNum(x)],
              ] as const).map(([title, v, fmt]) => (
                <Pane key={title} title={title}>
                  <TimeChart width={sm(width)} height={90} idx={idx} hi={hi} setHi={setHi} asOf={t} onPick={setAsOf} dates={model.dates} tickFmt={fmt} compact
                    series={[{ v: v as number[], color: c, w: 1.5, label: title }]} />
                </Pane>
              ))}
            </div>
            <p className="tabular text-right text-[11px] text-ink-3">{hi != null ? fmtDate(model.dates[i]) : ""}</p>
          </>
        )}
        {idx.length <= 1 && <p className="text-sm text-ink-2">Not enough history to chart yet.</p>}
      </div>
    </div>
  );
}

const sm = (w: number) => (w >= 640 ? (w - 40) / 3 : w);

function Pane({ title, legend, children }: { title: string; legend?: [string, string][]; children: React.ReactNode }) {
  return (
    <div className="mb-6 min-w-0">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-medium text-ink-2">{title}</h4>
        {legend && (
          <div className="flex flex-wrap gap-3 text-[11px] text-ink-3">
            {legend.map(([l, col]) => <span key={l} className="flex items-center gap-1.5"><span className="h-0.5 w-3 rounded" style={{ background: col }} />{l}</span>)}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}

type S = { v: number[]; color: string; w: number; dash?: string; label: string };

/** Line chart with crosshair, hover values, an as-of marker, and click-to-rewind. */
function TimeChart({ width, height, idx, series, hi, setHi, asOf, onPick, dates, domain, bands, zeroFill, tickFmt, compact }: {
  width: number; height: number; idx: number[]; series: S[]; hi: number | null; setHi: (i: number | null) => void;
  asOf: number; onPick: (i: number) => void; dates: string[]; domain?: [number, number]; bands?: boolean; zeroFill?: boolean;
  tickFmt?: (x: number) => string; compact?: boolean;
}) {
  const PADL = compact ? 34 : 42;
  const x = scaleLinear().domain([idx[0], idx[idx.length - 1]]).range([PADL, width - 4]);
  const vals = series.flatMap((s) => idx.map((k) => s.v[k])).filter(isNum);
  let [mn, mx] = domain ?? [Math.min(...vals), Math.max(...vals)];
  if (zeroFill) { mn = Math.min(mn, 0); mx = Math.max(mx, 0); }
  if (!vals.length) { mn = -1; mx = 1; }
  const pad = domain ? 0 : (mx - mn || 1) * 0.08;
  const y = scaleLinear().domain([mn - pad, mx + pad]).range([height - 14, 4]);
  const step = Math.max(1, Math.floor(idx.length / 400)); // decimate long ranges for speed
  const pts = idx.filter((_, k) => k % step === 0 || k === idx.length - 1);
  const fmtTick = tickFmt ?? ((v: number) => fmtNum(v, Math.abs(mx - mn) < 5 ? 1 : 0));
  const k = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const j = Math.round(x.invert(e.clientX - r.left));
    return j >= idx[0] && j <= idx[idx.length - 1] ? j : null;
  };
  const years = [...new Set(idx.map((j) => dates[j].slice(0, 4)))];
  // first session of each calendar year; the partial first year is labelled only if it has room
  const yearTicks = years.map((yr) => idx.find((j) => dates[j].startsWith(yr))!)
    .filter((j, n, arr) => n > 0 || arr.length < 2 || x(arr[1]) - x(j) > 40);
  const every = Math.ceil(yearTicks.length / (width / 70));

  return (
    <svg width={width} height={height} className="block cursor-crosshair" role="img"
      aria-label={`${series.map((s) => s.label).join(", ")} from ${dates[idx[0]]} to ${dates[idx[idx.length - 1]]}`}
      onMouseMove={(e) => setHi(k(e))} onClick={(e) => { const j = k(e); if (j != null) onPick(j); }}>
      {bands && [[-2, 2, 0.05], [-1, 1, 0.07]].map(([a, b, o]) => (
        <rect key={a} x={PADL} width={width - PADL - 4} y={y(b)} height={y(a) - y(b)} fill="var(--color-ink)" fillOpacity={o} />
      ))}
      {(bands ? [-2, -1, 0, 1, 2] : y.ticks(compact ? 3 : 4)).map((tk) => (
        <g key={tk}>
          <line x1={PADL} x2={width - 4} y1={y(tk)} y2={y(tk)} stroke={tk === 0 && (bands || zeroFill) ? "var(--color-axis)" : "var(--color-grid)"} />
          <text x={PADL - 6} y={y(tk)} dy="0.35em" textAnchor="end" className="tabular fill-ink-3 text-[10px]">{bands ? fmtZ(tk).replace(".00", "") : fmtTick(tk)}</text>
        </g>
      ))}
      {yearTicks.filter((_, n) => n % every === 0).map((j) => (
        <text key={j} x={x(j)} y={height - 2} textAnchor="middle" className="tabular fill-ink-3 text-[9px]">{dates[j].slice(0, 4)}</text>
      ))}
      {zeroFill && series.map((s, n) => {
        const ar = area<number>().defined((j) => isNum(s.v[j])).x((j) => x(j)).y0(y(0)).y1((j) => y(s.v[j]))(pts) ?? "";
        return (
          <g key={`a${n}`}>
            <clipPath id={`up${n}${idx[0]}`}><rect x={0} y={0} width={width} height={y(0)} /></clipPath>
            <clipPath id={`dn${n}${idx[0]}`}><rect x={0} y={y(0)} width={width} height={height} /></clipPath>
            <path d={ar} fill={DIV.pos} fillOpacity={0.3} clipPath={`url(#up${n}${idx[0]})`} />
            <path d={ar} fill={DIV.neg} fillOpacity={0.3} clipPath={`url(#dn${n}${idx[0]})`} />
          </g>
        );
      })}
      {series.map((s, n) => {
        const d = line<number>().defined((j) => isNum(s.v[j])).x((j) => x(j)).y((j) => y(s.v[j]))(pts) ?? "";
        return <motion.path key={`${n}${idx[0]}`} d={d} fill="none" stroke={s.color} strokeWidth={s.w} strokeDasharray={s.dash} strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ duration: 0.7, ease: "easeOut", delay: n * 0.06 }} />;
      })}
      {asOf >= idx[0] && asOf <= idx[idx.length - 1] && (
        <line x1={x(asOf)} x2={x(asOf)} y1={2} y2={height - 14} stroke="var(--color-accent)" strokeWidth={1.25} strokeDasharray="2 3" />
      )}
      {hi != null && (
        <>
          <line x1={x(hi)} x2={x(hi)} y1={2} y2={height - 14} stroke="var(--color-ink)" strokeOpacity={0.5} pointerEvents="none" />
          {series.map((s, n) => isNum(s.v[hi]) && (
            <circle key={n} cx={x(hi)} cy={y(s.v[hi])} r={3.5} fill={s.color} stroke="var(--color-bg)" strokeWidth={2} pointerEvents="none" />
          ))}
          <text x={x(hi) > width - 150 ? x(hi) - 8 : x(hi) + 8} y={12} textAnchor={x(hi) > width - 150 ? "end" : "start"} className="tabular fill-ink text-[10.5px] font-medium" pointerEvents="none">
            {dates[hi]} {series.slice().reverse().map((s) => `${compact ? "" : s.label + " "}${isNum(s.v[hi]) ? fmtTick(s.v[hi]) : "n/a"}`).join("  ")}
          </text>
        </>
      )}
    </svg>
  );
}
