// Parser for Ken French Data Library daily CSVs: free-text header lines, a column header row
// starting with a comma, then rows of YYYYMMDD and percent returns, then a copyright footer.

export type FrenchTable = { cols: string[]; rows: Map<string, number[]> };

export function parseFrenchCsv(text: string): FrenchTable {
  const lines = text.split(/\r?\n/);
  const h = lines.findIndex((l) => /^\s*,/.test(l));
  if (h < 0) throw new Error("Ken French file: column header row not found");
  const cols = lines[h].split(",").slice(1).map((s) => s.trim());
  const rows = new Map<string, number[]>();
  for (let i = h + 1; i < lines.length; i++) {
    const m = /^\s*(\d{8})\s*,(.*)$/.exec(lines[i]);
    if (!m) {
      if (rows.size && lines[i].trim() === "") break; // end of the daily table
      continue;
    }
    const d = `${m[1].slice(0, 4)}-${m[1].slice(4, 6)}-${m[1].slice(6, 8)}`;
    const vals = m[2].split(",").map((s) => {
      const x = parseFloat(s);
      return !Number.isFinite(x) || x <= -99.99 ? NaN : x / 100; // -99.99 and -999 mark missing
    });
    rows.set(d, vals);
  }
  return { cols, rows };
}
