// Probability model: P(stock beats the average liquid stock over the next 20 trading days), logistic regression.
// Fitted on 2018–2023 only, checked once on 2024–2026. Usage: node research/prob_model.js <company-wise> <NEPSE.csv> <model.json>
const fs = require('fs');
const { loadAll } = require('../scripts/lib_scan.js');
const { prep, featuresAt, FEAT, prob, ema, sma } = require('../scripts/lib_prob.js');
const [dir, idxCsv, out] = process.argv.slice(2);
const { groups } = loadAll(dir, null, Infinity);
const START = '2018-01-01', SIDE = 0.0037, CGT = 0.05, HZ = 20;
const net = g => { const x = (1 + g) * (1 - SIDE) / (1 + SIDE) - 1; return (x > 0 ? x * (1 - CGT) : x) * 100 };
const IX = fs.readFileSync(idxCsv, 'utf8').trim().split('\n').slice(1).map(l => l.split(',')).map(r => [r[0], +r[4]]);
const ixE = ema(IX.map(r => r[1]), 20), up = {}; IX.forEach((r, i) => up[r[0]] = r[1] > ixE[i]);
const P = {}, br = {}, bm = {};
for (const [sym, R] of Object.entries(groups)) { const H = R.map(r => [r.ds, r.o, r.h, r.l, r.c, r.v]), p = prep(H), m50 = sma(p.C, 50); P[sym] = p; p.ds = R.map(r => r.ds);
  R.forEach((r, i) => { if (r.ds < START || !(p.to20[i] >= 5e5) || m50[i] == null) return; const b = (br[r.ds] ??= [0, 0]); b[1]++; if (r.c > m50[i]) b[0]++;
    if (i + 1 + HZ < R.length) { const x = (bm[r.ds] ??= [0, 0]); x[0] += R[i + 1 + HZ].c / R[i + 1].c - 1; x[1]++ } }) }
const X = [], Y = [], D = [], G = [], EX = [];
for (const [sym, p] of Object.entries(P)) for (let i = 252; i < p.C.length - HZ - 1; i++) {
  const ds = p.ds[i]; if (ds < START || !(p.to20[i] >= 5e5) || !br[ds] || br[ds][1] < 30 || !bm[ds]) continue;
  const f = featuresAt(p, i, { up: !!up[ds], breadth: br[ds][0] / br[ds][1] }); if (!f) continue;
  const g = p.C[i + 1 + HZ] / p.C[i + 1] - 1, ex = (g - bm[ds][0] / bm[ds][1]) * 100;
  X.push(f); Y.push(ex > 0 ? 1 : 0); D.push(ds); G.push(g); EX.push(ex) }
const N = X.length, K = FEAT.length, tr = D.map(d => d <= '2023-12-31');
console.error('rows', N);
const mu = [], sd = [];
for (let k = 0; k < K; k++) { let s = 0, q = 0, n = 0; for (let j = 0; j < N; j++) if (tr[j]) { s += X[j][k]; q += X[j][k] ** 2; n++ } mu[k] = s / n; sd[k] = Math.sqrt(Math.max(q / n - mu[k] ** 2, 1e-9)) }
// logistic regression, full-batch gradient descent with a small L2 penalty
const M = { w: new Array(K).fill(0), b: 0, mu, sd };
const Z = X.map(x => x.map((v, k) => (v - mu[k]) / sd[k]));
for (let it = 0; it < 400; it++) { const gw = new Array(K).fill(0); let gb = 0, n = 0;
  for (let j = 0; j < N; j++) { if (!tr[j]) continue; let z = M.b; for (let k = 0; k < K; k++) z += M.w[k] * Z[j][k]; const e = 1 / (1 + Math.exp(-z)) - Y[j]; for (let k = 0; k < K; k++) gw[k] += e * Z[j][k]; gb += e; n++ }
  for (let k = 0; k < K; k++) M.w[k] -= 0.5 * (gw[k] / n + 0.001 * M.w[k]); M.b -= 0.5 * gb / n }
const PR = X.map(x => prob(M, x));
// cut-offs from the training distribution: top 20% = Buy, bottom 20% = Sell
const trP = PR.filter((_, j) => tr[j]).sort((a, b) => a - b), hiCut = trP[Math.floor(trP.length * 0.8)], loCut = trP[Math.floor(trP.length * 0.2)];
const grp = (sel, test) => { let n = 0, ex = 0, nt = 0, hit = 0; const byD = {}; for (let j = 0; j < N; j++) { if (tr[j] === test || !sel(PR[j])) continue; n++; ex += EX[j]; nt += net(G[j]); hit += EX[j] > 0 ? 1 : 0; byD[D[j]] = (byD[D[j]] || 0) + EX[j] }
  const S = Object.values(byD); return { n, ex20: +(ex / n).toFixed(2), net20: +(nt / n).toFixed(2), beat: +(hit / n * 100).toFixed(1), t: +(ex / Math.sqrt(S.reduce((a, b) => a + b * b, 0))).toFixed(1) } };
const cal = test => { const B = [0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65]; return B.map((lo, k) => { const hi = B[k + 1] ?? 1, lo2 = k ? lo : 0; let n = 0, y = 0; for (let j = 0; j < N; j++) if (tr[j] !== test && PR[j] >= lo2 && PR[j] < hi) { n++; y += Y[j] } return { range: `${(lo2 * 100).toFixed(0)}–${(hi * 100).toFixed(0)}%`, n, actual: n ? +(y / n * 100).toFixed(1) : null } }) };
// weight shares: |standardised coefficient| as % of the total, with sign
const tot = M.w.reduce((a, b) => a + Math.abs(b), 0);
const weights = FEAT.map((f, k) => ({ f, pct: +(Math.abs(M.w[k]) / tot * 100).toFixed(1), dir: M.w[k] > 0 ? '+' : '−', coef: +M.w[k].toFixed(4) })).sort((a, b) => b.pct - a.pct);
const res = { generated: new Date().toISOString(), horizon: HZ, rows: N, model: { ...M, cuts: { buy: hiCut, sell: loCut } }, weights,
  train: { buy: grp(p => p >= hiCut, false), hold: grp(p => p > loCut && p < hiCut, false), sell: grp(p => p <= loCut, false), all: grp(() => true, false) },
  test: { buy: grp(p => p >= hiCut, true), hold: grp(p => p > loCut && p < hiCut, true), sell: grp(p => p <= loCut, true), all: grp(() => true, true) },
  calibration: { train: cal(false), test: cal(true) } };
fs.writeFileSync(out, JSON.stringify(res, null, 1));
console.log('weights', weights.map(w => `${w.f} ${w.dir}${w.pct}%`).join(' | '));
console.log('cuts', hiCut.toFixed(3), loCut.toFixed(3));
for (const q of ['train', 'test']) console.log(q, JSON.stringify(res[q]));
console.log('calib test', JSON.stringify(res.calibration.test));
