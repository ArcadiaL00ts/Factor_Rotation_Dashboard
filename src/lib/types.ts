// Shapes of the three data files in public/data. Written by scripts/, read by the browser.

export type YahooFile = {
  fetchedAt: string;
  /** Union of all tickers' session dates, ascending. */
  dates: string[];
  /** Per ticker: arrays start at dates[start]; null marks a missing session. */
  series: Record<string, { start: number; c: (number | null)[]; v: (number | null)[] }>;
};

export type FrenchFile = {
  fetchedAt: string;
  dates: string[];
  /** Daily returns as decimals (0.01 = 1%). */
  factors: Record<string, (number | null)[]>;
};

export type FredFile = {
  fetchedAt: string;
  series: Record<string, { d: string[]; v: number[] }>;
};
