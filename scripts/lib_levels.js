// AVWAP / volume-profile levels (same as scan_daily.js) and 5-day flow rules (same as build_market.js), from an OHLCV history.
const sum = a => a.reduce((x, y) => x + y, 0);
// same as scan_daily.js REPORT_OUT block
const lvl = H => { const n = H.length, i = n - 1; if (n < 70) return null;
  const a0 = Math.max(0, n - 252); let iLo = a0, iHi = a0; for (let k = a0; k < n; k++) { if (H[k][3] < H[iLo][3]) iLo = k; if (H[k][2] > H[iHi][2]) iHi = k }
  const av = a => { let pv = 0, vv = 0; for (let k = a; k < n; k++) { const tp = (H[k][2] + H[k][3] + H[k][4]) / 3; pv += tp * H[k][5]; vv += H[k][5] } return vv > 0 ? pv / vv : null };
  const W = H.slice(n - 61, n - 1); const lo = Math.min(...W.map(r => r[3])), hi = Math.max(...W.map(r => r[2])); let poc = null, vah = null, val = null;
  if (hi > lo) { const B = 24, prof = new Array(B).fill(0); for (const r of W) { if (!(r[5] > 0)) continue; const i0 = Math.min(Math.floor((r[3] - lo) / (hi - lo) * B), B - 1), i1 = Math.min(Math.floor((r[2] - lo) / (hi - lo) * B), B - 1); for (let k = i0; k <= i1; k++) prof[k] += r[5] / (i1 - i0 + 1) }
    const k = prof.indexOf(Math.max(...prof)); const e = j => lo + (hi - lo) * j / B; poc = (e(k) + e(k + 1)) / 2; let L = k, U = k, tot = prof[k]; const tgt = 0.7 * sum(prof);
    while (tot < tgt) { const up = U + 1 < B ? prof[U + 1] : -1, dn = L > 0 ? prof[L - 1] : -1; if (up >= dn) { U++; tot += up } else { L--; tot += dn } } vah = e(U + 1); val = e(L) }
  const c = H[i][4], aLo = av(iLo), aHi = av(iHi);
  return { avwapLo: aLo, avwapLoFrom: H[iLo][0], avwapHi: aHi, poc, vah, val, warnAvwapLo: aLo != null && c < aLo, warnVal: val != null && c < val } };
// same rules as build_market.js flows
const flow = H => { const C = H.map(r => r[4]), Hi = H.map(r => r[2]), Lo = H.map(r => r[3]), V = H.map(r => r[5]); const n = C.length, i = n - 1; if (n < 25) return null;
  const avg20 = sum(V.slice(i - 20, i)) / 20, loc = k => Hi[k] > Lo[k] ? (C[k] - Lo[k]) / (Hi[k] - Lo[k]) : 0.5, mfm = k => Hi[k] > Lo[k] ? ((C[k] - Lo[k]) - (Hi[k] - C[k])) / (Hi[k] - Lo[k]) : 0;
  const w5 = [i - 4, i - 3, i - 2, i - 1, i], v5 = sum(w5.map(k => V[k])), cmf5 = v5 > 0 ? sum(w5.map(k => mfm(k) * V[k])) / v5 : 0;
  const upV = sum(w5.filter(k => C[k] > C[k - 1]).map(k => V[k])), dnV = sum(w5.filter(k => C[k] < C[k - 1]).map(k => V[k])), upRatio = upV + dnV > 0 ? upV / (upV + dnV) : 0.5;
  const r5 = (C[i] / C[i - 5] - 1) * 100, chg = (C[i] / C[i - 1] - 1) * 100, volR = avg20 > 0 ? V[i] / avg20 : 0, vol5R = avg20 > 0 ? v5 / 5 / avg20 : 0, liquid = avg20 * C[i] >= 2e5;
  let pp = null, ad = null;
  if (liquid && volR >= 1.5 && chg >= 2 && loc(i) >= 0.7) pp = 'pull'; if (liquid && volR >= 1.5 && chg <= -2 && loc(i) <= 0.3) pp = 'push';
  if (liquid && vol5R >= 1.0 && cmf5 >= 0.25 && upRatio >= 0.65 && r5 > -3) ad = 'acc'; if (liquid && vol5R >= 1.0 && cmf5 <= -0.25 && upRatio <= 0.35 && r5 < 3) ad = 'dist';
  return { cmf5, upRatio, vol5R, pp, ad } };

module.exports = { lvl, flow };
