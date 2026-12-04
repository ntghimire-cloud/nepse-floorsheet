// Multi-horizon version of signal_search.js: every single and pair rule at 5/10/20/60/120/250 trading days.
// A rule PASSES a horizon when its excess over the market is positive with t ≥ 2 in BOTH 2018–23 and 2024–26 and its net return (after costs, CGT) beats the market's.
// Usage: node research/multi_horizon.js <nepse-data/data/company-wise> <data/index_hist/NEPSE.csv> <out.json>
// Every liquid stock-day 2018+ (20-day turnover ≥ Rs 5 lakh) gets 18 yes/no conditions. All singles, pairs and triples (~1000 rules)
// are scored on 2018–2023 ONLY; the best are then checked once on 2024–2026.
// Returns: buy at the next day's close, hold 20 or 60 trading days. "net" = after 0.37% per side and 5% CGT on gains.
// "excess" = gross return minus the average of all liquid stocks over the same window. t is clustered by date.
const fs = require('fs');
const { loadAll } = require('../scripts/lib_scan.js');
const [dir, idxCsv, out] = process.argv.slice(2);
const { groups } = loadAll(dir, null, Infinity);
const SIDE = 0.0037, CGT = 0.05, START = '2018-01-01';
const net = g => { const x = (1 + g) * (1 - SIDE) / (1 + SIDE) - 1; return (x > 0 ? x * (1 - CGT) : x) * 100 };
const ema = (a, n) => { const k = 2 / (n + 1), o = []; let e = a[0]; a.forEach((x, i) => { e = i ? x * k + e * (1 - k) : x; o.push(e) }); return o };
const sma = (a, n) => { const o = []; let s = 0; a.forEach((x, i) => { s += x; if (i >= n) s -= a[i - n]; o.push(i >= n - 1 ? s / n : null) }); return o };
const rsiA = C => { const n = 14, r = new Array(C.length).fill(null); let g = 0, l = 0; for (let i = 1; i < C.length; i++) { const d = C[i] - C[i - 1], u = Math.max(d, 0), dn = Math.max(-d, 0);
  if (i <= n) { g += u / n; l += dn / n; if (i === n) r[i] = l ? 100 - 100 / (1 + g / l) : 100 } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + dn) / n; r[i] = l ? 100 - 100 / (1 + g / l) : 100 } } return r };
const COND = ['20 EMA माथि र उक्लँदो', '200 MA माथि', '200 MA उक्लँदो', 'RSI > 70', 'RSI 50–70', 'RSI < 30', '52 हप्ते उच्चको 5% भित्र', '200 MA भन्दा 30%+ तल',
  'आज volume 2× भन्दा बढी', '20 दिनमा +10% भन्दा बढी', '20 दिनमा −10% भन्दा बढी झरेको', '6 महिनामा +50% भन्दा बढी', '6 महिनामा −30% भन्दा बढी झरेको',
  'OBV औसत माथि र CMF > 0.1', 'NEPSE 20 EMA माथि', '50% भन्दा बढी शेयर 50 MA माथि', 'बजार 200 MA माथि', 'Bollinger साँघुरो (squeeze)'];
