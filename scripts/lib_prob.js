// Features for the probability model (same code in the backtest and in the daily build).
// H rows: [date, open, high, low, close, volume]. mkt: {up: NEPSE above its 20 EMA, breadth: share of stocks above 50 MA}
const ema = (a, n) => { const k = 2 / (n + 1), o = []; let e = a[0]; a.forEach((x, i) => { e = i ? x * k + e * (1 - k) : x; o.push(e) }); return o };
const sma = (a, n) => { const o = []; let s = 0; a.forEach((x, i) => { s += x; if (i >= n) s -= a[i - n]; o.push(i >= n - 1 ? s / n : null) }); return o };
function prep(H) {
  const C = H.map(r => r[4]), V = H.map(r => r[5]);
  const rs = new Array(C.length).fill(null); { let g = 0, l = 0; for (let i = 1; i < C.length; i++) { const d = C[i] - C[i - 1], u = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= 14) { g += u / 14; l += dn / 14; if (i === 14) rs[i] = l ? 100 - 100 / (1 + g / l) : 100 } else { g = (g * 13 + u) / 14; l = (l * 13 + dn) / 14; rs[i] = l ? 100 - 100 / (1 + g / l) : 100 } } }
  const obv = [0]; for (let i = 1; i < C.length; i++) obv.push(obv[i - 1] + (C[i] > C[i - 1] ? V[i] : C[i] < C[i - 1] ? -V[i] : 0));
  const mf = H.map(r => { const rg = r[2] - r[3]; return rg > 0 ? ((r[4] - r[3]) - (r[2] - r[4])) / rg * r[5] : 0 });
  return { C, V, e20: ema(C, 20), m200: sma(C, 200), rsi: rs, obv, obvA: sma(obv, 50), mf20: sma(mf, 20), v20: sma(V, 20), to20: sma(H.map(r => r[4] * r[5]), 20) };
}
const clip = (x, a, b) => Math.max(a, Math.min(b, x));
// returns null when history is too short
function featuresAt(p, i, mkt) {
  if (i < 252 || p.m200[i] == null || p.v20[i] == null || !p.v20[i]) return null;
  const c = p.C[i], hi52 = Math.max(...p.C.slice(i - 249, i + 1)), cmf = p.v20[i] ? p.mf20[i] / p.v20[i] : 0;
  return [
    c > p.e20[i] ? 1 : 0,                                   // price above 20 EMA
    clip((p.e20[i] / p.e20[i - 5] - 1) * 100, -10, 10),      // 20 EMA slope (5 days, %)
    clip((c / p.m200[i] - 1) * 100, -60, 100),               // distance from 200 MA (%)
    p.m200[i] > p.m200[i - 20] ? 1 : 0,                      // 200 MA rising
    clip((c / hi52 - 1) * 100, -80, 0),                      // distance from 52-week high (%)
    p.rsi[i],                                                // RSI 14
    p.obv[i] > p.obvA[i] ? 1 : 0,                            // OBV above its 50-day average
    clip(cmf, -1, 1),                                        // CMF 20
    clip((c / p.C[i - 120] - 1) * 100, -80, 200),            // 6-month return (%)
    c < 0.7 * p.m200[i] ? 1 : 0,                             // deep fall (30%+ below 200 MA)
    clip(Math.log(Math.max(p.V[i], 1) / p.v20[i]), -3, 3),   // today's volume vs 20-day average (log)
    mkt.up ? 1 : 0,                                          // NEPSE above its 20 EMA
    mkt.breadth                                              // share of stocks above 50 MA
  ];
}
const FEAT = ['मूल्य 20 EMA माथि', '20 EMA को ढलान', '200 MA बाट दूरी', '200 MA उक्लँदो', '52 हप्ते उच्चबाट दूरी', 'RSI (14)', 'OBV औसत माथि', 'CMF (20)',
  '6 महिनाको प्रतिफल', 'गहिरो गिरावट (200 MA भन्दा 30% तल)', 'आजको volume / औसत', 'NEPSE 20 EMA माथि', 'बजार breadth'];
const prob = (M, x) => { let z = M.b; x.forEach((v, k) => z += M.w[k] * (v - M.mu[k]) / M.sd[k]); return 1 / (1 + Math.exp(-z)) };
module.exports = { prep, featuresAt, FEAT, prob, ema, sma };
