import { motion } from "motion/react";
import type { ReactNode } from "react";
import { DIVERGING_STOPS } from "../lib/colors";
import { FLOW_WEIGHTS } from "../lib/flow";
import { fmtDate, fmtNum, fmtRet } from "../lib/format";
import type { HitRate } from "../lib/evaluate";
import type { Model } from "../lib/model";
import { spring } from "../lib/motion";
import { SIGNAL_WEIGHTS, WINDOWS } from "../lib/signals";
import { isNum } from "../lib/stats";
import { FACTORS, FRED_SERIES, LIQUIDITY_MIN } from "../lib/universe";
import { Swatch } from "./ui";

const pct = (w: number) => `${Math.round(w * 100)}%`;

const SECTIONS = [
  ["concepts", "Key ideas"],
  ["returns", "Factor returns"],
  ["signals", "Signals"],
  ["tilt", "Composite and tilt"],
  ["evidence", "Does it work?"],
  ["proxy", "Proxy check"],
  ["flow", "Flow Lens"],
  ["macro", "Macro"],
  ["universe", "Universe"],
  ["limits", "Limits"],
] as const;

function Section({ id, kicker, title, children }: { id: string; kicker: string; title: string; children: ReactNode }) {
  return (
    <motion.section id={id} className="scroll-mt-24" initial={{ opacity: 0, y: 10 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }} transition={spring.soft}>
      <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-accent">{kicker}</div>
      <h2 className="mt-1 mb-3 text-xl font-semibold tracking-tight text-ink">{title}</h2>
      <div className="space-y-3 text-[14px] leading-relaxed text-ink-2">{children}</div>
    </motion.section>
  );
}

const Formula = ({ children }: { children: ReactNode }) => (
  <div className="overflow-x-auto rounded-lg border border-line bg-bg/60 px-3 py-2.5 font-mono text-[12px] leading-relaxed text-ink">{children}</div>
);

const Term = ({ t, children }: { t: string; children: ReactNode }) => (
  <div className="rounded-xl border border-line bg-surface-2 p-3.5">
    <div className="text-[13px] font-semibold text-ink">{t}</div>
    <div className="mt-1 text-[13px] text-ink-2">{children}</div>
  </div>
);

