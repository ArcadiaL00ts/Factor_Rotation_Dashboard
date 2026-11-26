import { AnimatePresence, motion } from "motion/react";
import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { line } from "d3-shape";
import { scaleLinear } from "d3-scale";
import { QUAD_COLORS } from "../lib/colors";
import { toneClass, type Tone } from "../lib/format";
import { fadeUp, spring } from "../lib/motion";
import type { Quadrant } from "../lib/rotation";
import { EMBLEMS, type EmblemName } from "./emblems";

/* ---------- shared hover and selection context ---------- */
type DashCtx = {
  hoverId: string | null;
  setHoverId: (id: string | null) => void;
  openFactor: (id: string) => void;
};
export const DashContext = createContext<DashCtx>({ hoverId: null, setHoverId: () => {}, openFactor: () => {} });
export const useDash = () => useContext(DashContext);

/** Props that make any element a cross-highlighting, clickable factor target. */
export function useFactorTarget(id: string, label: string) {
  const { hoverId, setHoverId, openFactor } = useDash();
  return {
    active: hoverId === id,
    dim: hoverId != null && hoverId !== id,
    props: {
      onMouseEnter: () => setHoverId(id),
      onMouseLeave: () => setHoverId(null),
      onFocus: () => setHoverId(id),
      onBlur: () => setHoverId(null),
      onClick: () => openFactor(id),
      "aria-label": label,
    },
  };
}

/* ---------- generic stroke icons (24 grid) ---------- */
const ICONS = {
  refresh: "M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6",
  play: "M7 4l13 8-13 8z",
  pause: "M7 4h3v16H7zM14 4h3v16h-3z",
  close: "M6 6l12 12M18 6L6 18",
  arrowUp: "M12 19V5M5 12l7-7 7 7",
  arrowDown: "M12 5v14M5 12l7 7 7-7",
  info: "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20zM12 16v-5M12 8h.01",
  alert: "M12 3l10 18H2zM12 10v4M12 17.5h.01",
  history: "M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 3",
  sort: "M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4",
  book: "M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-6a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h7z",
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 16, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={ICONS[name]} />
    </svg>
  );
}

/* ---------- panel shell ---------- */
// Emblem container: a cut-corner facet (like a prism face). Its outline traces once on hover, then rests.
const FACET = "M12 2h16l10 10v16L28 38H12L2 28V12z";

export function EmblemBadge({ emblem, tint, active }: { emblem: EmblemName; tint: string; active: boolean }) {
  const Emblem = EMBLEMS[emblem];
  const gid = useId().replace(/:/g, "");
  return (
    <div className="relative grid h-10 w-10 shrink-0 place-items-center">
      <svg viewBox="0 0 40 40" className="absolute inset-0" aria-hidden>
        <defs>
          <linearGradient id={`f${gid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={tint} stopOpacity={0.22} />
            <stop offset="100%" stopColor={tint} stopOpacity={0.04} />
          </linearGradient>
        </defs>
        <path d={FACET} fill={`url(#f${gid})`} stroke={tint} strokeOpacity={0.28} strokeWidth={1} />
        <motion.path d={FACET} fill="none" stroke={tint} strokeWidth={1.4} strokeLinejoin="round" initial={false}
          animate={{ pathLength: active ? 1 : 0, opacity: active ? 0.9 : 0 }}
          transition={{ duration: active ? 0.6 : 0.25, ease: "easeOut" }} />
      </svg>
      <div className="relative"><Emblem active={active} color={tint} /></div>
    </div>
  );
}

export function Panel({
  emblem, title, subtitle, actions, children, index = 0, className = "", tint, id, footer,
}: {
  emblem: EmblemName; title: string; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode;
  index?: number; className?: string; tint: string; id?: string; footer?: ReactNode;
}) {
  const [active, setActive] = useState(false);
  return (
    <motion.section
      id={id} aria-label={title}
      variants={fadeUp} initial="hidden" animate="show" custom={index}
      onHoverStart={() => setActive(true)} onHoverEnd={() => setActive(false)}
      className={`relative min-w-0 rounded-2xl border border-line bg-surface/90 shadow-[0_1px_0_rgba(255,255,255,0.04)_inset,0_24px_48px_-28px_rgba(0,0,0,0.8)] hover:z-20 ${className}`}
    >
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3.5 sm:px-5">
        <EmblemBadge emblem={emblem} tint={tint} active={active} />
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold tracking-tight text-ink">{title}</h2>
          {subtitle && <p className="text-xs text-ink-2">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className="p-4 sm:p-5">{children}</div>
      {footer && <div className="border-t border-line px-4 py-3 text-xs text-ink-2 sm:px-5">{footer}</div>}
    </motion.section>
  );
}

/* ---------- segmented control with sliding pill ---------- */
export function Segmented<T extends string>({
  options, value, onChange, size = "sm", label,
}: { options: { value: T; label: string; title?: string }[]; value: T; onChange: (v: T) => void; size?: "sm" | "xs"; label: string }) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className="relative flex flex-wrap rounded-xl border border-line bg-surface-2 p-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <motion.button
            key={o.value} role="radio" aria-checked={active} title={o.title}
            onClick={() => onChange(o.value)} whileTap={{ scale: 0.94 }}
            className={`relative z-0 cursor-pointer rounded-lg font-medium transition-colors ${size === "sm" ? "px-3 py-1.5 text-xs" : "px-2.5 py-1 text-[11px]"} ${active ? "text-ink" : "text-ink-3 hover:text-ink-2"}`}
          >
            {active && (
              <motion.span layoutId={`pill-${id}`} transition={spring.snappy}
                className="absolute inset-0 -z-10 rounded-lg bg-surface-3 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.09)]" />
            )}
            {o.label}
          </motion.button>
        );
      })}
    </div>
  );
}

