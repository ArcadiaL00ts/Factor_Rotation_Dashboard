import { motion } from "motion/react";
import { TINT } from "../lib/colors";
import { fmtDate, fmtNum, fmtSignedNum, ordinal, tone, toneClass } from "../lib/format";
import type { Model } from "../lib/model";
import { spring } from "../lib/motion";
import { isNum } from "../lib/stats";
import { macroStats } from "../lib/view";
import { Panel, Sparkline } from "./ui";

const unitFmt = (unit: string, x: number) => (unit === "index" ? fmtNum(x, 1) : `${fmtNum(x, 2)}${unit === "%" ? "%" : ""}`);
const unitLabel = (unit: string) => (unit === "pp" ? "percentage points" : unit === "%" ? "percent" : "index level");

/** The macro backdrop: four FRED series as stat tiles. No regime model, just the readings. */
export function MacroBackdrop({ model, asOf, index }: { model: Model; asOf: number; index: number }) {
  const iso = model.dates[asOf];
  return (
    <Panel index={index} emblem="dial" tint={TINT.macro} title="Macro Backdrop"
      subtitle="Four rates and spreads that tend to move factor leadership, with where each sits in its 3-year range">
      {!model.macro.length ? (
        <p className="py-4 text-sm text-ink-2">No FRED data yet. Use Refresh data, or run <code className="tabular">npm run fetch</code>.</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {model.macro.map((m, k) => {
            const s = macroStats(m, iso);
            return (
              <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring.gentle, delay: k * 0.05 }}
                className="rounded-xl border border-line bg-surface-2 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-ink">{m.name}</div>
                    <div className="text-[11px] text-ink-3">{m.short}, FRED {m.id}</div>
                  </div>
                  {s && <Sparkline values={s.spark} color="var(--color-ink-2)" width={84} height={30} label={`${m.name}, last 12 months`} />}
                </div>
                {s ? (
                  <>
                    <div className="mt-2 flex items-end gap-3">
                      <span className="tabular text-2xl font-semibold leading-none text-ink" title={unitLabel(m.unit)}>{unitFmt(m.unit, s.value)}</span>
                      <span className={`tabular text-xs font-medium ${toneClass(tone(s.chg1m))}`} title="Change over the last month">
                        {fmtSignedNum(s.chg1m, m.unit === "index" ? 1 : 2)} 1M
                      </span>
                    </div>
                    <div className="mt-2.5">
                      <div className="relative h-1.5 rounded-full bg-surface-3" aria-hidden>
                        {isNum(s.pct3y) && <motion.span initial={false} animate={{ left: `${s.pct3y}%` }} transition={spring.soft}
                          className="absolute top-1/2 h-3 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink" />}
                      </div>
                      <div className="mt-1 flex justify-between text-[10px] text-ink-3">
                        <span>3-year low</span>
                        <span className="tabular text-ink-2">{isNum(s.pct3y) ? `${ordinal(s.pct3y)} percentile` : "n/a"}</span>
                        <span>high</span>
                      </div>
                    </div>
                    <p className="mt-2 text-[11px] leading-snug text-ink-2">{m.why}. <span className="text-ink-3">As of {fmtDate(s.date)}.</span></p>
                  </>
                ) : <p className="mt-2 text-xs text-ink-3">No reading on or before this date.</p>}
              </motion.div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
