import { motion } from "motion/react";
import { useMemo, useRef, useState } from "react";
import { DIV, DIVERGING_STOPS, TINT, diverging, inkOn } from "../lib/colors";
import { fmtDate, fmtPctAbs, fmtX, fmtZ, tone } from "../lib/format";
import type { FactorSeries, Model } from "../lib/model";
import { spring } from "../lib/motion";
import { WINDOWS } from "../lib/signals";
import { isNum } from "../lib/stats";
import { GROUPS, type Group } from "../lib/universe";
import { at, changeAt, factorsIn, naReason, sessionFor, signalAt, smoothAt, type SignalCol } from "../lib/view";
import { FloatingTip, NA, Panel, Segmented, Swatch, TipRow, TipTitle, useDash, useWidth } from "./ui";

export type BoardGroup = Group | "All";
type SortKey = "tilt" | "mom" | "trend" | "cheap";

const COLS: { key: SignalCol; label: string; help: string }[] = [
  { key: "mom", label: "Momentum", help: "12-month residual return skipping the latest month, as a 3-year z-score" },
  { key: "trend", label: "Trend", help: "Share of 6 trend checks that are up (vs 50 and 200-session averages, 1, 3, 6 and 12-month change), as a 3-year z-score" },
  { key: "cheap", label: "Cheapness", help: "How far the factor sits below its 5-year path (a price-based stand-in for a valuation spread). Positive means cheap" },
  { key: "vol", label: "Volatility", help: "Annualised volatility of residual returns over 63 sessions, and its ratio to the 3-year normal" },
];

type Tip = { f: FactorSeries; col: SignalCol | "tilt" | "name"; x: number; y: number };

