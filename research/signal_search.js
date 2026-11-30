// Systematic search for the highest-return signal combinations, with a strict out-of-sample check.
// Usage: node research/signal_search.js <nepse-data/data/company-wise> <data/index_hist/NEPSE.csv> <out.json>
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
    for (const h of [20, 60]) if (i + 1 + h < R.length) { const x = (bsum[r.ds + h] ??= [0, 0]); x[0] += R[i + 1 + h].c / R[i + 1].c - 1; x[1]++ } });
}
// pass 2: observations
const dates = Object.keys(br).sort(), dIx = Object.fromEntries(dates.map((d, i) => [d, i]));
const M = [], D = [], G20 = [], G60 = [], X20 = [], X60 = [];
for (const [sym, R] of Object.entries(groups)) {
  const p = P[sym], C = p.C; let obv = 0; const OBV = [0]; for (let i = 1; i < R.length; i++) { obv += C[i] > C[i - 1] ? R[i].v : C[i] < C[i - 1] ? -R[i].v : 0; OBV.push(obv) }
  const obvA = sma(OBV, 50), bw = C.map((_, i) => p.m20[i] ? Math.sqrt(Math.max(p.s20[i] - p.m20[i] ** 2, 0)) * 4 / p.m20[i] : null);
  for (let i = 260; i < R.length - 61; i++) {
    const ds = R[i].ds; if (ds < START || !(p.to20[i] >= 5e5) || dIx[ds] == null) continue;
    const c = C[i], hi52 = Math.max(...C.slice(i - 249, i + 1));
    let mfv = 0, vs = 0; for (let k = i - 19; k <= i; k++) { const r = R[k], rg = r.h - r.l; if (rg > 0) mfv += ((r.c - r.l) - (r.h - r.c)) / rg * r.v; vs += r.v }
    const bwMin = Math.min(...bw.slice(i - 119, i + 1).filter(x => x != null));
    const b = [c > p.e20[i] && p.e20[i] > p.e20[i - 5], c > p.m200[i], p.m200[i] > p.m200[i - 20], p.rsi[i] > 70, p.rsi[i] >= 50 && p.rsi[i] <= 70, p.rsi[i] < 30,
      c >= 0.95 * hi52, c < 0.7 * p.m200[i], R[i].v > 2 * p.v20[i - 1], c / C[i - 20] > 1.1, c / C[i - 20] < 0.9, c / C[i - 120] > 1.5, c / C[i - 120] < 0.7,
      OBV[i] > obvA[i] && vs > 0 && mfv / vs > 0.1, !!mUp[ds], br[ds][0] / br[ds][1] > 0.5, !!m200[ds], bw[i] != null && bw[i] <= bwMin * 1.1];
    let m = 0; b.forEach((x, k) => { if (x) m |= 1 << k });
    const g20 = R[i + 21].c / R[i + 1].c - 1, g60 = R[i + 61].c / R[i + 1].c - 1, b20 = bsum[ds + 20], b60 = bsum[ds + 60];
    if (!b20 || !b60) continue;
    M.push(m); D.push(dIx[ds]); G20.push(g20); G60.push(g60); X20.push((g20 - b20[0] / b20[1]) * 100); X60.push((g60 - b60[0] / b60[1]) * 100);
  }
}
console.error('observations', M.length);
const NT = dates.findIndex(d => d >= '2024-01-01'), N = M.length;
const acc = (mask, test) => { let n = 0, s20 = 0, s60 = 0, x20 = 0, x60 = 0, w20 = 0; const ds = new Float64Array(dates.length); let nd = 0;
  for (let k = 0; k < N; k++) { if ((M[k] & mask) !== mask || (D[k] >= NT) !== test) continue; n++; const a = net(G20[k]); s20 += a; s60 += net(G60[k]); x20 += X20[k]; x60 += X60[k]; if (a > 0) w20++; if (!ds[D[k]]) nd++; ds[D[k]] += X20[k] }
  if (n < 1) return { n: 0 }; let q = 0; for (const v of ds) q += v * v;
  return { n, days: nd, net20: +(s20 / n).toFixed(2), net60: +(s60 / n).toFixed(2), ex20: +(x20 / n).toFixed(2), ex60: +(x60 / n).toFixed(2), win20: +(w20 / n * 100).toFixed(0), t: +(x20 / Math.sqrt(q)).toFixed(1) } };
const rules = []; const K = COND.length;
for (let a = 0; a < K; a++) { rules.push([a]); for (let b = a + 1; b < K; b++) { rules.push([a, b]); for (let c = b + 1; c < K; c++) rules.push([a, b, c]) } }
const res = rules.map(r => { const mask = r.reduce((m, k) => m | 1 << k, 0); return { r, name: r.map(k => COND[k]).join(' + '), train: acc(mask, false) } })
  .filter(x => x.train.n >= 300 && x.train.days >= 60);
const best = res.sort((a, b) => b.train.ex20 - a.train.ex20).slice(0, 25);
const bestRaw = [...res].sort((a, b) => b.train.net20 - a.train.net20).slice(0, 10);
for (const x of [...best, ...bestRaw]) if (!x.test) { const mask = x.r.reduce((m, k) => m | 1 << k, 0); x.test = acc(mask, true) }
const all = { train: acc(0, false), test: acc(0, true) };
fs.writeFileSync(out, JSON.stringify({ generated: new Date().toISOString(), nObs: N, nRules: rules.length, nTested: res.length, all, bestExcess: best, bestNet: bestRaw }, null, 1));
const fmt = s => s.n ? `ex20 ${s.ex20} net20 ${s.net20} net60 ${s.net60} win ${s.win20}% t ${s.t} n ${s.n}` : 'n 0';
console.log('ALL train', fmt(all.train), '| test', fmt(all.test));
console.log('--- top by train excess (20d) ---'); best.slice(0, 15).forEach(x => console.log(x.name, '\n   train', fmt(x.train), '\n   test ', fmt(x.test)));
console.log('--- top by train net20 ---'); bestRaw.slice(0, 5).forEach(x => console.log(x.name, '\n   train', fmt(x.train), '\n   test ', fmt(x.test)));
