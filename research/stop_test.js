// Which stop-loss rule protects best with fewest whipsaws? Usage: node research/stop_test.js <company-wise> <out.json>
// Positions: every 20th trading day for each liquid stock above its 200 MA (typical holding), 2018+. Held up to 120 days.
// Trailing stops from the highest close since entry. Costs 0.37%/side + 5% CGT on gains.
// whipsaw = stopped out and 20 days later the price is ≥5% above the exit; saved = hold-to-120 return minus stop-rule return (negative = stop helped).
const fs = require('fs');
const { loadAll } = require('../scripts/lib_scan.js');
const [dir, out] = process.argv.slice(2);
const { groups } = loadAll(dir, null, Infinity);
const SIDE = 0.0037, net = g => { const x = (1 + g) * (1 - SIDE) / (1 + SIDE) - 1; return (x > 0 ? x * 0.95 : x) * 100 };
const RULES = {
  'निश्चित 10% (दिनभरिको न्यून)': { k: 'pct', v: 0.10, intra: true },
  'निश्चित 10% (close)': { k: 'pct', v: 0.10 },
  'ATR×2 (close)': { k: 'atr', v: 2 }, 'ATR×2.5 (close)': { k: 'atr', v: 2.5 }, 'ATR×3 (close)': { k: 'atr', v: 3 },
  'ATR×2.5, लगातार 2 दिन close तल': { k: 'atr', v: 2.5, confirm: 2 },
  'दुई चरण: आधा ATR×2.5, बाँकी ATR×4 (close)': { k: 'atr', v: 2.5, half: 4 },
  'खरिद मूल्यबाट 15% (close)': { k: 'pct', v: 0.15, fixed: true }, 'खरिद मूल्यबाट 20% (close)': { k: 'pct', v: 0.20, fixed: true },
  'खरिद मूल्यबाट 25% (close)': { k: 'pct', v: 0.25, fixed: true }, 'खरिद मूल्यबाट ATR×4 (close)': { k: 'atr', v: 4, fixed: true },
  'खरिदबाट 20% र नाफा 20%+ भएपछि उच्चबाट 15% trailing': { k: 'pct', v: 0.20, fixed: true, trailAfter: 0.20, trailPct: 0.15 },
  'Stop छैन (120 दिन राख्ने)': { k: 'none' } };
const res = Object.fromEntries(Object.keys(RULES).map(k => [k, { train: [], test: [] }]));
for (const R of Object.values(groups)) {
  const n = R.length, C = R.map(r => r.c), tr = R.map((r, i) => i ? Math.max(r.h - r.l, Math.abs(r.h - R[i - 1].c), Math.abs(r.l - R[i - 1].c)) : r.h - r.l);
  for (let i = 260; i < n - 141; i += 20) {
    if (R[i].ds < '2018-01-01') continue;
    const to20 = R.slice(i - 19, i + 1).reduce((a, r) => a + r.c * r.v, 0) / 20, m200 = C.slice(i - 199, i + 1).reduce((a, b) => a + b, 0) / 200;
    if (to20 < 5e5 || C[i] < m200) continue;
    const en = i + 1, buy = C[en], per = R[en].ds >= '2024-01-01' ? 'test' : 'train', hold = net(C[en + 120] / buy - 1);
    for (const [name, r] of Object.entries(RULES)) {
      let peak = buy, ex = null, px = null, below = 0, half = null;
      if (r.k !== 'none') for (let k = en + 1; k <= en + 120; k++) {
        const atr = tr.slice(k - 14, k).reduce((a, b) => a + b, 0) / 14, base = r.fixed ? buy : peak; let lvl = base - (r.k === 'pct' ? base * r.v : (r.fixed ? tr.slice(en - 14, en).reduce((a, b) => a + b, 0) / 14 : atr) * r.v);
        if (r.trailAfter && peak >= buy * (1 + r.trailAfter)) lvl = Math.max(lvl, peak * (1 - r.trailPct));
        if (r.intra && R[k].l <= lvl) { ex = k; px = Math.min(R[k].o, lvl); break }
        if (!r.intra && C[k] < lvl) { below++; if (r.half && !half) { half = { k, px: C[k] } } else if (!r.half && below >= (r.confirm || 1)) { ex = k; px = C[k]; break } } else below = 0;
        if (r.half && half && C[k] < peak - atr * r.half) { ex = k; px = C[k]; break }
        peak = Math.max(peak, C[k]);
      }
      let ret, stopped = ex != null || !!half, whip = false;
      if (r.half && half) { const p2 = ex != null ? px : C[en + 120]; ret = (net(half.px / buy - 1) + net(p2 / buy - 1)) / 2; const k0 = half.k; whip = C[Math.min(k0 + 20, n - 1)] >= half.px * 1.05 }
      else if (ex != null) { ret = net(px / buy - 1); whip = C[Math.min(ex + 20, n - 1)] >= px * 1.05 }
      else ret = hold;
      res[name][per].push({ ret, stopped, whip, saved: hold - ret, hold });
    }
  }
}
const sm = L => { const S = L.filter(x => x.stopped); const avg = a => a.length ? +(a.reduce((p, q) => p + q, 0) / a.length).toFixed(2) : null;
  return { n: L.length, avgRet: avg(L.map(x => x.ret)), stopped: +(S.length / L.length * 100).toFixed(1), whipsaw: S.length ? +(S.filter(x => x.whip).length / S.length * 100).toFixed(1) : null,
    worst: +(L.filter(x => x.ret < -25).length / L.length * 100).toFixed(2), savedWhenStopped: avg(S.map(x => x.hold - x.ret)) } };
const outR = Object.fromEntries(Object.entries(res).map(([k, v]) => [k, { train: sm(v.train), test: sm(v.test) }]));
fs.writeFileSync(out, JSON.stringify(outR, null, 1));
for (const [k, v] of Object.entries(outR)) console.log(k.padEnd(42), '| train', JSON.stringify(v.train), '| test', JSON.stringify(v.test));
