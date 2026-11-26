// Runs before `npm run dev`: on a fresh clone the data files are missing, so fetch them once.
import { existsSync } from "node:fs";
import { fetchAll } from "./fetch-core";
import { PATHS } from "./paths";

const missing = Object.entries(PATHS).filter(([, p]) => !existsSync(p)).map(([k]) => k);
if (missing.length) {
  console.log(`Missing data (${missing.join(", ")}). Fetching full history once, this takes about a minute...`);
  const report = await fetchAll();
  for (const [src, r] of Object.entries(report)) {
    console.log(r.ok ? `  ${src}: ok` : `  ${src}: failed (${r.error}). Use Refresh in the app or npm run fetch to retry.`);
  }
}
