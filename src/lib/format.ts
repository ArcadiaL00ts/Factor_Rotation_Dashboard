// Number and date formats. One precision per metric, signs on changes, "n/a" for missing values.
// The minus sign is the true minus (U+2212) so signed columns line up.
const MINUS = "−";
const ok = Number.isFinite;
const signed = (s: string, x: number) => (x > 0 ? `+${s}` : x < 0 ? `${MINUS}${s.replace("-", "")}` : s);

/** z-scores and tilts: +1.23 */
export const fmtZ = (x: number) => (ok(x) ? signed(Math.abs(x).toFixed(2), +x.toFixed(2)) : "n/a");
/** decimal return as signed percent: 0.031 -> +3.1% */
export const fmtRet = (x: number, d = 1) => (ok(x) ? signed(`${Math.abs(x * 100).toFixed(d)}%`, +(x * 100).toFixed(d)) : "n/a");
/** decimal as unsigned percent: 0.123 -> 12.3% */
export const fmtPctAbs = (x: number, d = 1) => (ok(x) ? `${(x * 100).toFixed(d)}%` : "n/a");
/** already-percent value, signed: 12 -> +12% */
export const fmtPctSigned = (x: number, d = 0) => (ok(x) ? signed(`${Math.abs(x).toFixed(d)}%`, +x.toFixed(d)) : "n/a");
export const fmtX = (x: number, d = 2) => (ok(x) ? `${x.toFixed(d)}x` : "n/a");
export const fmtNum = (x: number, d = 2) => (ok(x) ? (x < 0 ? MINUS + Math.abs(x).toFixed(d) : x.toFixed(d)) : "n/a");
export const fmtSignedNum = (x: number, d = 2) => (ok(x) ? signed(Math.abs(x).toFixed(d), +x.toFixed(d)) : "n/a");
export const fmtMoney = (x: number) => {
  if (!ok(x)) return "n/a";
  if (x >= 1e9) return `$${(x / 1e9).toFixed(1)}B`;
  if (x >= 1e6) return `$${(x / 1e6).toFixed(x >= 1e8 || x % 1e6 === 0 ? 0 : 1)}M`;
  if (x >= 1e3) return `$${(x / 1e3).toFixed(0)}K`;
  return `$${x.toFixed(0)}`;
};
export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }) =>
  iso ? new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { ...opts, timeZone: "UTC" }) : "n/a";
export const ordinal = (n: number) => {
  const r = Math.round(n), t = r % 100;
  const s = t >= 11 && t <= 13 ? "th" : ["th", "st", "nd", "rd"][r % 10] ?? "th";
  return `${r}${s}`;
};
export const fmtYears =(sessions: number) => `${(sessions / 252).toFixed(1)} years`;

export type Tone = "pos" | "neg" | null;
export const tone = (x: number): Tone => (!ok(x) || Math.abs(x) < 1e-9 ? null : x > 0 ? "pos" : "neg");
export const toneClass = (t: Tone) => (t === "pos" ? "text-pos" : t === "neg" ? "text-neg" : "text-ink");
