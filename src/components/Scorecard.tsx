import { motion } from "motion/react";
import { scaleLinear } from "d3-scale";
import { useMemo, useState } from "react";
import { PERIOD_INK, TINT } from "../lib/colors";
import { fmtDate, fmtRet, tone } from "../lib/format";
import type { FactorSeries, Model } from "../lib/model";
import { spring } from "../lib/motion";
import { isNum } from "../lib/stats";
import { factorsIn, periodReturn, PERIOD_LABEL, PERIODS, sessionFor, type Period } from "../lib/view";
import type { BoardGroup } from "./SignalBoard";
import { FloatingTip, Panel, Segmented, Swatch, TipRow, TipTitle, useDash, useWidth } from "./ui";

const ROW = 40, LABEL = 128, VALUE = 58;
const OTHER_INK = PERIOD_INK;

/** Residual (beta-adjusted) factor returns over four horizons, sorted by the highlighted one. */
export function Scorecard({ model, asOf, group, index }: { model: Model; asOf: number; group: BoardGroup; index: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hl, setHl] = useState<Period>("1Y");
  const [tip, setTip] = useState<{ f: FactorSeries; y: number } | null>(null);
  const { hoverId, setHoverId, openFactor } = useDash();

  const rows = useMemo(() => factorsIn(model, group)
    .map((f) => ({ f, r: Object.fromEntries(PERIODS.map((p) => [p, periodReturn(model, f, asOf, p)])) as Record<Period, number> }))
    .filter((x) => PERIODS.some((p) => isNum(x.r[p])))
    .sort((a, b) => (isNum(b.r[hl]) ? b.r[hl] : -Infinity) - (isNum(a.r[hl]) ? a.r[hl] : -Infinity)), [model, group, asOf, hl]);

  const ext = Math.max(0.02, ...rows.flatMap((x) => PERIODS.map((p) => Math.abs(x.r[p]))).filter(isNum)) * 1.05;
  const x = scaleLinear().domain([-ext, ext]).range([LABEL, Math.max(LABEL + 40, width - VALUE)]);
  const x0 = x(0);
  const others = PERIODS.filter((p) => p !== hl);
  const height = rows.length * ROW + 24;

  return (
    <Panel index={index} emblem="bars" tint={TINT.score} title="Factor Scorecard"
      subtitle={`Which factors are working: residual return after removing market beta, ${group === "All" ? "all groups" : group.toLowerCase()} factors`}
      actions={<Segmented<Period> label="Highlighted period" size="xs" value={hl} onChange={setHl} options={PERIODS.map((p) => ({ value: p, label: p, title: PERIOD_LABEL[p] }))} />}
      footer={
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="flex items-center gap-1.5"><span className="h-2 w-4 rounded-sm bg-ink-2" />{PERIOD_LABEL[hl]} (factor color, sorted)</span>
          {others.map((p, i) => (
            <span key={p} className="flex items-center gap-1.5"><span className="h-1 w-4 rounded-sm" style={{ background: OTHER_INK[i] }} />{PERIOD_LABEL[p]}</span>
          ))}
          <span className="text-ink-3">As of {fmtDate(model.dates[asOf])}</span>
        </div>
      }>
      <div ref={ref} className="relative" onMouseLeave={() => { setTip(null); setHoverId(null); }}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={`Factor returns, sorted by ${PERIOD_LABEL[hl]}`} className="block">
            {x.ticks(5).map((t) => (
              <g key={t}>
                <line x1={x(t)} x2={x(t)} y1={0} y2={height - 20} stroke={t === 0 ? "var(--color-axis)" : "var(--color-grid)"} />
                <text x={x(t)} y={height - 6} textAnchor="middle" className="tabular fill-ink-3 text-[10px]">{fmtRet(t, 0)}</text>
              </g>
            ))}
            {rows.map(({ f, r }, k) => {
              const y0 = k * ROW + 6;
              const active = hoverId === f.def.id;
              const dim = hoverId != null && !active;
              const bar = (p: Period, y: number, h: number, fill: string) => {
                const v = r[p];
                if (!isNum(v)) return null;
                const x1 = x(v);
                return <motion.rect key={p} initial={{ x: x0, width: 0 }} animate={{ x: Math.min(x0, x1), width: Math.max(1, Math.abs(x1 - x0)) }}
                  transition={spring.soft} y={y} height={h} rx={Math.min(2, h / 2)} fill={fill} />;
              };
              return (
                <motion.g key={f.def.id} initial={false} animate={{ opacity: dim ? 0.35 : 1, y: 0 }}
                  role="button" tabIndex={0} aria-label={`${f.def.name}: ${PERIOD_LABEL[hl]} ${fmtRet(r[hl])}. Open detail`}
                  onMouseEnter={() => { setHoverId(f.def.id); setTip({ f, y: y0 + ROW }); }}
                  onFocus={() => { setHoverId(f.def.id); setTip({ f, y: y0 + ROW }); }}
                  onBlur={() => { setHoverId(null); setTip(null); }}
                  onClick={() => openFactor(f.def.id)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openFactor(f.def.id); } }}
                  className="cursor-pointer outline-none">
                  <rect x={0} y={y0 - 3} width={width} height={ROW - 2} rx={8} fill={active ? "var(--color-surface-3)" : "transparent"} />
                  <foreignObject x={4} y={y0} width={LABEL - 10} height={ROW - 8}>
                    <div className="flex h-full items-center gap-1.5 text-[12px] font-medium text-ink">
                      <Swatch color={f.def.color} /><span className="truncate">{f.def.short}</span>
                    </div>
                  </foreignObject>
                  {bar(hl, y0 + 2, 10, f.def.color)}
                  {others.map((p, i) => bar(p, y0 + 15 + i * 5, 3, OTHER_INK[i]))}
                  <text x={width - 4} y={y0 + 7} dy="0.35em" textAnchor="end"
                    className={`tabular text-[11px] font-semibold ${tone(r[hl]) === "pos" ? "fill-pos" : tone(r[hl]) === "neg" ? "fill-neg" : "fill-ink"}`}>{fmtRet(r[hl])}</text>
                </motion.g>
              );
            })}
          </svg>
        )}
        <FloatingTip show={!!tip} x={x0} y={tip?.y ?? 0} containerWidth={width} width={220}>
          {tip && (
            <>
              <TipTitle color={tip.f.def.color} title={tip.f.def.name} sub={fmtDate(model.dates[sessionFor(tip.f, asOf)], { month: "short", day: "numeric", year: "numeric" })} />
              {PERIODS.map((p) => { const v = periodReturn(model, tip.f, asOf, p); return <TipRow key={p} label={PERIOD_LABEL[p]} value={fmtRet(v)} tone={tone(v)} />; })}
              <div className="mt-1.5 text-[10px] text-ink-3">
                {tip.f.def.group === "Academic" ? "Ken French factor return" : `${tip.f.def.long}${tip.f.def.short_ ? ` minus ${tip.f.def.short_}` : ""}`}{tip.f.def.betaAdjust ? ", beta adjusted" : ", not beta adjusted"}
              </div>
            </>
          )}
        </FloatingTip>
      </div>
    </Panel>
  );
}
