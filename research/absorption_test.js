// अवशोषण (absorption) सूचक backtest — Wyckoff "effort vs result": पैसाको प्रवाह बाहिर तर निरन्तर खरिदकर्ता र मूल्य जोगिएको।
// Usage: node research/absorption_test.js <nepse-floorsheet-archive/Summary> <nepse-data/data/company-wise> [out.json]
// States (every floorsheet day, liquid ≥ Rs 5 lakh 20-day turnover):
//  flow in/out = 2 of 3: OBV 20d, CMF 5d, broker asym (same as dashboard Wyckoff); buyer = persistent top-5 net buyer (≥70% of last 10 days, top5 ≥30%)
//  held/broken = close not / is at a new 60-day closing low or 20-day return < −5%
// Results: forward 20/60-day excess vs equal-weight liquid universe, per-date mean, Newey-West t. 2025 = train, 2026 = test.
const fs = require('fs'), path = require('path'); const { loadAll } = require('../scripts/lib_scan.js');
const [SUM, CW, OUT] = process.argv.slice(2);
const files = fs.readdirSync(SUM).filter(f => f.endsWith('_brokers.csv')).sort(); const DATES = files.map(f => f.slice(0, 10));
const F = {}; files.forEach((f, di) => { const L = fs.readFileSync(path.join(SUM, f), 'utf8').split('\n'); const h = L[0].split(',');
  const ib = h.indexOf('broker_id'), is = h.indexOf('stock_symbol'), iq = h.indexOf('buy_qty'), ia = h.indexOf('buy_amount'), isq = h.indexOf('sell_qty');
  for (let k = 1; k < L.length; k++) { const p = L[k].split(','); if (p.length < h.length) continue; const off = p.length - h.length; ((F[p[is + off]] ??= {})[di] ??= new Map()).set(p[ib], [+p[iq + off], +p[isq + off], +p[ia + off]]) } });
