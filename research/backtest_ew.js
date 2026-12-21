// Elliott Wave (नियममा आधारित) — मासिक self-retest को लागि। docs/lib-ew.js कै नियम (10% ZigZag)।
// Usage: node research/backtest_ew.js <nepse-data/data/company-wise> <out.json>
// Events: w2 = Wave 2 (38–79% फिर्ता) पुष्टि भएको भोलिपल्ट, w3 = Wave 1 शिखर तोडेको भोलिपल्ट, w5 = पाँच लहर पूरा पुष्टि भएको भोलिपल्ट (बिक्री/चेतावनी)।
// Liquid only (20 दिने औसत कारोबार ≥ रु 5 लाख), 2018+। Excess = समान-भार तरल बजारभन्दा; train 2018–2023, test 2024+; t मितिअनुसार cluster।
const fs = require('fs');
const { loadAll } = require('../scripts/lib_scan.js');
const EW = require('../docs/lib-ew.js');
const [dir, out] = process.argv.slice(2);
const { groups } = loadAll(dir, null, Infinity);
const HS = [20, 60], START = '2018-01-01', sum = a => a.reduce((x, y) => x + y, 0), r2 = x => Math.round(x * 100) / 100;
const bench = {}, to20s = {};
for (const [sym, R] of Object.entries(groups)) { const n = R.length, to20 = new Array(n).fill(0); let t = 0;
  for (let i = 0; i < n; i++) { t += R[i].c * R[i].v; if (i >= 20) t -= R[i - 20].c * R[i - 20].v; to20[i] = i >= 19 ? t / 20 : 0 }
  to20s[sym] = to20;
  for (let i = 25; i < n - 1; i++) { if (R[i].ds < START || to20[i] < 5e5) continue;
    for (const h of HS) { if (i + h >= n) continue; const x = ((bench[R[i].ds] ??= {})[h] ??= [0, 0]); x[0] += (R[i + h].c / R[i].c - 1) * 100; x[1]++ } } }
const bmk = (ds, h) => { const x = bench[ds]?.[h]; return x && x[1] >= 20 ? x[0] / x[1] : null };
const obs = [];
for (const [sym, R] of Object.entries(groups)) { const n = R.length; if (n < 120) continue;
  for (const ev of EW.events(R.map(r => r.c))) { const e = ev.e; if (R[e].ds < START || to20s[sym][e - 1] < 5e5) continue;
    const o = { k: ev.k, gold: ev.gold, ds: R[e].ds };
    for (const h of HS) { if (e + h >= n) continue; const bm = bmk(R[e].ds, h); if (bm == null) continue; o['x' + h] = (R[e + h].c / R[e].c - 1) * 100 - bm }
    obs.push(o) } }
const stat = (L, h) => { L = L.filter(o => o['x' + h] != null); if (L.length < 30) return { n: L.length };
  const d = {}; for (const o of L) d[o.ds] = (d[o.ds] || 0) + o['x' + h]; const S = Object.values(d), tot = sum(S);
  return { n: L.length, ex: r2(tot / L.length), t: r2(tot / Math.sqrt(sum(S.map(v => v * v)))), hit: r2(L.filter(o => o['x' + h] > 0).length / L.length * 100) } };
const DEF = { w2: ['Wave 2 Fibonacci खरिद', 1, o => o.k === 'w2'], w2g: ['Wave 2 golden (50–61.8%)', 1, o => o.k === 'w2' && o.gold], w3: ['Wave 3 breakout', 1, o => o.k === 'w3'], w5: ['Wave 5 पूरा (चेतावनी)', -1, o => o.k === 'w5'] };
const res = { generated: new Date().toISOString(), patterns: {} };
for (const [k, [name, side, f]] of Object.entries(DEF)) { const L = obs.filter(f); const p = res.patterns[k] = { name, side };
  for (const h of HS) { p['train' + h] = stat(L.filter(o => o.ds <= '2023-12-31'), h); p['test' + h] = stat(L.filter(o => o.ds >= '2024-01-01'), h) } }
fs.writeFileSync(out, JSON.stringify(res, null, 1));
const fmt = s => s.ex == null ? `n${s.n}` : `${s.ex >= 0 ? '+' : ''}${s.ex} (t ${s.t}, n${s.n})`;
for (const v of Object.values(res.patterns)) console.log(v.name.padEnd(28), '| 60d train', fmt(v.train60).padEnd(24), 'test', fmt(v.test60));