function Table({ head, rows, caption }: { head: string[]; rows: ReactNode[][]; caption: string }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full min-w-[520px] text-left text-[12.5px]">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-surface-2 text-[11px] uppercase tracking-wider text-ink-3">
          <tr>{head.map((h, i) => <th key={h} scope="col" className={`px-3 py-2 font-medium ${i ? "text-right" : ""}`}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, k) => (
            <tr key={k} className="border-t border-line">
              {r.map((c, i) => <td key={i} className={`px-3 py-1.5 ${i ? "tabular text-right text-ink" : "text-ink"}`}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const rateCell = (h: HitRate) => (isNum(h.rate) ? (
  <span className={h.rate >= 0.55 ? "text-pos" : h.rate <= 0.45 ? "text-neg" : "text-ink"}>{(h.rate * 100).toFixed(1)}%</span>
) : "n/a");

export function Methodology({ model }: { model: Model | null }) {
  const ev = model?.evaluation;
  const name = (id: string) => model?.byId[id];
  return (
    <div className="grid gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
      <nav aria-label="Methodology sections" className="lg:sticky lg:top-6 lg:self-start">
        <ul className="flex flex-wrap gap-1.5 lg:flex-col">
          {SECTIONS.map(([id, label]) => (
            <li key={id}><a href={`#${id}`} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }); }}
              className="block rounded-lg px-2.5 py-1.5 text-[13px] text-ink-2 hover:bg-surface-2 hover:text-ink">{label}</a></li>
          ))}
        </ul>
      </nav>

      <div className="max-w-[860px] space-y-12">
        <Section id="concepts" kicker="Start here" title="Key ideas in plain language">
          <p>This dashboard tracks equity factors: traits that have historically explained returns, such as cheapness (value) or recent strength (momentum). A factor is a spread: stocks with the trait minus stocks without it, or minus the market.</p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Term t="Why not just look at an ETF's price?">A factor ETF is mostly the market. MTUM rises in any bull market. To see the factor itself we strip out the market, so every factor is measured relative to a benchmark and adjusted for beta.</Term>
            <Term t="Beta">How much an ETF moves when the market moves 1%. Low volatility ETFs have a beta around 0.7, so a raw comparison would make them look bad in every rally purely because of beta.</Term>
            <Term t="z-score">How unusual a value is versus its own history, in standard deviations. 0 is normal, +2 is unusually high, {"−"}2 unusually low. Capped at {"±"}3 here.</Term>
            <Term t="Risk-weighted signal">A signal scaled by the factor's volatility, so calm and wild factors are comparable.</Term>
            <Term t="Skew">How lopsided returns are. Negative skew means steady small gains with occasional crashes; positive means lottery-ticket behavior, which tends to earn less (Harvey and Siddique 2000; Bali, Cakici and Whitelaw 2011). Shown in the detail drawer.</Term>
            <Term t="Valuation spread">The earnings yield of the cheapest stocks minus the most expensive. It needs stock-level fundamentals, so this dashboard uses a price-based stand-in (see Cheapness).</Term>
          </div>
        </Section>

        <Section id="returns" kicker="Step 1" title="Factor returns">
          <p>Every factor is a long leg versus a short leg; the short leg defaults to SPY. Prices are adjusted closes, so dividends are included.</p>
          <Formula>
            spread s<sub>t</sub> = r<sub>long,t</sub> {"−"} r<sub>short,t</sub><br />
            beta<sub>t</sub> = OLS slope of s on SPY over the 252 sessions ending t{"−"}1 (never uses day t)<br />
            residual e<sub>t</sub> = s<sub>t</sub> {"−"} beta<sub>t</sub> {"×"} r<sub>SPY,t</sub><br />
            factor index = 100 {"×"} cumulative product of (1 + e<sub>t</sub>)
          </Formula>
          <p>The first 252 sessions of each series are warm-up and are not shown. The Market factor (SPY vs T-bills) and the academic Mkt-RF are not beta adjusted, since market exposure is the point. The same code runs on the Ken French academic factors, using Mkt-RF as the market, so one engine serves both.</p>
        </Section>

        <Section id="signals" kicker="Step 2" title="Signals">
          <p>All windows are in trading sessions. Every z-score uses a trailing window only, so no value ever uses data after its own date (this is unit tested).</p>
          <Table caption="Signals" head={["Signal", "Raw measure", "z-score window", "Weight"]} rows={[
            ["Momentum", `Sum of residual returns from t−${WINDOWS.momFrom} to t−${WINDOWS.momTo}`, `${WINDOWS.z / 252} years (min ${WINDOWS.zMin / 252})`, pct(SIGNAL_WEIGHTS.mom)],
            ["Trend", "Mean of 6 signs: index vs 50 and 200-session averages; 1, 3, 6 and 12-month change", `${WINDOWS.z / 252} years (min ${WINDOWS.zMin / 252})`, pct(SIGNAL_WEIGHTS.trend)],
            ["Cheapness", "Negative z-score of log(index) vs its own trailing mean", `${WINDOWS.cheap / 252} years`, pct(SIGNAL_WEIGHTS.cheap)],
            ["Volatility", "Annualised standard deviation of residual returns", `${WINDOWS.vol} sessions; ratio to ${WINDOWS.volLevel / 252}-year level`, "risk scaling"],
            ["Skew", "Sample skewness of residual returns", `${WINDOWS.skew} sessions`, "drawer only"],
          ]} />
          <p><strong className="text-ink">Why these weights.</strong> Factor momentum has the strongest published evidence for timing factors (Gupta and Kelly 2019, "Factor Momentum Everywhere"; Ehsani and Linnainmaa 2022, "Factor Momentum and the Momentum Factor"), so it carries the most weight. Trend is closely related but reacts faster. Cheapness is weak on its own (Asness and others 2017, "Contrarian Factor Timing is Deceptively Difficult") but helps at extremes, and it pulls against the other two so the composite does not just chase.</p>
          <p><strong className="text-ink">Cheapness is a proxy.</strong> It is long-term reversal: a factor whose index sits far below its 5-year average is treated as cheap. It stands in for a true valuation spread; it is not one.</p>
          <p><strong className="text-ink">Missing history.</strong> A signal without enough history shows "n/a" with the reason on hover, and its weight is shared across the signals that are available.</p>
          <div className="flex items-center gap-2 text-[12px] text-ink-3">
            <span className="tabular">{"−"}3</span>
            <span className="h-2 w-40 rounded-full" style={{ background: `linear-gradient(90deg, ${DIVERGING_STOPS.join(",")})` }} aria-hidden />
            <span className="tabular">+3</span>
            <span>Signal Board colors: orange disfavored, gray neutral, blue favored. Every cell also prints its signed value.</span>
          </div>
        </Section>

        <Section id="tilt" kicker="Step 3" title="Composite and tilt">
          <Formula>
            composite = {SIGNAL_WEIGHTS.mom} {"×"} z<sub>mom</sub> + {SIGNAL_WEIGHTS.trend} {"×"} z<sub>trend</sub> + {SIGNAL_WEIGHTS.cheap} {"×"} z<sub>cheap</sub>   (renormalised if any are missing)<br />
            tilt = composite {"×"} clamp(median volatility across factors that day / own volatility, {WINDOWS.volScaleMin}, {WINDOWS.volScaleMax})<br />
            smoothed tilt = mean of the last {WINDOWS.smooth} daily tilts
          </Formula>
          <p>A factor with typical volatility keeps its composite; a very volatile one is scaled down (Moreira and Muir 2017, "Volatility-Managed Portfolios"). ETF factors are scaled against the ETF median and academic factors against the academic median. Rankings and the summary use the smoothed tilt so the headline does not flip-flop; the Signal Board also marks where each tilt stood 1 and 6 months ago.</p>
        </Section>

        <Section id="evidence" kicker="Honesty check" title="Does the signal work?">
          <p>At each month-end the sign of the smoothed tilt is the call, and the factor's next-month residual return is the outcome. A hit is a matching sign; 50% means no skill. The tercile test ranks factors each month-end into thirds by tilt and averages each third's next-month residual return.</p>
          {ev ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {([
                  ["ETF factors", ev.pooledEtf, ev.tercEtf, ev.firstEtfMonth],
                  ["Ken French factors", ev.pooledFrench, ev.tercFrench, ev.firstFrenchMonth],
                ] as const).map(([t, p, tc, from]) => (
                  <div key={t} className="rounded-xl border border-line bg-surface-2 p-4">
                    <div className="text-[13px] font-semibold text-ink">{t}</div>
                    <div className="text-[11px] text-ink-3">Month-ends from {from ?? "n/a"}, {p.n.toLocaleString()} calls</div>
                    <div className="mt-2 flex items-end gap-2"><span className="tabular text-2xl font-semibold text-ink">{isNum(p.rate) ? `${(p.rate * 100).toFixed(1)}%` : "n/a"}</span><span className="pb-1 text-xs text-ink-2">pooled hit rate</span></div>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      {([["Top third", tc.top], ["Middle", tc.mid], ["Bottom third", tc.bottom]] as const).map(([l, v]) => (
                        <div key={l} className="rounded-lg bg-surface-3 px-2 py-1.5"><div className="text-[10px] text-ink-3">{l}</div><div className={`tabular text-sm font-semibold ${v > 0 ? "text-pos" : v < 0 ? "text-neg" : "text-ink"}`}>{fmtRet(v, 2)}</div></div>
                      ))}
                    </div>
                    <div className="mt-1.5 text-[10px] text-ink-3">Average next-month residual return by tilt third, {tc.months} months</div>
                  </div>
                ))}
              </div>
              <Table caption="Hit rate by factor" head={["Factor", "Calls", "Hit rate", "Next month when tilt +", "Next month when tilt −"]}
                rows={[...ev.etf, ...ev.french].map(({ id, hit }) => {
                  const f = name(id)!;
                  return [<span className="flex items-center gap-2"><Swatch color={f.def.color} />{f.def.name}<span className="text-[11px] text-ink-3">{f.def.group}</span></span>,
                    hit.n, rateCell(hit), fmtRet(hit.avgWhenPos, 2), fmtRet(hit.avgWhenNeg, 2)];
                })} />
              <p className="text-[13px]">How to read this: rates near 50% mean the sign of the tilt alone has had little skill on that factor, which matches the published finding that factor timing gains are modest. The tercile spread (top third minus bottom third) is the more useful number, and the Ken French history, back to 1963, is the longer and more reliable test. Past hit rates do not guarantee future ones.</p>
            </>
          ) : <p>Loading data.</p>}
        </Section>

        <Section id="proxy" kicker="Trust check" title="How faithfully do the ETFs track the real factors?">
          <p>Correlation of weekly residual returns between each ETF factor and its Ken French academic twin, over the weeks both exist. Near 1 means the ETF is a faithful proxy.</p>
          {ev && (
            <Table caption="Proxy check" head={["ETF factor", "Academic twin", "Correlation", "Weeks", "From"]}
              rows={ev.proxy.map((p) => {
                const f = name(p.id)!;
                return [<span className="flex items-center gap-2"><Swatch color={f.def.color} />{f.def.name}<span className="text-[11px] text-ink-3">{f.def.long} vs {f.def.short_}</span></span>,
                  `${p.twin}${p.note ? ` (${p.note})` : ""}`,
                  <span className={p.r < 0.5 ? "text-warn" : "text-ink"}>{fmtNum(p.r)}</span>, p.n, p.from ? fmtDate(p.from, { month: "short", year: "numeric" }) : "n/a"];
              })} />
          )}
          <p>Expected weak spots: MTUM rebalances only twice a year, so it lags the academic momentum factor; SPHQ is only a loose match for profitability (RMW); there is no ETF for investment (CMA) at all, which is why it appears only as an academic row.</p>
        </Section>

        <Section id="flow" kicker="Second method" title="Flow Lens (volume)">
          <p>Ported from the Sector Rotation Monitor. It is framed as participation, not factor direction: heavy volume in MTUM tells you activity is high, not that momentum is winning.</p>
          <Table caption="Flow metrics" head={["Metric", "Definition", "Flow Score weight"]} rows={[
            ["RVOL (relative volume)", "Today's volume divided by the average of the prior 20 sessions; its 120-session percentile feeds the score", pct(FLOW_WEIGHTS.rvol)],
            ["Volume RSI", "14-session Wilder relative strength index computed on volume instead of price", pct(FLOW_WEIGHTS.volRsi)],
            ["Up/down volume", "Volume on up closes divided by volume on down closes over 20 sessions", pct(FLOW_WEIGHTS.upDown)],
            ["Rotation momentum", "The factor's RS-Momentum from the Factor Quadrant", pct(FLOW_WEIGHTS.rsMom)],
            ["Share shift", "The ETF's share of the group's dollar volume vs its 60-session norm (shown, not scored)", "n/a"],
          ]} />
          <p><strong className="text-ink">Liquidity gate.</strong> Only ETFs whose 60-session average dollar volume is at least ${(LIQUIDITY_MIN / 1e6).toFixed(0)}M take part, recomputed for every date viewed. Thinner ETFs are listed under the panel with their dollar volume.</p>
          <p><strong className="text-ink">Factor Quadrant (Timelapse).</strong> RS-Ratio is the factor index's 10-session average relative to its 30-session average, z-scored over 52 sessions and centred on 100. RS-Momentum is the 5-session change in RS-Ratio, z-scored the same way. This is an approximation of the relative rotation graph method.</p>
        </Section>

        <Section id="macro" kicker="Context" title="Macro backdrop">
          <p>Four FRED series, each shown with its latest value, 1-month change, percentile within the last 3 years and a 12-month sparkline. There is no regime model: links from macro regimes to factor returns are the weakest evidence of anything here.</p>
          <Table caption="Macro series" head={["Series", "FRED id", "Why it matters"]} rows={FRED_SERIES.map((s) => [s.name, s.id, <span className="font-sans text-ink-2">{s.why}</span>])} />
        </Section>

        <Section id="universe" kicker="Coverage" title="Universe">
          <Table caption="Universe" head={["Factor", "Group", "Long", "Short"]} rows={FACTORS.map((f) => [
            <span className="flex items-center gap-2"><Swatch color={f.color} />{f.name}</span>, f.group, f.long, f.short_ ?? (f.group === "Academic" ? "long/short" : "none (long/short ETF)"),
          ])} />
        </Section>

        <Section id="limits" kicker="Caveats" title="Limits">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Yahoo Finance data is unofficial and can change or be rate limited. Each source refreshes on its own and keeps its last good file if a refresh fails.</li>
            <li>The Ken French files lag about two months; academic rows show their own "data through" date and n/a beyond it.</li>
            <li>ETF proxies are imperfect: Value and Size pairs are style indexes, not true long/short factors; MTUM and SPHQ rebalance infrequently.</li>
            <li>Short histories (XLC, XLRE, DBMF and others) show n/a for cheapness until they have 5 years of factor history.</li>
            <li>Survivorship: factor ETFs that closed are not in the universe, so history is slightly flattering.</li>
            <li>Factor timing is hard and published gains are modest. For information only. Not investment advice.</li>
          </ul>
          <p>Sources: Yahoo Finance (prices and volume), Kenneth R. French Data Library (academic factors), Federal Reserve Bank of St. Louis FRED (macro). All fetched locally for personal use; nothing is redistributed.</p>
        </Section>
      </div>
    </div>
  );
}
