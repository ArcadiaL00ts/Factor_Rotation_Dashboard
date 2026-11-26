import { motion } from "motion/react";
import { scaleLinear } from "d3-scale";
import { useEffect, useMemo, useRef, useState } from "react";
import { QUAD_COLORS, TINT } from "../lib/colors";
import { fmtDate, fmtNum } from "../lib/format";
import type { Model } from "../lib/model";
import { spring } from "../lib/motion";
import { quadrant } from "../lib/rotation";
import { isNum } from "../lib/stats";
import { GROUPS, type Group } from "../lib/universe";
import { Button, FloatingTip, Icon, Panel, QuadrantPill, Segmented, TipRow, TipTitle, useDash, useWidth } from "./ui";

const TRAILS = { "5": 5, "10": 10, "20": 20 } as const;
type Trail = keyof typeof TRAILS;
const PAD = { l: 36, r: 14, t: 14, b: 32 };
const WINDOW = 252; // sessions the slider can scrub

/** Greedy label placement: push a label down when it would overlap one already placed. */
function placeLabels<T extends { pts: [number, number][] }>(items: T[]): (T & { ly: number })[] {
  const live = items.filter((d) => d.pts.length).map((d) => ({ ...d, hx: d.pts.at(-1)![0], ly: d.pts.at(-1)![1] - 8 }));
  const placed: { x: number; y: number }[] = [];
  for (const d of [...live].sort((a, b) => a.ly - b.ly)) {
    // A label only ever moves down, and only past a label it overlaps. The 0.01 slack matters:
    // in floating point (y + 12) - y can come out as 11.999..., which used to re-trigger the
    // same push forever and freeze the page. The pass cap is a second guard.
    let moved = true;
    for (let pass = 0; moved && pass <= placed.length; pass++) {
      moved = false;
      for (const p of placed) {
        if (Math.abs(p.x - d.hx) < 62 && Math.abs(p.y - d.ly) < 11.99) { d.ly = p.y + 12; moved = true; }
      }
    }
    placed.push({ x: d.hx, y: d.ly });
  }
  return live;
}

type Props = { model: Model; asOf: number; setAsOf: (i: number) => void; index: number };