export function SignalBoard({ model, asOf, group, setGroup, index }: {
  model: Model; asOf: number; group: BoardGroup; setGroup: (g: BoardGroup) => void; index: number;
}) {
  const { hoverId, setHoverId, openFactor } = useDash();
  const [sort, setSort] = useState<SortKey>("tilt");
  const [tip, setTip] = useState<Tip | null>(null);
  const wrap = useRef<HTMLDivElement>(null);

  const rows = useMemo(() => {
    const v = (f: FactorSeries) => (sort === "tilt" ? smoothAt(f, asOf) : signalAt(f, sort, sessionFor(f, asOf)));
    return [...factorsIn(model, group)].sort((a, b) => {
      const x = v(a), y = v(b);
      if (!isNum(x) && !isNum(y)) return 0;
      if (!isNum(x)) return 1;
      if (!isNum(y)) return -1;
      return y - x;
    });
  }, [model, group, sort, asOf]);

  const ext = Math.max(2, Math.ceil(Math.max(...rows.flatMap((f) => [smoothAt(f, asOf), smoothAt(f, asOf) - changeAt(f, asOf, 21), smoothAt(f, asOf) - changeAt(f, asOf, 126)]).filter(isNum).map(Math.abs), 0)));
  const frenchThrough = model.sources.french?.through;

  const showTip = (e: React.MouseEvent | React.FocusEvent, f: FactorSeries, col: Tip["col"]) => {
    const box = wrap.current?.getBoundingClientRect();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (box) setTip({ f, col, x: r.left - box.left + r.width / 2, y: r.bottom - box.top + 4 });
  };

  return (
    <Panel index={index} emblem="tiles" tint={TINT.board} title="Signal Board"
      subtitle={`Each factor's signals as z-scores vs its own history, ranked by ${sort === "tilt" ? "tilt" : COLS.find((c) => c.key === sort)!.label.toLowerCase()}`}
      actions={
        <>
          <Segmented<BoardGroup> label="Factor group" size="xs" value={group} onChange={setGroup}
            options={(["All", ...GROUPS] as BoardGroup[]).map((g) => ({ value: g, label: g === "Academic" ? "Fama-French Five-Factor" : g }))} />
          <Segmented<SortKey> label="Sort by" size="xs" value={sort} onChange={setSort}
            options={[{ value: "tilt", label: "Tilt" }, { value: "mom", label: "Mom" }, { value: "trend", label: "Trend" }, { value: "cheap", label: "Cheap" }]} />
        </>
      }
      footer={
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <span className="flex items-center gap-2">
            <span className="tabular text-ink-3">{"−"}3</span>
            <span className="h-2 w-28 rounded-full" style={{ background: `linear-gradient(90deg, ${DIVERGING_STOPS.join(",")})` }} aria-hidden />
            <span className="tabular text-ink-3">+3</span>
            <span>disfavored, neutral, favored</span>
          </span>
          <span className="flex items-center gap-1.5"><Marker kind="1M" /> tilt 1 month ago</span>
          <span className="flex items-center gap-1.5"><Marker kind="6M" /> tilt 6 months ago</span>
          {frenchThrough && (group === "All" || group === "Academic") && (
            <span className="text-ink-3">Fama-French rows: Ken French data through {fmtDate(frenchThrough)}</span>
          )}
        </div>
      }>
      <div ref={wrap} className="relative" onMouseLeave={() => setTip(null)}>
        <div className="overflow-x-auto pb-1">
          <div role="table" aria-label="Signal Board" className="min-w-[760px]">
            <div role="row" className="grid grid-cols-[minmax(170px,1.3fr)_repeat(4,minmax(78px,0.62fr))_minmax(220px,1.6fr)] gap-1.5 px-1 pb-2 text-[11px] font-medium text-ink-3">
              <span role="columnheader">Factor</span>
              {COLS.map((c) => <span role="columnheader" key={c.key} title={c.help} className="cursor-help text-center">{c.label}</span>)}
              <span role="columnheader" title="Composite of momentum (40%), trend (30%) and cheapness (30%), scaled by volatility, 5-session smoothed" className="cursor-help text-center">Tilt (risk-weighted)</span>
            </div>
            {rows.map((f, rank) => {
              const t = sessionFor(f, asOf);
              const active = hoverId === f.def.id;
              const dim = hoverId != null && !active;
              const stale = f.def.group === "Academic" && asOf > f.last;
              return (
                <motion.div layout="position" key={f.def.id} role="row" tabIndex={0}
                  aria-label={`${f.def.name}, tilt ${fmtZ(smoothAt(f, asOf))}. Press Enter for detail`}
                  transition={spring.soft}
                  animate={{ opacity: dim ? 0.45 : 1 }}
                  onMouseEnter={() => setHoverId(f.def.id)} onMouseLeave={() => setHoverId(null)}
                  onFocus={() => setHoverId(f.def.id)} onBlur={() => setHoverId(null)}
                  onClick={() => openFactor(f.def.id)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openFactor(f.def.id); } }}
                  className={`grid cursor-pointer grid-cols-[minmax(170px,1.3fr)_repeat(4,minmax(78px,0.62fr))_minmax(220px,1.6fr)] items-center gap-1.5 rounded-lg px-1 py-[3px] ${active ? "bg-surface-3" : "hover:bg-surface-2"}`}>
                  <div role="cell" className="flex min-w-0 items-center gap-2" onMouseEnter={(e) => showTip(e, f, "name")}>
                    <span className="tabular w-5 text-right text-[11px] text-ink-3">{rank + 1}</span>
                    <Swatch color={f.def.color} />
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-ink">{f.def.name}</div>
                      <div className="truncate text-[11px] text-ink-3">
                        {f.def.group === "Academic" ? `Ken French${stale ? `, as of ${fmtDate(model.dates[f.last], { month: "short", day: "numeric" })}` : ""}` : `${f.def.long}${f.def.short_ ? ` vs ${f.def.short_}` : ", long/short"}`}
                      </div>
                    </div>
                  </div>
                  {COLS.map((c) => <SignalCell key={c.key} model={model} f={f} col={c.key} t={t} onTip={(e) => showTip(e, f, c.key)} />)}
                  <div role="cell" onMouseEnter={(e) => showTip(e, f, "tilt")}>
                    <TiltBar f={f} asOf={asOf} ext={ext} reason={naReason(model, f, "tilt", t)} />
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
        <FloatingTip show={!!tip} x={tip?.x ?? 0} y={tip?.y ?? 0} containerWidth={wrap.current?.clientWidth ?? 800} width={260}>
          {tip && <BoardTip model={model} tip={tip} asOf={asOf} />}
        </FloatingTip>
      </div>
    </Panel>
  );
}

function SignalCell({ model, f, col, t, onTip }: { model: Model; f: FactorSeries; col: SignalCol; t: number; onTip: (e: React.MouseEvent) => void }) {
  const v = signalAt(f, col, t);
  if (col === "vol") {
    const ratio = at(f, f.sig.volRatio, t);
    return (
      <div role="cell" onMouseEnter={onTip} className="flex h-9 flex-col items-center justify-center rounded-md bg-surface-2 leading-tight">
        {isNum(v) ? (
          <>
            <span className="tabular text-[12px] font-medium text-ink">{fmtPctAbs(v)}</span>
            <span className={`tabular text-[10px] ${ratio > 1.5 ? "text-warn" : "text-ink-3"}`}>{fmtX(ratio, 1)} normal</span>
          </>
        ) : <NA reason={naReason(model, f, "vol", t)} />}
      </div>
    );
  }
  return (
    <div role="cell" onMouseEnter={onTip} className="grid h-9 place-items-center rounded-md transition-colors duration-300"
      style={{ background: diverging(v), color: inkOn(v) }}>
      {isNum(v) ? <span className="tabular text-[12px] font-semibold">{fmtZ(v)}</span> : <NA reason={naReason(model, f, col, t)} />}
    </div>
  );
}

function Marker({ kind, x, y }: { kind: "1M" | "6M"; x?: number; y?: number }) {
  if (x == null) {
    return (
      <svg width={12} height={12} viewBox="-6 -6 12 12" aria-hidden>
        {kind === "1M" ? <circle r={3.6} fill="none" stroke="var(--color-ink)" strokeWidth={1.5} /> : <path d="M0-4.2L4.2 0 0 4.2-4.2 0z" fill="none" stroke="var(--color-ink-2)" strokeWidth={1.4} />}
      </svg>
    );
  }
  return kind === "1M"
    ? <motion.circle initial={false} animate={{ cx: x, cy: y }} transition={spring.soft} r={3.6} fill="var(--color-surface)" stroke="var(--color-ink)" strokeWidth={1.5} />
    : <motion.path initial={false} animate={{ x, y }} transition={spring.soft} d="M0-4.2L4.2 0 0 4.2-4.2 0z" fill="var(--color-surface)" stroke="var(--color-ink-2)" strokeWidth={1.4} />;
}

/** Diverging bar from 0 for the smoothed tilt, plus where it stood 1 and 6 months ago. */
function TiltBar({ f, asOf, ext, reason }: { f: FactorSeries; asOf: number; ext: number; reason: string }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const v = smoothAt(f, asOf);
  const m1 = v - changeAt(f, asOf, 21), m6 = v - changeAt(f, asOf, 126);
  const H = 36, pad = 44;
  const x = (z: number) => W / 2 + (Math.max(-ext, Math.min(ext, z)) / ext) * (W / 2 - pad);
  if (!isNum(v)) return <div className="grid h-9 place-items-center"><NA reason={reason} /></div>;
  const x0 = x(0), x1 = x(v);
  const fill = v >= 0 ? DIV.pos : DIV.neg;
  return (
    <div ref={ref} className="h-9 w-full">
    {W > 0 && <svg width={W} height={H} className="block" aria-hidden>
      <line x1={x0} x2={x0} y1={2} y2={H - 2} stroke="var(--color-axis)" />
      <motion.rect initial={false} animate={{ x: Math.min(x0, x1), width: Math.max(1.5, Math.abs(x1 - x0)) }}
        transition={spring.soft} y={H / 2 - 5} height={10} rx={3} fill={fill} />
      {isNum(m6) && <Marker kind="6M" x={x(m6)} y={H / 2} />}
      {isNum(m1) && <Marker kind="1M" x={x(m1)} y={H / 2} />}
      <text x={v >= 0 ? Math.max(x1, isNum(m1) ? x(m1) : x1, isNum(m6) ? x(m6) : x1) + 7 : Math.min(x1, isNum(m1) ? x(m1) : x1, isNum(m6) ? x(m6) : x1) - 7}
        y={H / 2} dy="0.35em" textAnchor={v >= 0 ? "start" : "end"} className="tabular fill-ink text-[11px] font-semibold">{fmtZ(v)}</text>
    </svg>}
    </div>
  );
}

function BoardTip({ model, tip, asOf }: { model: Model; tip: Tip; asOf: number }) {
  const { f, col } = tip;
  const t = sessionFor(f, asOf);
  const sub = fmtDate(model.dates[t], { month: "short", day: "numeric", year: "numeric" });
  if (col === "name") {
    return (
      <>
        <TipTitle color={f.def.color} title={f.def.name} sub={f.def.group} />
        <p className="text-ink-2">{f.def.blurb}.</p>
        <TipRow label="History from" value={f.first >= 0 ? fmtDate(model.dates[f.first]) : "n/a"} />
        <TipRow label="Beta to SPY (1 year)" value={fmtZ(at(f, f.beta, t))} />
        <div className="mt-1.5 text-[10px] text-ink-3">Click the row for the full history</div>
      </>
    );
  }
  if (col === "tilt") {
    const v = smoothAt(f, asOf);
    return (
      <>
        <TipTitle color={f.def.color} title={`${f.def.short} tilt`} sub={sub} />
        <TipRow label="Smoothed tilt" value={fmtZ(v)} tone={tone(v)} />
        <TipRow label="Daily tilt" value={fmtZ(at(f, f.tilt, t))} tone={tone(at(f, f.tilt, t))} />
        <TipRow label="Composite (before vol scaling)" value={fmtZ(at(f, f.sig.composite, t))} />
        <TipRow label="Change, 1 month" value={fmtZ(changeAt(f, asOf, 21))} tone={tone(changeAt(f, asOf, 21))} />
        <TipRow label="Change, 6 months" value={fmtZ(changeAt(f, asOf, 126))} tone={tone(changeAt(f, asOf, 126))} />
      </>
    );
  }
  const c = COLS.find((x) => x.key === col)!;
  const v = signalAt(f, col, t);
  return (
    <>
      <TipTitle color={f.def.color} title={`${f.def.short}: ${c.label}`} sub={sub} />
      {col === "vol" ? (
        <>
          <TipRow label="Volatility (63 sessions)" value={fmtPctAbs(v)} />
          <TipRow label="vs 3-year normal" value={fmtX(at(f, f.sig.volRatio, t), 2)} />
          <TipRow label="Skew (1 year)" value={fmtZ(at(f, f.sig.skew, t))} />
        </>
      ) : (
        <>
          <TipRow label="z-score" value={isNum(v) ? fmtZ(v) : "n/a"} tone={tone(v)} />
          {col === "mom" && <TipRow label="Raw: 12-1 month return" value={fmtZ(at(f, f.sig.momRaw, t) * 100) + "%"} />}
          {col === "trend" && <TipRow label="Raw: trend checks" value={isNum(at(f, f.sig.trendRaw, t)) ? `${Math.round(((at(f, f.sig.trendRaw, t) + 1) / 2) * 6)} of 6 up` : "n/a"} />}
          {col === "cheap" && <TipRow label="Window" value={`${WINDOWS.cheap / 252} years`} />}
        </>
      )}
      <p className="mt-1.5 text-[11px] leading-snug text-ink-3">{isNum(v) ? c.help : naReason(model, f, col, t)}</p>
    </>
  );
}
