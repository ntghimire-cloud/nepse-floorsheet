// Backfill for the signal record: the probability model's Buy/Hold/Sell (with 2-day confirmation) and the swing pattern,
// every 5th trading day over the last 2 years, summarised like the live record (Graham cannot be backfilled: no history).
// Usage: node research/record_backfill.js <nepse-data/data/company-wise> research/record_backtest.json
const fs = require('fs');
const { loadAll } = require('../scripts/lib_scan.js');
const { stockTech, swingNow, setFlow } = require('../scripts/build_reviews.js');
const { DEF, analyze } = require('../scripts/lib_scan.js');
const { lvl, flow } = require('../scripts/lib_levels.js');
const STKM = { positive: 'fav', mildpos: 'fav', neutral: 'neu', weak: 'unf', negative: 'unf' };
const MODE = process.env.MODE || 'filt';
const { summarize } = require('../scripts/lib_record.js');
const { prep, featuresAt, prob, ema, sma } = require('../scripts/lib_prob.js');
const PM = JSON.parse(fs.readFileSync('data/prob_model.json', 'utf8')).model;
const IX = fs.readFileSync('data/index_hist/NEPSE.csv', 'utf8').trim().split('\n').slice(1).map(l => l.split(',')).map(r => [r[0], +r[4]]);
const ixE = ema(IX.map(r => r[1]), 20), UP = {}; IX.forEach((r, i) => UP[r[0]] = r[1] > ixE[i]);
const LAB = q => q >= PM.cuts.buy ? 'fav' : q <= PM.cuts.sell ? 'unf' : 'neu';
const [dir, out] = process.argv.slice(2);
const { groups } = loadAll(dir, null, Infinity);
const BR = {}; for (const R of Object.values(groups)) { const m = sma(R.map(r => r.c), 50); R.forEach((r, i) => { if (m[i] == null) return; const b = (BR[r.ds] ??= [0, 0]); b[1]++; if (r.c > m[i]) b[0]++ }) }
const STK = { positive: 'fav', mildpos: 'fav', neutral: 'neu', weak: 'unf', negative: 'unf' };
const all = [...new Set(Object.values(groups).flatMap(r => r.map(x => x.ds)))].sort();
const last = all.length - 1, from = all.findIndex(d => d >= '2024-10-01');
const sample = all.filter((d, i) => i >= from && (last - i) % 5 === 0);
const days = sample.map(d => ({ d, c: {}, s: {} })), at = Object.fromEntries(sample.map((d, i) => [d, i]));
for (const [sym, R] of Object.entries(groups)) {
  const H = R.map(r => [r.ds, r.o, r.h, r.l, r.c, r.v]), p = prep(H);
  const st = i => { const ds = R[i].ds, f = featuresAt(p, i, { up: !!UP[ds], breadth: BR[ds] ? BR[ds][0] / BR[ds][1] : 0.5 }); if (!f) return null;
    const md = LAB(prob(PM, f)); let t = md;
    if (MODE !== 'model') { const sl = R.slice(Math.max(0, i - 299), i + 1), an = analyze(sym, sl, DEF, null); if (an.err) return null; const HH = sl.map(r => [r.ds, r.o, r.h, r.l, r.c, r.v]); setFlow(sym, flow(HH));
      let mu; try { mu = STKM[stockTech({ ...an, hist: HH, lv: lvl(HH) }).stance] } catch { return null }
      t = MODE === 'murphy' ? mu : MODE === 'combo' ? (mu === 'fav' && md !== 'unf' ? 'fav' : md === 'unf' || (mu === 'unf' && md !== 'fav') ? 'unf' : 'neu')
        : (mu === 'fav' && md !== 'unf' ? 'fav' : md === 'unf' ? 'unf' : 'neu') }  // final: Buy = Murphy favourable and model not Sell; Sell = model Sell
    if (MODE === 'filt' || MODE === 'prio') { const C = p.C, r6 = (C[i] / C[i - 120] - 1) * 100, spike = p.V[i] > 2 * p.v20[i - 1];
      const bw = k => { const W = C.slice(k - 19, k + 1), m = W.reduce((a, b) => a + b, 0) / 20; return Math.sqrt(W.reduce((a, b) => a + (b - m) ** 2, 0) / 20) * 4 / m };
      let bmin = Infinity; for (let k = i - 119; k <= i; k++) bmin = Math.min(bmin, bw(k)); const sq = bw(i) <= bmin * 1.1, near = C[i] >= 0.95 * Math.max(...C.slice(i - 249, i + 1)) && C[i] > p.m200[i];
      if (t === 'fav' && (r6 > 50 || (spike && !sq))) t = 'neu';
      if (MODE === 'prio' && t === 'fav' && !(near || sq)) t = 'neu' }
    return { t, sw: swingNow({ rsi: p.rsi[i], hist: H.slice(Math.max(0, i - 299), i + 1) }).on } };
  R.forEach((r, i) => { const k = at[r.ds]; if (k == null) return; days[k].c[sym] = r.c;
    if (i < 262) return; const to20 = R.slice(i - 19, i + 1).reduce((p, x) => p + x.c * x.v, 0) / 20; if (to20 < 2e5) return;
    const a = st(i), b = st(i - 1), c = st(i - 2); if (!a) return;
    const conf = !b || a.t === b.t ? a.t : c && b.t === c.t ? b.t : 'neu';
    days[k].s[sym] = `-|${conf}|${a.sw ? 1 : 0}` });
}
const res = { from: sample[0], to: sample.at(-1), step: 5, note: 'हरेक 5 कारोबार दिनको नमुना; किन्ने समय = Murphy + सम्भावना मोडेल (Buy: Murphy अनुकूल र मोडेल Sell नभएको; Sell: मोडेल Sell); Graham को इतिहास नभएकाले समावेश छैन', sum: summarize(days, 5) };
fs.writeFileSync(out, JSON.stringify(res, null, 1));
for (const [k, v] of Object.entries(res.sum)) if (v.h20?.n) console.log(k.padEnd(9), ['h5', 'h10', 'h20', 'h60'].map(h => `${h} ${v[h].ex}% hit${v[h].hit} t${v[h].t} n${v[h].n}`).join(' | '));
