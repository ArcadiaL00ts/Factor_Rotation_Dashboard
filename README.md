# Factor Rotation Dashboard

A local dashboard that shows which equity factors (value, momentum, quality, size, low volatility and others) are in favor, which look cheap, and how that is changing. It measures each factor as a beta-adjusted spread between two ETFs, and runs the same engine on the Ken French academic factors for a long-history check.

It is the sibling of the Sector Rotation Monitor and uses the same stack.

## Quick start

You need [Node.js](https://nodejs.org) 22.12 or newer (see `.nvmrc`) and an internet connection. No API key or account is required.

```bash
npm install
npm run dev     # then open http://localhost:5173
```

On the first `npm run dev`, the app downloads full daily history for 27 ETFs from Yahoo Finance (1993 onward), the Ken French daily factor files (1963 onward) and four FRED series (last 5 years) into `public/data/` (about 3.5MB, roughly a minute). Those files are not committed. After that, **Refresh data** in the header fetches only recent sessions (a few seconds). Each source refreshes on its own: if one fails, the others still update and the failed one keeps its last good file and shows an error banner.

| Command | What it does |
|---|---|
| `npm run dev` | Start the dashboard (fetches data first if any file is missing) |
| `npm run fetch` | Incremental refresh by hand; `npm run fetch -- --full` refetches everything |
| `npm test` | Run the signal engine unit tests (including a no-look-ahead test) |
| `npm run build` | Type-check and build a static bundle into `dist/` |
| `npx tsx scripts/inspect.ts` | Print today's signals, hit rates and proxy checks as console tables |

The Refresh button needs the dev server, because the fetch runs in Node.

## Panels

| Panel | Question it answers |
|---|---|
| Factor Pulse | The plain-language read, plus strongest tilt, weakest tilt and cheapest factor |
| Signal Board | Which factors look strongest on a combined, risk-weighted signal, and is that getting stronger or weaker? |
| Factor Scorecard | Which factors are working right now (residual return over 1 month, quarter, year to date, 1 year)? |
| Factor Orbit | Where is each factor in its rotation cycle? |
| Flow Lens | Where is real money participating, for ETFs liquid enough for volume to mean something ($50M a day or more)? |
| Macro Backdrop | Yield curve, high-yield spread, real yield and the dollar, with 3-year percentiles |
| Methodology | Every formula, plus hit-rate and proxy-check tables computed from the data you have |

Click any factor for a detail drawer with its full history. Click a date in any drawer chart, drag the Orbit slider or use the arrow keys to rewind the whole dashboard to that session.

## Method in brief

- Factor return: long leg minus short leg, minus a rolling 1-year beta to SPY (estimated through the prior day only), compounded into an index.
- Signals: momentum (12 months skipping the latest, 40%), trend (six up/down checks, 30%) and cheapness (distance below the 5-year path, 30%), each as a trailing 3 or 5-year z-score capped at plus or minus 3.
- Tilt: the weighted composite scaled by the median factor volatility over the factor's own volatility (clamped 0.5 to 2), then smoothed over 5 sessions.
- Cheapness is a price-based stand-in for a valuation spread, not the real thing.

Factor timing is hard and the hit rates in the Methodology tab are close to 50% for most factors. For information only. Not investment advice.

## Project layout

```
scripts/        fetch-yahoo, fetch-french, fetch-fred (each isolated), fetch-all, ensure-data (predev), inspect
src/lib/        universe, returns, signals, flow, rotation, evaluate, model (pure functions, unit tested)
src/hooks/      useData: loads the three files, builds the model in a Web Worker, refresh, per-source errors
src/components/ one file per panel, plus ui.tsx, emblems.tsx and Drawer.tsx
vite.config.ts  dev server, including the POST /api/refresh endpoint
```

## Data sources

- Yahoo Finance via `yahoo-finance2`: daily adjusted close and volume.
- Kenneth R. French Data Library: Fama-French 5 factors (2x3) daily and the momentum factor daily.
- FRED, Federal Reserve Bank of St. Louis: `T10Y2Y`, `BAMLH0A0HYM2`, `DFII10`, `DTWEXBGS`.

All data is fetched locally for personal use under each source's terms and is not redistributed.

## License

MIT
