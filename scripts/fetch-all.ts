// npm run fetch            incremental Yahoo, Ken French if older than a week, FRED
// npm run fetch -- --full  refetch full Yahoo history and force Ken French
import { fetchAll } from "./fetch-core";

const full = process.argv.includes("--full");
const report = await fetchAll({ full, force: full });
for (const [src, r] of Object.entries(report)) {
  console.log(r.ok ? `${src}: ok ${JSON.stringify(r.result)}` : `${src}: FAILED ${r.error}`);
}
if (Object.values(report).some((r) => !r.ok)) process.exitCode = 1;
