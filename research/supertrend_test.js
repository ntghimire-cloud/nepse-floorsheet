// SuperTrend ("Trend Predictor" जस्तै ATR trailing line) — NEPSE backtest.
// Usage: node research/supertrend_test.js <nepse-data/data/company-wise> <out.json>
// A) Bull flip (entry) signal: forward 20/60-day return minus same-date market (equal-weight liquid stocks).
// B) Flip-to-flip trading: buy next close after bull flip, sell next close after bear flip. Net of 0.37%/side + 5% CGT.
// C) State: every 5th day, excess 20-day return when in bull vs bear state.
// D) As an exit: positions every 20th day above 200 MA (same as stop_test.js), exit on close below ST line vs 50 MA vs ATR×3 trail.
// Train < 2024, test 2024+. Liquid = 20-day avg turnover ≥ Rs 5 lakh. Dates from 2015.
const fs = require('fs');
const { loadAll } = require('../scripts/lib_scan.js');
const [dir, out] = process.argv.slice(2);
const { groups } = loadAll(dir, null, Infinity);
const SIDE = 0.0037, net = g => { const x = (1 + g) * (1 - SIDE) / (1 + SIDE) - 1; return (x > 0 ? x * 0.95 : x) * 100 };
const VARS = [[10, 2], [10, 3], [14, 3], [10, 4]];

function superTrend(R, n, m) {
  const N = R.length, tr = R.map((r, i) => i ? Math.max(r.h - r.l, Math.abs(r.h - R[i - 1].c), Math.abs(r.l - R[i - 1].c)) : r.h - r.l);
  const atr = new Array(N).fill(null); let a = 0;
  for (let i = 0; i < N; i++) { if (i < n) { a += tr[i]; if (i === n - 1) atr[i] = a / n } else atr[i] = (atr[i - 1] * (n - 1) + tr[i]) / n }
  const line = new Array(N).fill(null), bull = new Array(N).fill(null); let up = null, dn = null, st = true;
  for (let i = n; i < N; i++) {
    const hl = (R[i].h + R[i].l) / 2, bu = hl - m * atr[i], bd = hl + m * atr[i];
    up = up == null || R[i - 1].c < up ? bu : Math.max(bu, up);
    dn = dn == null || R[i - 1].c > dn ? bd : Math.min(bd, dn);
    if (st && R[i].c < up) st = false; else if (!st && R[i].c > dn) st = true;
    bull[i] = st; line[i] = st ? up : dn;
  }
  return { line, bull };
}

// market benchmark: per date mean forward return of liquid stocks
const liq = {}, fwd = { 20: {}, 60: {} };
const syms = Object.keys(groups);
for (const s of syms) {
  const R = groups[s], C = R.map(r => r.c), T = R.map(r => r.c * r.v); const L = new Array(R.length).fill(false); let sum = 0;
  for (let i = 0; i < R.length; i++) { sum += T[i]; if (i >= 20) sum -= T[i - 20]; if (i >= 19) L[i] = sum / 20 >= 5e5 }
  liq[s] = L;
  for (const h of [20, 60]) for (let i = 0; i + 1 + h < R.length; i++) if (L[i] && R[i].ds >= '2015-01-01') { const d = R[i].ds; (fwd[h][d] ??= []).push(C[i + 1 + h] / C[i + 1] - 1) }
}
const mkt = { 20: {}, 60: {} }; for (const h of [20, 60]) for (const [d, a] of Object.entries(fwd[h])) if (a.length >= 10) mkt[h][d] = a.reduce((x, y) => x + y, 0) / a.length;
// market net over arbitrary window: mean over liquid stocks of C[j]/C[i]-1 — computed lazily
const idx = {}; for (const s of syms) { idx[s] = {}; groups[s].forEach((r, i) => idx[s][r.ds] = i) }
const mktWin = {}; function marketWin(d0, d1) {
  const k = d0 + d1; if (k in mktWin) return mktWin[k]; let s_ = 0, n_ = 0;
  for (const s of syms) { const a = idx[s][d0], b = idx[s][d1]; if (a == null || b == null || !liq[s][a]) continue; s_ += groups[s][b].c / groups[s][a].c - 1; n_++ }
  return mktWin[k] = n_ >= 10 ? s_ / n_ : null;
}

const byDateSum = L => { const m = {}; for (const x of L) (m[x.d] ??= []).push(x.v); const v = Object.values(m).map(a => a.reduce((p, q) => p + q, 0) / a.length);
  const mu = v.reduce((p, q) => p + q, 0) / v.length, sd = Math.sqrt(v.reduce((p, q) => p + (q - mu) ** 2, 0) / (v.length - 1));
  return { n: L.length, dates: v.length, excess: +(mu * 100).toFixed(2), t: +(mu / (sd / Math.sqrt(v.length))).toFixed(1) } };
const avg = a => a.length ? +(a.reduce((p, q) => p + q, 0) / a.length).toFixed(2) : null;
const per = d => d >= '2024-01-01' ? 'test' : 'train';

