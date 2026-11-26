import { resolve } from "node:path";

export const DATA_DIR = resolve(process.cwd(), "public/data");
export const PATHS = {
  yahoo: resolve(DATA_DIR, "ohlcv.json"),
  french: resolve(DATA_DIR, "french.json"),
  fred: resolve(DATA_DIR, "fred.json"),
};