// market
const IX = fs.readFileSync(idxCsv, 'utf8').trim().split('\n').slice(1).map(l => l.split(',')).map(r => [r[0], +r[4]]);
const ixE = ema(IX.map(r => r[1]), 20), ixM = sma(IX.map(r => r[1]), 200), mUp = {}, m200 = {};
IX.forEach((r, i) => { mUp[r[0]] = r[1] > ixE[i]; m200[r[0]] = ixM[i] != null && r[1] > ixM[i] });
// pass 1: per-stock arrays, breadth, benchmark
const P = {}, br = {}, bsum = {};
for (const [sym, R] of Object.entries(groups)) {
  const C = R.map(r => r.c), V = R.map(r => r.v);
  const p = { C, e20: ema(C, 20), m50: sma(C, 50), m200: sma(C, 200), rsi: rsiA(C), v20: sma(V, 20), to20: sma(R.map(r => r.c * r.v), 20), s20: sma(C.map(x => x * x), 20), m20: sma(C, 20) };
  P[sym] = p;
  R.forEach((r, i) => { if (r.ds < START || p.to20[i] == null || p.to20[i] < 5e5 || p.m50[i] == null) return;
    const b = (br[r.ds] ??= [0, 0]); b[1]++; if (r.c > p.m50[i]) b[0]++;
    for (const h of [5, 10, 20, 60, 120, 250]) if (i + 1 + h < R.length) { const x = (bsum[r.ds + h] ??= [0, 0]); x[0] += R[i + 1 + h].c / R[i + 1].c - 1; x[1]++ } });
}
// pass 2: observations
const dates = Object.keys(br).sort(), dIx = Object.fromEntries(dates.map((d, i) => [d, i]));
const HS = [5, 10, 20, 60, 120, 250], M = [], D = [], SI = [], II = []; G = HS.map(() => []), X = HS.map(() => []);
for (const [sym, R] of Object.entries(groups)) {
  const p = P[sym], C = p.C; let obv = 0; const OBV = [0]; for (let i = 1; i < R.length; i++) { obv += C[i] > C[i - 1] ? R[i].v : C[i] < C[i - 1] ? -R[i].v : 0; OBV.push(obv) }
  const obvA = sma(OBV, 50), bw = C.map((_, i) => p.m20[i] ? Math.sqrt(Math.max(p.s20[i] - p.m20[i] ** 2, 0)) * 4 / p.m20[i] : null);
  for (let i = 260; i < R.length - 6; i++) {
    const ds = R[i].ds; if (ds < START || !(p.to20[i] >= 5e5) || dIx[ds] == null) continue;
    const c = C[i], hi52 = Math.max(...C.slice(i - 249, i + 1));
    let mfv = 0, vs = 0; for (let k = i - 19; k <= i; k++) { const r = R[k], rg = r.h - r.l; if (rg > 0) mfv += ((r.c - r.l) - (r.h - r.c)) / rg * r.v; vs += r.v }
    const bwMin = Math.min(...bw.slice(i - 119, i + 1).filter(x => x != null));
    const b = [c > p.e20[i] && p.e20[i] > p.e20[i - 5], c > p.m200[i], p.m200[i] > p.m200[i - 20], p.rsi[i] > 70, p.rsi[i] >= 50 && p.rsi[i] <= 70, p.rsi[i] < 30,
      c >= 0.95 * hi52, c < 0.7 * p.m200[i], R[i].v > 2 * p.v20[i - 1], c / C[i - 20] > 1.1, c / C[i - 20] < 0.9, c / C[i - 120] > 1.5, c / C[i - 120] < 0.7,
      OBV[i] > obvA[i] && vs > 0 && mfv / vs > 0.1, !!mUp[ds], br[ds][0] / br[ds][1] > 0.5, !!m200[ds], bw[i] != null && bw[i] <= bwMin * 1.1];
    let m = 0; b.forEach((x, k) => { if (x) m |= 1 << k });
    M.push(m); D.push(dIx[ds]); SI.push(sym); II.push(i);
    HS.forEach((h, q) => { const j = i + 1 + h, bb = bsum[ds + h]; if (j < R.length && bb) { const g = R[j].c / R[i + 1].c - 1; G[q].push(g); X[q].push((g - bb[0] / bb[1]) * 100) } else { G[q].push(NaN); X[q].push(NaN) } });
  }
}
console.error('observations', M.length);
const NT = dates.findIndex(d => d >= '2024-01-01'), N = M.length;
const acc = (mask, q, test) => { let n = 0, sn = 0, sx = 0, w = 0, bm = 0; const ds = new Float64Array(dates.length);
  for (let k = 0; k < N; k++) { if ((M[k] & mask) !== mask || (D[k] >= NT) !== test || isNaN(X[q][k])) continue; n++; const g = G[q][k], nt = net(g); sn += nt; sx += X[q][k]; bm += net(g - X[q][k] / 100); if (X[q][k] > 0) w++; ds[D[k]] += X[q][k] }
  if (n < 1) return { n: 0 }; let qq = 0; for (const v of ds) qq += v * v;
  return { n, ex: +(sx / n).toFixed(2), net: +(sn / n).toFixed(2), mktNet: +(bm / n).toFixed(2), win: +(w / n * 100).toFixed(0), t: +(sx / Math.sqrt(qq)).toFixed(1) } };