const result = {};
for (const [n, m] of VARS) {
  const key = `ST(${n},${m})`, A = { train: { 20: [], 60: [] }, test: { 20: [], 60: [] } }, B = { train: [], test: [] }, Cs = { train: { bull: [], bear: [] }, test: { bull: [], bear: [] } };
  for (const s of syms) {
    const R = groups[s], C = R.map(r => r.c), { bull } = superTrend(R, n, m);
    let open = null;
    for (let i = n + 1; i < R.length - 1; i++) {
      if (R[i].ds < '2015-01-01' || bull[i - 1] == null) continue;
      const P = per(R[i].ds);
      if (bull[i] && !bull[i - 1] && liq[s][i]) for (const h of [20, 60]) if (i + 1 + h < R.length && mkt[h][R[i].ds] != null) A[P][h].push({ d: R[i].ds, v: C[i + 1 + h] / C[i + 1] - 1 - mkt[h][R[i].ds] });
      if (i % 5 === 0 && liq[s][i] && i + 21 < R.length && mkt[20][R[i].ds] != null) Cs[P][bull[i] ? 'bull' : 'bear'].push({ d: R[i].ds, v: C[i + 21] / C[i + 1] - 1 - mkt[20][R[i].ds] });
      if (!open && bull[i] && !bull[i - 1] && liq[s][i]) open = { e: i + 1 };
      else if (open && !bull[i] && bull[i - 1]) { const e = open.e, x = i + 1; const mk = marketWin(R[e].ds, R[x].ds);
        B[per(R[e].ds)].push({ r: net(C[x] / C[e] - 1), mk: mk == null ? null : net(mk), hold: x - e }); open = null }
    }
  }
  const sb = L => { const M = L.filter(x => x.mk != null); return { trades: L.length, avgNet: avg(L.map(x => x.r)), vsMarket: avg(M.map(x => x.r - x.mk)), win: +(L.filter(x => x.r > 0).length / L.length * 100).toFixed(1), medHold: L.map(x => x.hold).sort((a, b) => a - b)[L.length >> 1] } };
  result[key] = {
    flipSignal: Object.fromEntries(['train', 'test'].map(p => [p, { d20: byDateSum(A[p][20]), d60: byDateSum(A[p][60]) }])),
    flipTrades: { train: sb(B.train), test: sb(B.test) },
    state20: Object.fromEntries(['train', 'test'].map(p => [p, { bull: byDateSum(Cs[p].bull), bear: byDateSum(Cs[p].bear) }])),
  };
}

// D) exit comparison
const EX = { '50 MA तल close': 'ma50', 'ATR×3 trailing (close)': 'atr3', 'ST(10,3) तल close': [10, 3], 'ST(10,2) तल close': [10, 2], 'ST(14,3) तल close': [14, 3], 'ST(10,4) तल close': [10, 4], '120 दिन होल्ड': 'none' };
const D = Object.fromEntries(Object.keys(EX).map(k => [k, { train: [], test: [] }]));
for (const s of syms) {
  const R = groups[s], C = R.map(r => r.c), N = R.length; if (N < 400) continue;
  const tr = R.map((r, i) => i ? Math.max(r.h - r.l, Math.abs(r.h - R[i - 1].c), Math.abs(r.l - R[i - 1].c)) : r.h - r.l);
  const ma = (k, i) => { let x = 0; for (let j = i - k + 1; j <= i; j++) x += C[j]; return x / k };
  const STs = {}; for (const v of Object.values(EX)) if (Array.isArray(v)) STs[v.join()] = superTrend(R, v[0], v[1]);
  for (let i = 260; i < N - 141; i += 20) {
    if (R[i].ds < '2018-01-01' || !liq[s][i] || C[i] < ma(200, i)) continue;
    const en = i + 1, buy = C[en], P = per(R[en].ds), hold = net(C[en + 120] / buy - 1);
    for (const [name, rule] of Object.entries(EX)) {
      let ex = null, peak = buy;
      if (rule !== 'none') for (let k = en + 1; k <= en + 120; k++) {
        let hit;
        if (rule === 'ma50') hit = C[k] < ma(50, k);
        else if (rule === 'atr3') { const a = tr.slice(k - 14, k).reduce((p, q) => p + q, 0) / 14; hit = C[k] < peak - 3 * a }
        else hit = STs[rule.join()].bull[k] === false;
        if (hit) { ex = k; break } peak = Math.max(peak, C[k]);
      }
      const r = ex != null ? net(C[ex] / buy - 1) : hold, whip = ex != null && C[Math.min(ex + 20, N - 1)] >= C[ex] * 1.05;
      D[name][P].push({ r, stopped: ex != null, whip, hold: ex != null ? ex - en : 120 });
    }
  }
}
const sd = L => { const S = L.filter(x => x.stopped); return { n: L.length, avgNet: avg(L.map(x => x.r)), stopped: +(S.length / L.length * 100).toFixed(1), whipsaw: S.length ? +(S.filter(x => x.whip).length / S.length * 100).toFixed(1) : null, avgHold: avg(L.map(x => x.hold)), bigLoss: +(L.filter(x => x.r < -20).length / L.length * 100).toFixed(2) } };
result.exitCompare = Object.fromEntries(Object.entries(D).map(([k, v]) => [k, { train: sd(v.train), test: sd(v.test) }]));

// HDL current state
const H = groups.HDL; if (H) { const st = superTrend(H, 10, 3); const i = H.length - 1; let j = i; while (j > 0 && st.bull[j - 1] === st.bull[i]) j--;
  result.HDL_now = { date: H[i].ds, close: +H[i].c.toFixed(1), bull: st.bull[i], line: +st.line[i].toFixed(1), since: H[j].ds } }
fs.writeFileSync(out, JSON.stringify(result, null, 1));
console.log(JSON.stringify(result, null, 1));
