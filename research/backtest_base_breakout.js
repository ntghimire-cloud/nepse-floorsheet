// Pattern (a) 'base below 200 MA then breakout with volume' as real trades with costs and CGT (one position per stock at a time).
// Usage: node research/backtest_short_setups.js <company-wise> <data/index_hist/NEPSE.csv> <out.json>
// Usage: node research/backtest_horizons.js <nepse-data/data/company-wise> <data/index_hist/NEPSE.csv> <out.json>
//
// Costs per side (trade of ~Rs 1 lakh): broker 0.33% + SEBON 0.015% + DP Rs 25 (0.025%) = 0.37%; round trip 0.74%.
// CGT 5% of a profitable trade (held < 365 days). All returns below are NET of these.
// Entry always at the close of the day AFTER the signal (no look-ahead). Liquid stocks only (20-day turnover ≥ Rs 5 lakh).
//
// SHORT (swing, 1–4 weeks):
//   market: NEPSE close above its 20-day EMA and ≥ 50% of liquid stocks above their 50-day MA (variants without it)
//   stock : close > 50 MA, 20 EMA rising (vs 5 days ago); in the last 3 days a low came within 1% of the 20 EMA,
//           today closes above the 20 EMA and above yesterday's high; 3-day avg volume below the 20-day avg (quiet pullback);
//           RSI(14) 40–70.
//   exit  : stop = lowest low of last 5 days − 1% (skip if risk > 8%); target = entry + 2 × risk;
//           stop/target checked on daily high/low (gap below stop exits at the open); else close below 20 EMA; else 20 days.
// MEDIUM (1–6 months): every 5th day, the dashboard's Murphy stance (stockTech) is "positive/cautious positive" and close > 200 MA
//           with the 200 MA rising → buy. Re-checked every 5 days: exit when the stance turns weak/negative or close < 200 MA; max 120 days.
// Benchmark: the equal-weight average of all liquid stocks over the same holding window (gross), reported as "excess".
const fs = require('fs');
const { DEF, analyze, loadAll } = require('../scripts/lib_scan.js');
const { stockTech, setFlow } = require('../scripts/build_reviews.js');
const { lvl, flow } = require('../scripts/lib_levels.js');
const [dir, idxCsv, out] = process.argv.slice(2);
const { groups } = loadAll(dir, null, Infinity);
const START = '2018-01-01', SIDE = 0.0037, CGT = 0.05;
const sum = a => a.reduce((x, y) => x + y, 0), r2 = x => x == null || !isFinite(x) ? null : Math.round(x * 100) / 100;
const net = (buy, sell) => { const g = sell * (1 - SIDE) / (buy * (1 + SIDE)) - 1; return (g > 0 ? g * (1 - CGT) : g) * 100 };
const ema = (a, n) => { const k = 2 / (n + 1), o = []; let e = a[0]; a.forEach((x, i) => { e = i ? x * k + e * (1 - k) : x; o.push(e) }); return o };
const sma = (a, n) => { const o = []; let s = 0; a.forEach((x, i) => { s += x; if (i >= n) s -= a[i - n]; o.push(i >= n - 1 ? s / n : null) }); return o };
const rsi = (C, n = 14) => { const r = new Array(C.length).fill(null); let g = 0, l = 0; for (let i = 1; i < C.length; i++) { const d = C[i] - C[i - 1], u = Math.max(d, 0), dn = Math.max(-d, 0);
  if (i <= n) { g += u / n; l += dn / n; if (i === n) r[i] = l ? 100 - 100 / (1 + g / l) : 100 } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + dn) / n; r[i] = l ? 100 - 100 / (1 + g / l) : 100 } } return r };

// market state per date
const IX = fs.readFileSync(idxCsv, 'utf8').trim().split('\n').slice(1).map(l => l.split(',')).map(r => [r[0], +r[4]]);
const ixE = ema(IX.map(r => r[1]), 20), ixUp = {}; IX.forEach((r, i) => ixUp[r[0]] = r[1] > ixE[i]);
const P = {}, br = {}, liqDay = {};
for (const [sym, R] of Object.entries(groups)) {
  const C = R.map(r => r.c), V = R.map(r => r.v);
  const p = { C, e20: ema(C, 20), m50: sma(C, 50), m200: sma(C, 200), rsi: rsi(C), v20: sma(V, 20), to20: sma(R.map(r => r.c * r.v), 20) };
  P[sym] = p;
  R.forEach((r, i) => { if (r.ds < START || p.m50[i] == null || p.to20[i] < 5e5) return; const b = (br[r.ds] ??= [0, 0]); b[1]++; if (r.c > p.m50[i]) b[0]++ });
}
const mktOk = ds => ixUp[ds] && br[ds] && br[ds][1] >= 50 && br[ds][0] / br[ds][1] >= 0.5;
// benchmark: equal-weight gross return of liquid stocks from date a to date b (entry/exit closes)
const dIdx = {}; for (const [sym, R] of Object.entries(groups)) { const m = {}; R.forEach((r, i) => m[r.ds] = i); dIdx[sym] = m }
const benchCache = {};
const bench = (a, b) => { const k = a + b; if (k in benchCache) return benchCache[k]; let s = 0, n = 0;
  for (const [sym, R] of Object.entries(groups)) { const i = dIdx[sym][a], j = dIdx[sym][b]; if (i == null || j == null || P[sym].to20[i] < 5e5) continue; s += R[j].c / R[i].c - 1; n++ }
  return benchCache[k] = n >= 20 ? s / n * 100 : null };


