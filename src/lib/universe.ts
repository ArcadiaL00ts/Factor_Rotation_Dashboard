// Single source of truth for tickers and factor definitions. Scripts and the browser both import it.
// Colors: each group is its own categorical set, validated for colorblind separation on the dark
// surface (dataviz validate_palette.js --mode dark --surface #121119). Every chart also labels rows
// by name or ticker, so identity never relies on color alone. Academic factors reuse their ETF twin's hue.

export type Group = "Style" | "Sector" | "Unusual" | "Academic";
export const GROUPS: Group[] = ["Style", "Sector", "Unusual", "Academic"];

export type FactorDef = {
  id: string;
  name: string;
  short: string;
  group: Group;
  color: string;
  /** Long leg ticker (ETF factors) or Ken French column (academic factors). */
  long: string;
  /** Short leg ticker; null means the long leg is already a long/short return. */
  short_: string | null;
  /** Remove market beta from the spread. False for the Market factor itself. */
  betaAdjust: boolean;
  /** Academic twin for the proxy check: Ken French column, with a sign. */
  twin?: { col: FrenchCol; sign: 1 | -1; note?: string };
  blurb: string;
};

export const BENCHMARK = "SPY";
export const CASH = "BIL";

export const FRENCH_COLS = ["Mkt-RF", "SMB", "HML", "RMW", "CMA", "Mom"] as const;
export type FrenchCol = (typeof FRENCH_COLS)[number];

const STYLE = {
  market: "#5b8def",
  size: "#e8792b",
  value: "#1aa89a",
  growth: "#b8921a",
  momentum: "#d65aa0",
  quality: "#4fb04a",
  lowvol: "#9b7cf2",
  dividend: "#e0605f",
  concentration: "#2fa3c9",
  investment: "#b97f45",
};