const { groups } = loadAll(CW, null, Infinity);
const sma = (a, n) => { const o = new Array(a.length).fill(null); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n } return o };
const PX = {}; for (const [s, R] of Object.entries(groups)) { const m = {}; R.forEach((r, i) => m[r.ds] = i); PX[s] = { C: R.map(r => r.c), H: R.map(r => r.h), L: R.map(r => r.l), V: R.map(r => r.v || 0), m, to: sma(R.map(r => r.c * (r.v || 0)), 20) } }
// market forward by date (all liquid stocks)
const MK = { 20: {}, 60: {} }; for (const d of DATES) for (const h of [20, 60]) { let s = 0, n = 0; for (const P of Object.values(PX)) { const i = P.m[d]; if (i == null || !(P.to[i] >= 5e5) || i + 1 + h >= P.C.length) continue; s += P.C[i + 1 + h] / P.C[i + 1] - 1; n++ } if (n >= 20) MK[h][d] = s / n }
function agg(sym, a, b) { const W = new Map(); let tot = 0; for (let d = Math.max(0, a); d <= b; d++) { const M = F[sym]?.[d]; if (!M) continue; for (const [id, [bq, sq]] of M) { const x = W.get(id) || [0, 0]; x[0] += bq; x[1] += sq; W.set(id, x); tot += bq } } return { W, tot } }
function asymTop(W, tot) { let hb = 0, hs = 0, nb = []; for (const [, [b, s]] of W) { hb += (b / tot) ** 2; hs += (s / tot) ** 2; if (b > s) nb.push(b - s) } nb.sort((a, b) => b - a); return { asym: (hb - hs) * 100, top5b: nb.slice(0, 5).reduce((a, z) => a + z, 0) / tot * 100 } }
function persist(sym, t) { const days = []; for (let d = Math.max(0, t - 9); d <= t; d++) { const M = F[sym]?.[d]; if (!M) continue; days.push([...M].map(([id, [b, s]]) => [id, b - s]).filter(z => z[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(z => z[0])) }
  if (days.length < 5) return null; const c = {}; days.forEach(d => d.forEach(id => c[id] = (c[id] || 0) + 1)); const [id, b] = Object.entries(c).sort((a, b) => b[1] - a[1])[0] || [null, 0];
  const x = agg(sym, t - 4, t); return x.tot && b / days.length >= 0.7 && asymTop(x.W, x.tot).top5b >= 30 ? id : null }
function cost(sym, id, t) { let q = 0, a = 0; for (let d = Math.max(0, t - 19); d <= t; d++) { const v = F[sym]?.[d]?.get(id); if (v) { q += v[0]; a += v[2] } } return q ? a / q : null }
const OBS = []; const STATE = {}; // STATE[sym][t] = state
for (let t = 19; t < DATES.length; t++) { const d = DATES[t];
  for (const sym of Object.keys(F)) { const P = PX[sym]; const i = P?.m[d]; if (i == null || i < 260 || !(P.to[i] >= 5e5)) continue; const C = P.C, c = C[i];
    const a5 = agg(sym, t - 4, t); if (!a5.tot) continue; const { asym } = asymTop(a5.W, a5.tot);
    let obv = 0, O = [0]; for (let k = i - 40; k <= i; k++) { obv += C[k] > C[k - 1] ? P.V[k] : C[k] < C[k - 1] ? -P.V[k] : 0; O.push(obv) } const obvUp = O.at(-1) > O[O.length - 21];
    let mfv = 0, vv = 0; for (let k = i - 4; k <= i; k++) { const hl = P.H[k] - P.L[k]; mfv += hl ? ((2 * C[k] - P.H[k] - P.L[k]) / hl) * P.V[k] : 0; vv += P.V[k] } const cmf = vv ? mfv / vv : 0;
    const fin = [obvUp, cmf > 0, asym >= 3].filter(Boolean).length, flow = fin >= 2 ? 'in' : 3 - fin >= 2 ? 'out' : 'mix';
    const buyer = persist(sym, t); const lo60 = Math.min(...C.slice(i - 60, i)), hi60 = Math.max(...C.slice(i - 60, i)), r20 = c / C[i - 20] - 1;
    const broken = c <= lo60 || r20 < -0.05;
    const W = C.slice(i - 59, i + 1), rng = Math.max(...W) / Math.min(...W) - 1, hi250 = Math.max(...C.slice(i - 249, i + 1)), r250 = c / C[i - 249] - 1;
    const wyDist = rng <= 0.18 && (r250 > 0.3 || c >= 0.85 * hi250) && flow === 'out';
    const st = flow === 'in' ? (buyer ? 'A बलियो सञ्चय' : 'E साना लगानीकर्ता') : flow === 'out' ? (buyer ? (broken ? 'C असफल अवशोषण' : 'B अवशोषण') : 'D शुद्ध वितरण') : (buyer ? 'F मिश्रित+खरिदकर्ता' : 'G मिश्रित');
    (STATE[sym] ??= [])[t] = st;
    const o = { d, t, sym, st, wyDist, i, hiBreak: c > hi60, loBreak: c < lo60 };
    if (buyer && st[0] === 'B') { const k = cost(sym, buyer, t); o.aboveCost = k ? c >= k : null }
    for (const h of [20, 60]) if (i + 1 + h < C.length && MK[h][d] != null) o['x' + h] = C[i + 1 + h] / C[i + 1] - 1 - MK[h][d];
    OBS.push(o) } }
function nw(S, key) { const byD = {}; S.forEach(o => { if (o[key] != null) (byD[o.d] ??= []).push(o[key]) }); const D = Object.keys(byD).sort().map(k => byD[k].reduce((p, v) => p + v, 0) / byD[k].length); if (D.length < 3) return { x: null, t: null, dates: D.length };
  const mu = D.reduce((p, v) => p + v, 0) / D.length, dd = D.map(x => x - mu), L = key === 'x60' ? 11 : 4; let lr = dd.reduce((p, v) => p + v * v, 0) / dd.length; for (let l = 1; l <= L && l < dd.length; l++) { let c = 0; for (let j = l; j < dd.length; j++) c += dd[j] * dd[j - l]; lr += 2 * (1 - l / (L + 1)) * c / dd.length }
  return { x: +(mu * 100).toFixed(2), t: +(mu / Math.sqrt(Math.max(lr, 1e-12) / dd.length)).toFixed(1), dates: D.length } }
const yr = o => o.d.slice(0, 4);
const res = {}; const add = (name, fn, every5 = true) => { res[name] = {}; for (const y of ['2025', '2026']) { const S = OBS.filter(o => yr(o) === y && (!every5 || o.t % 5 === 0) && fn(o)); res[name][y] = { n: S.length, d20: nw(S, 'x20'), d60: nw(S, 'x60') } } };
for (const s of ['A बलियो सञ्चय', 'B अवशोषण', 'C असफल अवशोषण', 'D शुद्ध वितरण', 'E साना लगानीकर्ता', 'F मिश्रित+खरिदकर्ता', 'G मिश्रित']) add(s, o => o.st === s);
add('B + Wyckoff Distribution (MEN जस्तो)', o => o.st[0] === 'B' && o.wyDist);
add('D + Wyckoff Distribution', o => o.st[0] === 'D' && o.wyDist);
add('B, मूल्य खरिदकर्ताको लागतमाथि', o => o.st[0] === 'B' && o.aboveCost === true);
add('B, मूल्य खरिदकर्ताको लागततल', o => o.st[0] === 'B' && o.aboveCost === false);
// break events (daily, once per 20 days per stock): prior 20 floorsheet days had a B state
const recentB = o => { const S = STATE[o.sym]; for (let k = o.t - 20; k < o.t; k++) if (S?.[k]?.[0] === 'B') return true; return false };
const dedupe = fn => { const last = {}; return o => { if (!fn(o)) return false; if (last[o.sym] != null && o.t - last[o.sym] < 20) return false; last[o.sym] = o.t; return true } };
add('अवशोषणपछि 60 दिने उच्च तोड्यो', dedupe(o => o.hiBreak && recentB(o)), false);
add('अवशोषणपछि 60 दिने न्यून तोड्यो', dedupe(o => o.loBreak && recentB(o)), false);
add('तुलना: अवशोषण बिना 60 दिने उच्च तोड्यो', dedupe(o => o.hiBreak && !recentB(o)), false);
add('तुलना: अवशोषण बिना 60 दिने न्यून तोड्यो', dedupe(o => o.loBreak && !recentB(o)), false);
const now = OBS.filter(o => o.d === DATES.at(-1) && ['MEN', 'HDL'].includes(o.sym)).map(o => ({ sym: o.sym, st: o.st, wyDist: o.wyDist, aboveCost: o.aboveCost }));
res.now = now;
if (OUT) fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
for (const [k, v] of Object.entries(res)) { if (k === 'now') { console.log('अहिले', JSON.stringify(v)); continue } console.log(k.padEnd(40), ['2025', '2026'].map(y => `${y}: n${v[y].n} 20d ${v[y].d20.x}(${v[y].d20.t}) 60d ${v[y].d60.x}(${v[y].d60.t})`).join(' | ')) }