const rules = []; const K = COND.length; for (let a = 0; a < K; a++) { rules.push([a]); for (let b = a + 1; b < K; b++) rules.push([a, b]) }
const res = {};
HS.forEach((h, q) => { const L = [];
  for (const r of rules) { const mask = r.reduce((m, k) => m | 1 << k, 0), tr = acc(mask, q, false); if (tr.n < 300) continue; const te = acc(mask, q, true); if (te.n < 100) continue;
    L.push({ name: r.map(k => COND[k]).join(' + '), tr, te, pass: tr.ex > 0 && tr.t >= 2 && te.ex > 0 && te.t >= 2 && te.net > te.mktNet, fail: tr.ex < 0 && tr.t <= -2 && te.ex < 0 && te.t <= -2 }) }
  res[h] = { all: { tr: acc(0, q, false), te: acc(0, q, true) }, nRules: L.length, pass: L.filter(x => x.pass).sort((a, b) => b.te.ex - a.te.ex), avoid: L.filter(x => x.fail).sort((a, b) => a.te.ex - b.te.ex) } });
// trade-level check: one position per stock at a time (no overlapping days from the same episode)
const trade = (mask, q, test) => { const h = HS[q]; let n = 0, sn = 0, sx = 0, bm = 0, w = 0, last = {}; const eps = new Set();
  for (let k = 0; k < N; k++) { if ((M[k] & mask) !== mask || (D[k] >= NT) !== test || isNaN(X[q][k])) continue; if (last[SI[k]] != null && II[k] <= last[SI[k]]) continue;
    last[SI[k]] = II[k] + h; n++; const g = G[q][k]; sn += net(g); sx += X[q][k]; bm += net(g - X[q][k] / 100); if (X[q][k] > 0) w++ }
  return n ? { n, ex: +(sx / n).toFixed(2), net: +(sn / n).toFixed(2), mktNet: +(bm / n).toFixed(2), win: +(w / n * 100).toFixed(0) } : { n: 0 } };
HS.forEach((h, q) => { for (const x of [...res[h].pass, ...res[h].avoid]) { const mask = x.name.split(' + ').reduce((m, nm) => m | 1 << COND.indexOf(nm), 0); x.trTrade = trade(mask, q, false); x.teTrade = trade(mask, q, true);
  x.tradePass = x.pass && x.trTrade.ex > 0 && x.teTrade.ex > 0 && x.teTrade.net > x.teTrade.mktNet && x.teTrade.n >= 20 } });
fs.writeFileSync(out, JSON.stringify({ generated: new Date().toISOString(), horizons: HS, res }, null, 1));
for (const h of HS) { const r = res[h]; console.log(`\n=== ${h} दिन: ${r.nRules} नियम, पास ${r.pass.length}, दुवै अवधिमा नराम्रो ${r.avoid.length} | सबै: test net ${r.all.te.net}`);
  r.pass.forEach(x => console.log(x.tradePass ? '  TRADE-PASS' : '  obs-only ', x.name, '| trade tr ex', x.trTrade.ex, 'n', x.trTrade.n, '| te ex', x.teTrade.ex, 'net', x.teTrade.net, 'mkt', x.teTrade.mktNet, 'win', x.teTrade.win, 'n', x.teTrade.n));
  r.avoid.slice(0, 4).forEach(x => console.log('  AVOID', x.name, '| trade te ex', x.teTrade.ex, 'n', x.teTrade.n)) }
