import { motion } from "motion/react";
import { useMemo } from "react";
import { TINT, withAlpha } from "../lib/colors";
import { fmtZ, tone, toneClass } from "../lib/format";
import type { FactorSeries, Model } from "../lib/model";
import { spring } from "../lib/motion";
import { isNum } from "../lib/stats";
import { changeAt, sessionFor, signalAt, smoothAt, summarize } from "../lib/view";
import { Panel, Sparkline, Swatch, useFactorTarget } from "./ui";

/** Summary first: a plain-language read plus three stat tiles. */
export function FactorPulse({ model, asOf, index }: { model: Model; asOf: number; index: number }) {
  const lines = useMemo(() => summarize(model, asOf), [model, asOf]);
  const live = model.factors.filter((f) => f.def.group !== "Academic" && isNum(smoothAt(f, asOf)));
  const byTilt = [...live].sort((a, b) => smoothAt(b, asOf) - smoothAt(a, asOf));
  const cheapest = [...live].filter((f) => isNum(signalAt(f, "cheap", asOf)))
    .sort((a, b) => signalAt(b, "cheap", asOf) - signalAt(a, "cheap", asOf))[0];

  return (
    <Panel index={index} emblem="shard" tint={TINT.pulse} title="Factor Pulse"
      subtitle="The current read across style factors, sectors and unusual factors (5-session smoothed tilt)">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="space-y-2 text-[15px] leading-relaxed text-ink" aria-live="polite">
          {lines.map((l, i) => (
            <motion.p key={l} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring.gentle, delay: i * 0.05 }}
              className={i === 0 ? "text-[17px] font-medium" : "text-ink-2"}>{l}</motion.p>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {byTilt[0] && <StatTile model={model} f={byTilt[0]} asOf={asOf} label="Strongest tilt" kind="tilt" />}
          {byTilt.length > 1 && <StatTile model={model} f={byTilt.at(-1)!} asOf={asOf} label="Weakest tilt" kind="tilt" />}
          {cheapest && <StatTile model={model} f={cheapest} asOf={asOf} label="Cheapest" kind="cheap" />}
        </div>
      </div>
    </Panel>
  );
}

function StatTile({ model, f, asOf, label, kind }: { model: Model; f: FactorSeries; asOf: number; label: string; kind: "tilt" | "cheap" }) {
  const value = kind === "tilt" ? smoothAt(f, asOf) : signalAt(f, "cheap", asOf);
  const chg = kind === "tilt" ? changeAt(f, asOf, 21) : NaN;
  const t = sessionFor(f, asOf);
  const arr = kind === "tilt" ? f.smooth : f.sig.zCheap;
  const spark = arr.slice(Math.max(f.first, t - 125), t + 1);
  const target = useFactorTarget(f.def.id, `${f.def.name}: ${label.toLowerCase()} ${fmtZ(value)}. Open detail`);
  const c = f.def.color;
  const track = (e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  };
  return (
    <motion.button {...target.props}
      onMouseMove={track}
      animate={{ opacity: target.dim ? 0.55 : 1 }}
      whileTap={{ scale: 0.98 }} transition={spring.soft}
      style={{
        "--c": c,
        "--c-glow": withAlpha(c, 0.16),
        "--c-grid": withAlpha(c, 0.1),
        "--c-edge": withAlpha(c, 0.45),
      } as React.CSSProperties}
      className="tech-tile group relative cursor-pointer overflow-hidden rounded-2xl p-3 text-left">
      <span aria-hidden className="tech-tile-grid" />
      <span aria-hidden className="tech-tile-glow" />
      <div className="relative">
      <div className="text-[11px] font-medium uppercase tracking-wider text-ink-3 transition-colors duration-300 group-hover:text-ink-2">{label}</div>
      <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-ink">
        <Swatch color={c} />
        <span className="truncate">{f.def.short}</span>
      </div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <div>
          <div className={`tabular text-2xl font-semibold leading-none ${toneClass(tone(value))}`}>{fmtZ(value)}</div>
          <div className="mt-1 text-[11px] text-ink-3">
            {kind === "tilt" ? <>1M change <span className={`tabular ${toneClass(tone(chg))}`}>{fmtZ(chg)}</span></> : "cheapness z-score"}
          </div>
        </div>
        <Sparkline values={spark} color={c} width={64} height={28} label={`${f.def.short} ${kind === "tilt" ? "tilt" : "cheapness"}, last 6 months`} />
      </div>
      </div>
    </motion.button>
  );
}