/** Where each factor sits in its rotation cycle: relative strength trend vs its momentum. */
export function FactorOrbit({ model, asOf, setAsOf, index }: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const { hoverId, setHoverId, openFactor } = useDash();
  const [group, setGroup] = useState<Group>("Style");
  const [trail, setTrail] = useState<Trail>("10");
  const [playing, setPlaying] = useState(false);
  const [tip, setTip] = useState<{ id: string; x: number; y: number } | null>(null);
  const len = TRAILS[trail];
  const height = Math.min(480, Math.max(300, width * 0.74));
  const last = model.dates.length - 1;
  const lo = Math.max(0, last - WINDOW);

  const set = useMemo(() => model.factors.filter((f) => f.def.group === group), [model, group]);
  const from = Math.max(0, asOf - len + 1);

  // axis extent over the scrubbable window, symmetric around 100, stable while playing
  const ext = useMemo(() => {
    let mx = 1.5, my = 1.5;
    for (const f of set) for (let i = lo; i <= last; i++) {
      if (isNum(f.rsRatio[i])) mx = Math.max(mx, Math.abs(f.rsRatio[i] - 100));
      if (isNum(f.rsMom[i])) my = Math.max(my, Math.abs(f.rsMom[i] - 100));
    }
    return { x: mx * 1.08, y: my * 1.08 };
  }, [set, lo, last]);

  const x = scaleLinear().domain([100 - ext.x, 100 + ext.x]).range([PAD.l, width - PAD.r]);
  const y = scaleLinear().domain([100 - ext.y, 100 + ext.y]).range([height - PAD.b, PAD.t]);
  const cx = x(100), cy = y(100);

  const timer = useRef<number | null>(null);
  useEffect(() => {
    if (!playing) return;
    let i = asOf >= last ? lo + len : asOf;
    setAsOf(i);
    timer.current = window.setInterval(() => {
      i += 1;
      if (i > last) { setPlaying(false); return; }
      setAsOf(i);
    }, 140);
    return () => { if (timer.current) clearInterval(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  const tf = tip ? model.byId[tip.id] : null;

  return (
    <Panel index={index} emblem="orbit" tint={TINT.orbit} title="Factor Quadrant (Timelapse)"
      subtitle={`Where each ${group.toLowerCase()} factor is in its rotation cycle, ${len}-session trail`}
      actions={
        <>
          <Segmented<Group> label="Factor group" size="xs" value={group} onChange={setGroup} options={GROUPS.map((g) => ({ value: g, label: g }))} />
          <Segmented<Trail> label="Trail length" size="xs" value={trail} onChange={setTrail} options={(Object.keys(TRAILS) as Trail[]).map((k) => ({ value: k, label: `${k}D`, title: `${k}-session trail` }))} />
        </>
      }
      footer={<>Horizontal: RS-Ratio, the factor's relative strength trend (above 100 = strengthening trend). Vertical: RS-Momentum, how fast that trend is changing. Factors tend to rotate clockwise: Improving, Leading, Weakening, Lagging.</>}>
      <div className="mb-3 flex items-center gap-3">
        <Button onClick={() => setPlaying((p) => !p)} title={playing ? "Pause" : "Play the last year forward"}>
          <Icon name={playing ? "pause" : "play"} size={13} />{playing ? "Pause" : "Play"}
        </Button>
        <input type="range" min={lo + len - 1} max={last} value={Math.max(asOf, lo + len - 1)}
          onChange={(e) => { setPlaying(false); setAsOf(+e.target.value); }}
          className="h-1.5 min-w-0 flex-1 cursor-pointer" aria-label="Quadrant date (rewinds the whole dashboard)" />
        <span className="tabular w-24 shrink-0 text-right text-xs text-ink-2">{fmtDate(model.dates[asOf])}</span>
      </div>

      <div ref={wrapRef} className="relative w-full" onMouseLeave={() => { setTip(null); setHoverId(null); }}>
        {width > 0 && (
          <svg width={width} height={height} className="block select-none" role="img"
            aria-label={`Relative rotation of ${group.toLowerCase()} factors on ${model.dates[asOf]}`}>
            {([
              ["Improving", PAD.l, PAD.t, cx - PAD.l, cy - PAD.t, "start", PAD.l + 8, PAD.t + 16],
              ["Leading", cx, PAD.t, width - PAD.r - cx, cy - PAD.t, "end", width - PAD.r - 8, PAD.t + 16],
              ["Lagging", PAD.l, cy, cx - PAD.l, height - PAD.b - cy, "start", PAD.l + 8, height - PAD.b - 8],
              ["Weakening", cx, cy, width - PAD.r - cx, height - PAD.b - cy, "end", width - PAD.r - 8, height - PAD.b - 8],
            ] as const).map(([q, qx, qy, qw, qh, anchor, tx, ty]) => (
              <g key={q}>
                <rect x={qx} y={qy} width={Math.max(0, qw)} height={Math.max(0, qh)} fill={QUAD_COLORS[q]} fillOpacity={0.05} />
                <text x={tx} y={ty} textAnchor={anchor} className="fill-ink-2 text-[10px] font-semibold uppercase tracking-[0.14em]">{q}</text>
              </g>
            ))}
            <line x1={cx} x2={cx} y1={PAD.t} y2={height - PAD.b} stroke="var(--color-axis)" strokeDasharray="3 4" />
            <line x1={PAD.l} x2={width - PAD.r} y1={cy} y2={cy} stroke="var(--color-axis)" strokeDasharray="3 4" />
            {x.ticks(5).map((t) => <text key={`x${t}`} x={x(t)} y={height - PAD.b + 14} textAnchor="middle" className="tabular fill-ink-3 text-[10px]">{t}</text>)}
            {y.ticks(5).map((t) => <text key={`y${t}`} x={PAD.l - 6} y={y(t)} dy="0.35em" textAnchor="end" className="tabular fill-ink-3 text-[10px]">{t}</text>)}
            <text x={width - PAD.r} y={height - 4} textAnchor="end" className="fill-ink-3 text-[10px]">RS-Ratio</text>
            <text x={PAD.l + 4} y={PAD.t + 30} className="fill-ink-3 text-[10px]">RS-Momentum</text>

            {placeLabels(set.map((f) => {
              const pts: [number, number][] = [];
              for (let i = from; i <= asOf; i++) if (isNum(f.rsRatio[i]) && isNum(f.rsMom[i])) pts.push([x(f.rsRatio[i]), y(f.rsMom[i])]);
              return { f, pts };
            })).map(({ f, pts, ly }) => {
              const active = hoverId === f.def.id;
              const dim = hoverId != null && !active;
              const [hx, hy] = pts[pts.length - 1];
              const c = f.def.color;
              return (
                <motion.g key={f.def.id} initial={{ opacity: 0 }} animate={{ opacity: dim ? 0.14 : 1 }} transition={{ duration: 0.2 }}>
                  {pts.slice(1).map((p, j) => (
                    <motion.line key={j} initial={false} animate={{ x1: pts[j][0], y1: pts[j][1], x2: p[0], y2: p[1] }} transition={spring.soft}
                      stroke={c} strokeWidth={active ? 2.5 : 1.75} strokeLinecap="round" strokeOpacity={0.15 + (0.75 * (j + 1)) / pts.length} />
                  ))}
                  <motion.circle initial={false} animate={{ cx: hx, cy: hy, r: active ? 8 : 5.5 }} transition={spring.soft}
                    fill={c} stroke="var(--color-surface)" strokeWidth={2} />
                  {Math.abs(ly - (hy - 8)) > 3 && <line x1={hx + 4} y1={hy - 3} x2={hx + 9} y2={ly - 3} stroke="var(--color-ink-3)" strokeWidth={0.75} />}
                  <motion.text initial={false} animate={{ x: hx + 9, y: ly }} transition={spring.soft}
                    className={`text-[11px] ${active ? "fill-ink font-semibold" : "fill-ink-2 font-medium"}`}>{f.def.short}</motion.text>
                  <circle cx={hx} cy={hy} r={16} fill="transparent" className="cursor-pointer" role="button" tabIndex={0}
                    aria-label={`${f.def.name}: ${quadrant(f.rsRatio[asOf], f.rsMom[asOf]) ?? "n/a"}. Open detail`}
                    onMouseEnter={() => { setHoverId(f.def.id); setTip({ id: f.def.id, x: hx, y: hy }); }}
                    onMouseLeave={() => { setHoverId(null); setTip(null); }}
                    onFocus={() => { setHoverId(f.def.id); setTip({ id: f.def.id, x: hx, y: hy }); }}
                    onBlur={() => { setHoverId(null); setTip(null); }}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openFactor(f.def.id); } }}
                    onClick={() => openFactor(f.def.id)} />
                </motion.g>
              );
            })}
          </svg>
        )}
        {width > 0 && set.every((f) => !isNum(f.rsRatio[asOf])) && (
          <div className="absolute inset-0 grid place-items-center text-sm text-ink-2">
            No {group.toLowerCase()} factor has rotation data on this date{group === "Academic" ? " (Ken French data ends earlier)" : ""}.
          </div>
        )}
        <FloatingTip show={!!tf} x={tip?.x ?? 0} y={(tip?.y ?? 0) + 4} containerWidth={width} width={220}>
          {tf && (
            <>
              <TipTitle color={tf.def.color} title={tf.def.name} />
              <TipRow label="RS-Ratio" value={fmtNum(tf.rsRatio[asOf])} />
              <TipRow label="RS-Momentum" value={fmtNum(tf.rsMom[asOf])} />
              <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2">
                <QuadrantPill q={quadrant(tf.rsRatio[from], tf.rsMom[from])} />
                <span className="text-ink-3">to</span>
                <QuadrantPill q={quadrant(tf.rsRatio[asOf], tf.rsMom[asOf])} />
              </div>
              <div className="mt-1.5 text-[10px] text-ink-3">over the last {asOf - from + 1} sessions. Click for detail</div>
            </>
          )}
        </FloatingTip>
      </div>
    </Panel>
  );
}