/* ---------- floating tooltip, positioned inside a relative parent; flips near edges ---------- */
export function FloatingTip({
  show, x, y, containerWidth, containerHeight, children, width = 240,
}: { show: boolean; x: number; y: number; containerWidth: number; containerHeight?: number; children: ReactNode; width?: number }) {
  const flip = x + width + 24 > containerWidth;
  const left = Math.max(0, Math.min(containerWidth - width, flip ? x - width - 14 : x + 14));
  const top = containerHeight != null ? Math.max(0, Math.min(y, containerHeight - 120)) : y;
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          role="tooltip"
          initial={{ opacity: 0, scale: 0.94, left, top }}
          animate={{ opacity: 1, scale: 1, left, top }}
          exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.1 } }}
          transition={spring.soft}
          style={{ width, transformOrigin: flip ? "right top" : "left top" }}
          className="pointer-events-none absolute z-30 rounded-xl border border-line-2 bg-raised/95 p-3 text-xs shadow-2xl shadow-black/60 backdrop-blur-md"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function TipTitle({ color, title, sub }: { color?: string; title: string; sub?: string }) {
  return (
    <div className="mb-2 flex items-center gap-2">
      {color && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />}
      <span className="font-semibold text-ink">{title}</span>
      {sub && <span className="ml-auto truncate text-ink-3">{sub}</span>}
    </div>
  );
}

export function TipRow({ label, value, tone }: { label: string; value: ReactNode; tone?: Tone }) {
  return (
    <div className="flex items-center justify-between gap-3 py-0.5">
      <span className="text-ink-2">{label}</span>
      <span className={`tabular font-medium ${toneClass(tone ?? null)}`}>{value}</span>
    </div>
  );
}

/* ---------- "n/a" with its reason ---------- */
export function NA({ reason }: { reason?: string }) {
  return (
    <span title={reason} className="cursor-help text-ink-3 underline decoration-dotted decoration-ink-3/60 underline-offset-2">
      n/a{reason && <span className="sr-only">: {reason}</span>}
    </span>
  );
}

/* ---------- identity swatch: a small faceted chip in the entity color ---------- */
export function Swatch({ color, size = 10 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" className="shrink-0" aria-hidden>
      <path d="M3 0h4l3 3v4l-3 3H3L0 7V3z" fill={color} />
    </svg>
  );
}

/* ---------- sparkline ---------- */
export function Sparkline({
  values, color, width = 96, height = 28, fill = true, label,
}: { values: number[]; color: string; width?: number; height?: number; fill?: boolean; label?: string }) {
  const id = useId().replace(/:/g, "");
  const v = values.filter(Number.isFinite);
  if (v.length < 2) return <svg width={width} height={height} aria-hidden />;
  const x = scaleLinear().domain([0, v.length - 1]).range([1, width - 3]);
  const lo = Math.min(...v), hi = Math.max(...v);
  const y = scaleLinear().domain([lo, hi === lo ? lo + 1 : hi]).range([height - 3, 3]);
  const d = line<number>().x((_, i) => x(i)).y((p) => y(p))(v) ?? "";
  return (
    <svg width={width} height={height} className="overflow-visible" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <linearGradient id={`g${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.28} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      {fill && <path d={`${d}L${x(v.length - 1)},${height}L${x(0)},${height}Z`} fill={`url(#g${id})`} />}
      <motion.path d={d} fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8, ease: "easeOut" }} />
      <circle cx={x(v.length - 1)} cy={y(v[v.length - 1])} r={2.5} fill={color} stroke="var(--color-surface)" strokeWidth={1.5} />
    </svg>
  );
}

/* ---------- quadrant pill (label + color, never color alone) ---------- */
export function QuadrantPill({ q }: { q: Quadrant | null }) {
  if (!q) return <span className="text-ink-3">n/a</span>;
  const c = QUAD_COLORS[q];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium text-ink"
      style={{ background: `${c}26`, boxShadow: `inset 0 0 0 1px ${c}55` }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />
      {q}
    </span>
  );
}

/* ---------- element width hook ---------- */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return;
    setW(ref.current.getBoundingClientRect().width);
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export function Button({ children, onClick, disabled, title, className = "" }: {
  children: ReactNode; onClick?: () => void; disabled?: boolean; title?: string; className?: string;
}) {
  return (
    <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }} transition={spring.snappy}
      onClick={onClick} disabled={disabled} title={title}
      className={`flex cursor-pointer items-center gap-1.5 rounded-xl border border-line-2 bg-surface-2 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-3 disabled:cursor-wait disabled:opacity-70 ${className}`}>
      {children}
    </motion.button>
  );
}