// ATR(14)
for (const [sym, R] of Object.entries(groups)) { const p = P[sym], tr = R.map((r, i) => i ? Math.max(r.h - r.l, Math.abs(r.h - R[i - 1].c), Math.abs(r.l - R[i - 1].c)) : r.h - r.l); p.atr = sma(tr, 14); p.hi52 = R.map((r, i) => i >= 249 ? Math.max(...p.C.slice(i - 249, i + 1)) : null) }
const rngOk = (p, i) => { const W = p.C.slice(i - 59, i + 1); return Math.max(...W) / Math.min(...W) - 1 < 0.20 };
const v5r = (R, i) => R.slice(i - 4, i + 1).reduce((a, r) => a + r.v, 0) / 5 / (R.slice(i - 24, i - 4).reduce((a, r) => a + r.v, 0) / 20);
const SETUPS = {
  // pattern (a): base below a falling/flat 200 MA, then a breakout above the 20 and 50 MA with volume
  BASE: (p, R, i) => p.m200[i] && p.C[i] < p.m200[i] && rngOk(p, i) && p.C[i] > p.m50[i] && p.C[i] > p.C.slice(i - 19, i + 1).reduce((a, b) => a + b, 0) / 20 && p.rsi[i] >= 55 && p.rsi[i] <= 70 && v5r(R, i) >= 1.5,
  BASE_NOVOL: (p, R, i) => p.m200[i] && p.C[i] < p.m200[i] && rngOk(p, i) && p.C[i] > p.m50[i] && p.C[i] > p.C.slice(i - 19, i + 1).reduce((a, b) => a + b, 0) / 20 && p.rsi[i] >= 55 && p.rsi[i] <= 70 };
const EXITS = { h20: '20 दिन राख्ने (खरिद मूल्यबाट 20% close stop)', h60: '60 दिन राख्ने (खरिद मूल्यबाट 20% close stop)' };
const T = {};
for (const sk in SETUPS) for (const ek in EXITS) T[sk + '_' + ek] = [];
for (const [sym, R] of Object.entries(groups)) {
  const p = P[sym], n = R.length; const busy = {};
  for (let i = 260; i < n - 2; i++) {
    if (R[i].ds < START || !(p.to20[i] >= 5e5)) continue;
    for (const sk in SETUPS) { if (!SETUPS[sk](p, R, i)) continue;
      for (const ek in EXITS) { const key = sk + '_' + ek; if (i + 1 <= (busy[key] ?? -1)) continue;
        const en = i + 1, buy = R[en].c, H = ek === 'h20' ? 20 : 60; let ex = null, px = null, why = '';
        for (let k = en + 1; k < Math.min(n, en + H + 1); k++) { if (R[k].c <= buy * 0.8) { ex = k; px = R[k].c; why = 'stop'; break } if (k === en + H) { ex = k; px = R[k].c; why = 'time' } }
        if (ex == null) continue; busy[key] = ex;
        T[key].push({ sym, ds: R[en].ds, days: ex - en, net: net(buy, px), gross: (px / buy - 1) * 100, why, bm: bench(R[en].ds, R[ex].ds) }) } } } }
// ---------- summary ----------
const summ = L => { if (!L.length) return { n: 0 }; const W = L.filter(t => t.net > 0), Ls = L.filter(t => t.net <= 0), X = L.filter(t => t.bm != null);
  return { n: L.length, avgNet: r2(sum(L.map(t => t.net)) / L.length), medNet: r2(L.map(t => t.net).sort((a, b) => a - b)[L.length >> 1]), win: r2(W.length / L.length * 100),
    avgWin: r2(W.length ? sum(W.map(t => t.net)) / W.length : 0), avgLoss: r2(Ls.length ? sum(Ls.map(t => t.net)) / Ls.length : 0), days: r2(sum(L.map(t => t.days)) / L.length),
    excessGross: r2(sum(X.map(t => t.gross - t.bm)) / X.length), bmGross: r2(sum(X.map(t => t.bm)) / X.length),
    exits: Object.fromEntries(['target', 'stop', 'ema', 'time', 'ma200', 'stance'].map(k => [k, L.filter(t => t.why === k).length]).filter(x => x[1])) } };
const split = L => ({ all: summ(L), train: summ(L.filter(t => t.ds <= '2023-12-31')), test: summ(L.filter(t => t.ds >= '2024-01-01')),
  byYear: Object.fromEntries([...new Set(L.map(t => t.ds.slice(0, 4)))].sort().map(y => [y, (s => ({ n: s.n, avgNet: s.avgNet, win: s.win }))(summ(L.filter(t => t.ds.startsWith(y))))])) });
const res = { generated: new Date().toISOString(), costs: { perSide: SIDE * 100, cgt: CGT * 100 }, exits: EXITS, results: Object.fromEntries(Object.entries(T).map(([k, L]) => [k, split(L)])) };
fs.writeFileSync(out, JSON.stringify(res, null, 1));
for (const [k, v] of Object.entries(res.results)) { console.log('==', k); for (const q of ['train', 'test']) console.log(q, JSON.stringify(v[q])) }
