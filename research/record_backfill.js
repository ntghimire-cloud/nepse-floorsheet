// Backfill for the signal record: the dashboard's Murphy timing signal (with 2-day confirmation) and swing pattern,
// every 5th trading day over the last 2 years, summarised like the live record (Graham cannot be backfilled: no history).
// Usage: node research/record_backfill.js <nepse-data/data/company-wise> research/record_backtest.json
const fs = require('fs');
const { DEF, analyze, loadAll } = require('../scripts/lib_scan.js');
const { stockTech, swingNow, setFlow } = require('../scripts/build_reviews.js');
const { lvl, flow } = require('../scripts/lib_levels.js');
const { summarize } = require('../scripts/lib_record.js');
const [dir, out] = process.argv.slice(2);
const { groups } = loadAll(dir, null, Infinity);
const STK = { positive: 'fav', mildpos: 'fav', neutral: 'neu', weak: 'unf', negative: 'unf' };
const all = [...new Set(Object.values(groups).flatMap(r => r.map(x => x.ds)))].sort();
const last = all.length - 1, from = all.findIndex(d => d >= '2024-10-01');
const sample = all.filter((d, i) => i >= from && (last - i) % 5 === 0);
const days = sample.map(d => ({ d, c: {}, s: {} })), at = Object.fromEntries(sample.map((d, i) => [d, i]));
for (const [sym, R] of Object.entries(groups)) {
  const st = i => { const sl = R.slice(Math.max(0, i - 299), i + 1), a = analyze(sym, sl, DEF, null); if (a.err) return null;
    const H = sl.map(r => [r.ds, r.o, r.h, r.l, r.c, r.v]); setFlow(sym, flow(H));
    try { const t = STK[stockTech({ ...a, hist: H, lv: lvl(H) }).stance]; return { t, sw: swingNow({ ...a, hist: H }).on } } catch { return null } };
  R.forEach((r, i) => { const k = at[r.ds]; if (k == null) return; days[k].c[sym] = r.c;
    if (i < 262) return; const to20 = R.slice(i - 19, i + 1).reduce((p, x) => p + x.c * x.v, 0) / 20; if (to20 < 2e5) return;
    const a = st(i), b = st(i - 1), c = st(i - 2); if (!a) return;
    const conf = !b || a.t === b.t ? a.t : c && b.t === c.t ? b.t : 'neu';
    days[k].s[sym] = `-|${conf}|${a.sw ? 1 : 0}` });
}
const res = { from: sample[0], to: sample.at(-1), step: 5, note: 'हरेक 5 कारोबार दिनको नमुना; Graham को इतिहास नभएकाले मध्यम र छोटो मात्र', sum: summarize(days, 5) };
fs.writeFileSync(out, JSON.stringify(res, null, 1));
for (const [k, v] of Object.entries(res.sum)) if (v.h20?.n) console.log(k.padEnd(9), ['h5', 'h10', 'h20', 'h60'].map(h => `${h} ${v[h].ex}% hit${v[h].hit} t${v[h].t} n${v[h].n}`).join(' | '));
