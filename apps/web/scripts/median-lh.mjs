// Pakai: node apps/web/scripts/median-lh.mjs docs/praktikum/perf sebelum   (skrip dari Modul 14 bagian E)
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [folder, awalan] = process.argv.slice(2);
const laporan = readdirSync(folder)
  .filter((f) => f.startsWith(`${awalan}-`) && f.endsWith(".report.json"))
  .map((f) => JSON.parse(readFileSync(join(folder, f), "utf8")));

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const metrik = (id) => median(laporan.map((r) => r.audits[id].numericValue));

console.log({
  ulangan: laporan.length,
  lighthouse: laporan[0]?.lighthouseVersion,
  url: laporan[0]?.finalDisplayedUrl,
  skor: median(laporan.map((r) => Math.round(r.categories.performance.score * 100))),
  lcp_ms: Math.round(metrik("largest-contentful-paint")),
  tbt_ms: Math.round(metrik("total-blocking-time")),
  cls: Number(metrik("cumulative-layout-shift").toFixed(3)),
});