export const FACTORS: FactorDef[] = [
  // ---- style ----
  { id: "market", name: "Market", short: "Market", group: "Style", color: STYLE.market, long: "SPY", short_: "BIL", betaAdjust: false,
    twin: { col: "Mkt-RF", sign: 1 }, blurb: "Stocks over T-bills (SPY vs BIL). The equity risk premium itself" },
  { id: "size", name: "Size", short: "Size", group: "Style", color: STYLE.size, long: "IWM", short_: "IWB", betaAdjust: true,
    twin: { col: "SMB", sign: 1 }, blurb: "Small caps over large caps (Russell 2000 vs Russell 1000)" },
  { id: "value", name: "Value", short: "Value", group: "Style", color: STYLE.value, long: "IWD", short_: "IWF", betaAdjust: true,
    twin: { col: "HML", sign: 1 }, blurb: "Cheap stocks over expensive stocks (Russell 1000 Value vs Growth)" },
  { id: "growth", name: "Growth", short: "Growth", group: "Style", color: STYLE.growth, long: "IWF", short_: "IWD", betaAdjust: true,
    twin: { col: "HML", sign: -1, note: "inverse HML" }, blurb: "The Value pair inverted: growth over value" },
  { id: "momentum", name: "Momentum", short: "Momentum", group: "Style", color: STYLE.momentum, long: "MTUM", short_: "SPY", betaAdjust: true,
    twin: { col: "Mom", sign: 1, note: "MTUM rebalances twice a year, so it lags" }, blurb: "Recent winners over the market" },
  { id: "quality", name: "Quality", short: "Quality", group: "Style", color: STYLE.quality, long: "SPHQ", short_: "SPY", betaAdjust: true,
    twin: { col: "RMW", sign: 1, note: "loose match" }, blurb: "Profitable, low-debt companies over the market" },
  { id: "lowvol", name: "Low volatility", short: "Low vol", group: "Style", color: STYLE.lowvol, long: "SPLV", short_: "SPY", betaAdjust: true,
    blurb: "The calmest S&P 500 stocks over the market, beta adjusted" },
  { id: "dividend", name: "Dividend yield", short: "Dividend", group: "Style", color: STYLE.dividend, long: "VYM", short_: "SPY", betaAdjust: true,
    blurb: "High dividend payers over the market" },
  { id: "concentration", name: "Equal weight", short: "Equal wt", group: "Style", color: STYLE.concentration, long: "RSP", short_: "SPY", betaAdjust: true,
    blurb: "Equal weight over cap weight. Falls when a few mega caps carry the index" },
  // ---- sectors ----
  ...([
    ["XLK", "Technology", "Tech", "#338ced"],
    ["XLC", "Communication services", "Comm svcs", "#8c9a1f"],
    ["XLY", "Consumer discretionary", "Cons disc", "#9887ef"],
    ["XLI", "Industrials", "Industrials", "#e76624"],
    ["XLB", "Materials", "Materials", "#00a888"],
    ["XLE", "Energy", "Energy", "#d28e05"],
    ["XLF", "Financials", "Financials", "#e24d8b"],
    ["XLRE", "Real estate", "Real estate", "#0aac23"],
    ["XLV", "Health care", "Health care", "#2a9fc9"],
    ["XLP", "Consumer staples", "Staples", "#c2783a"],
    ["XLU", "Utilities", "Utilities", "#b46fe0"],
  ] as const).map(([t, name, short, color]): FactorDef => ({
    id: t.toLowerCase(), name, short, group: "Sector", color, long: t, short_: "SPY", betaAdjust: true,
    blurb: `${name} sector (${t}) over the market`,
  })),
  // ---- unusual ----
  { id: "specgrowth", name: "Speculative growth", short: "Spec growth", group: "Unusual", color: "#e2559a", long: "ARKK", short_: "SPY", betaAdjust: true,
    blurb: "Appetite for unprofitable, long-duration growth (ARKK)" },
  { id: "riskapp", name: "Risk appetite", short: "Risk appetite", group: "Unusual", color: "#3e9be8", long: "SPHB", short_: "SPLV", betaAdjust: true,
    blurb: "High beta over low beta stocks" },
  { id: "antibeta", name: "Anti-beta", short: "Anti-beta", group: "Unusual", color: "#c98a1c", long: "BTAL", short_: null, betaAdjust: true,
    blurb: "A true long/short ETF that rises when low beta beats high beta" },
  { id: "trend", name: "Trend following", short: "Trend", group: "Unusual", color: "#20ad86", long: "DBMF", short_: "SPY", betaAdjust: true,
    blurb: "Whether CTA-style trend strategies are working" },
  { id: "crowding", name: "Hedge fund crowding", short: "HF crowding", group: "Unusual", color: "#9a86f0", long: "GVIP", short_: "SPY", betaAdjust: true,
    blurb: "Hedge funds' most popular longs over the market" },
  // ---- academic (Ken French) ----
  { id: "ff-mkt", name: "Market (Mkt-RF)", short: "Mkt-RF", group: "Academic", color: STYLE.market, long: "Mkt-RF", short_: null, betaAdjust: false,
    blurb: "Fama-French market excess return" },
  { id: "ff-smb", name: "Size (SMB)", short: "SMB", group: "Academic", color: STYLE.size, long: "SMB", short_: null, betaAdjust: true,
    blurb: "Small minus big" },
  { id: "ff-hml", name: "Value (HML)", short: "HML", group: "Academic", color: STYLE.value, long: "HML", short_: null, betaAdjust: true,
    blurb: "High minus low book to market" },
  { id: "ff-rmw", name: "Profitability (RMW)", short: "RMW", group: "Academic", color: STYLE.quality, long: "RMW", short_: null, betaAdjust: true,
    blurb: "Robust minus weak operating profitability" },
  { id: "ff-cma", name: "Investment (CMA)", short: "CMA", group: "Academic", color: STYLE.investment, long: "CMA", short_: null, betaAdjust: true,
    blurb: "Conservative minus aggressive asset growth. No ETF tracks it" },
  { id: "ff-mom", name: "Momentum (Mom)", short: "Mom", group: "Academic", color: STYLE.momentum, long: "Mom", short_: null, betaAdjust: true,
    blurb: "Winners minus losers, 12 months skipping the latest month" },
];

/** Every Yahoo ticker the dashboard needs, deduplicated. */
export const TICKERS: string[] = [
  ...new Set([BENCHMARK, CASH, ...FACTORS.filter((f) => f.group !== "Academic").flatMap((f) => [f.long, f.short_ ?? f.long])]),
];

export const FRED_SERIES = [
  { id: "T10Y2Y", name: "Yield curve", short: "10Y minus 2Y", unit: "pp", why: "Steepening tends to help value and small caps" },
  { id: "BAMLH0A0HYM2", name: "High-yield spread", short: "Credit spread", unit: "pp", why: "Widening is risk-off and tends to help quality and low volatility" },
  { id: "DFII10", name: "10Y real yield", short: "TIPS 10Y", unit: "%", why: "Rising real yields pressure long-duration growth" },
  { id: "DTWEXBGS", name: "Broad dollar", short: "Trade-weighted USD", unit: "index", why: "A strong dollar weighs on multinationals and commodities" },
] as const;

/** Flow Lens liquidity gate: 60-session average dollar volume must clear this. */
export const LIQUIDITY_MIN = 50e6;
