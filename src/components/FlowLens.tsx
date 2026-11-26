import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { DIV, TINT } from "../lib/colors";
import { fmtMoney, fmtNum, fmtPctSigned, fmtX, tone, toneClass } from "../lib/format";
import { flowAt, type FlowSeries, type Model } from "../lib/model";
import { spring } from "../lib/motion";
import { isNum } from "../lib/stats";
import { LIQUIDITY_MIN } from "../lib/universe";
import { NA, Panel, Segmented, Swatch, useDash } from "./ui";

type Metric = "flow" | "rvol" | "volRsi" | "shareDev";
const METRICS: Record<Metric, { label: string; title: string; get: (f: FlowSeries, t: number) => number; fmt: (x: number) => string; mid: number; span: number }> = {
  flow: { label: "Flow Score", title: "Composite of relative volume, volume RSI, up/down volume and rotation momentum (0 to 100)", get: (f, t) => f.flow[t], fmt: (x) => fmtNum(x, 0), mid: 50, span: 50 },
  rvol: { label: "RVOL", title: "Relative volume: today's volume vs the prior 20-session average", get: (f, t) => f.rvol[t], fmt: (x) => fmtX(x), mid: 1, span: 1 },
  volRsi: { label: "Volume RSI", title: "14-session relative strength index of volume: is participation expanding (above 50) or drying up?", get: (f, t) => f.volRsi[t], fmt: (x) => fmtNum(x, 0), mid: 50, span: 50 },
  shareDev: { label: "Share shift", title: "This ETF's share of the group's dollar volume vs its 60-session norm", get: (f, t) => f.shareDev[t], fmt: (x) => fmtPctSigned(x), mid: 0, span: 60 },
};

/** Where real money is participating, for ETFs liquid enough for volume to mean something. */
export function FlowLens({ model, asOf, index }: { model: Model; asOf: number; index: number }) {
  const [metric, setMetric] = useState<Metric>("flow");
  const { hoverId, setHoverId, openFactor } = useDash();
  const { liquid, thin } = useMemo(() => flowAt(model, asOf), [model, asOf]);
  const M = METRICS[metric];
  const rows = [...liquid].sort((a, b) => (isNum(M.get(b, asOf)) ? M.get(b, asOf) : -Infinity) - (isNum(M.get(a, asOf)) ? M.get(a, asOf) : -Infinity));

  return (
    <Panel index={index} emblem="wave" tint={TINT.flow} title="Flow Lens"
      subtitle={`Participation, not direction: heavy volume means activity, not that the factor is winning. Ranked by ${M.label}`}
      actions={<Segmented<Metric> label="Flow metric" size="xs" value={metric} onChange={setMetric}
        options={(Object.keys(METRICS) as Metric[]).map((k) => ({ value: k, label: METRICS[k].label, title: METRICS[k].title }))} />}
      footer={thin.length ? (
        <div>
          <span className="font-medium text-ink-2">Too thin for volume signals</span> (60-session average below {fmtMoney(LIQUIDITY_MIN)} a day):{" "}
          {thin.map((f, i) => <span key={f.ticker} className="tabular">{i > 0 && ", "}{f.ticker} {fmtMoney(f.dollar60[asOf])}</span>)}
        </div>
      ) : undefined}>
      <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)_repeat(3,minmax(44px,0.45fr))] items-center gap-x-3 px-1 pb-2 text-[11px] font-medium text-ink-3">
        <span>ETF</span><span title={M.title} className="cursor-help">{M.label}</span>
        {(Object.keys(METRICS) as Metric[]).filter((k) => k !== metric).slice(0, 3).map((k) => (
          <span key={k} title={METRICS[k].title} className="cursor-help text-right">{METRICS[k].label}</span>
        ))}
      </div>
      <div className="max-h-[440px] space-y-0.5 overflow-y-auto pr-1">
        {rows.map((f) => {
          const fac = model.byId[f.factorId];
          const v = M.get(f, asOf);
          const a = isNum(v) ? Math.max(-1, Math.min(1, (v - M.mid) / M.span)) : 0;
          const active = hoverId === f.factorId;
          const dim = hoverId != null && !active;
          return (
            <motion.button layout="position" key={f.ticker} transition={spring.soft}
              animate={{ opacity: dim ? 0.4 : 1 }}
              onMouseEnter={() => setHoverId(f.factorId)} onMouseLeave={() => setHoverId(null)}
              onFocus={() => setHoverId(f.factorId)} onBlur={() => setHoverId(null)}
              onClick={() => openFactor(f.factorId)}
              aria-label={`${f.ticker}: ${M.label} ${M.fmt(v)}. Open ${fac.def.name} detail`}
              title={`${f.ticker} (${fac.def.name}). 60-session average dollar volume ${fmtMoney(f.dollar60[asOf])}`}
              className={`grid w-full cursor-pointer grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)_repeat(3,minmax(44px,0.45fr))] items-center gap-x-3 rounded-lg px-1 py-1.5 text-left ${active ? "bg-surface-3" : "hover:bg-surface-2"}`}>
              <span className="flex min-w-0 items-center gap-2">
                <Swatch color={fac.def.color} />
                <span className="text-[13px] font-semibold text-ink">{f.ticker}</span>
                <span className="truncate text-[11px] text-ink-3">{fac.def.short}</span>
              </span>
              <span className="flex items-center gap-2">
                <span className="relative h-2.5 flex-1 rounded-full bg-surface-2" aria-hidden>
                  <span className="absolute inset-y-0 left-1/2 w-px bg-axis" />
                  <motion.span initial={false} animate={{ left: a >= 0 ? "50%" : `${50 + a * 50}%`, width: `${Math.abs(a) * 50}%` }}
                    transition={spring.soft} className="absolute inset-y-0 rounded-full" style={{ background: a >= 0 ? DIV.pos : DIV.neg }} />
                </span>
                <span className={`tabular w-11 text-right text-[12px] font-semibold ${toneClass(tone(v - M.mid))}`}>{isNum(v) ? M.fmt(v) : <NA reason="Not enough volume history" />}</span>
              </span>
              {(Object.keys(METRICS) as Metric[]).filter((k) => k !== metric).slice(0, 3).map((k) => (
                <span key={k} className="tabular text-right text-[12px] text-ink-2">{METRICS[k].fmt(METRICS[k].get(f, asOf))}</span>
              ))}
            </motion.button>
          );
        })}
        {!rows.length && <p className="py-6 text-center text-sm text-ink-2">No ETF clears the liquidity gate on this date.</p>}
      </div>
    </Panel>
  );
}
