// Written (Nepali) reviews for the market, each sector and each stock.
// Technical: organised by John J. Murphy's "Ten Laws of Technical Trading" (Technical Analysis of the Financial Markets).
// Fundamental: Benjamin Graham's criteria from "The Intelligent Investor" (defensive ch.14, enterprising ch.15,
// margin of safety ch.20, Mr. Market ch.8), adapted where NEPSE data differ (banks: CAR/NPL instead of current ratio).
// Rule-based: every sentence comes from the day's numbers. Usage: node scripts/build_reviews.js <repo data dir> <docs/data dir>
const fs = require('fs'), path = require('path');
const MAIN = require.main === module;
const [DATA, OUTD] = MAIN ? process.argv.slice(2) : ['.', '.'];
let L = MAIN ? JSON.parse(fs.readFileSync(path.join(OUTD, 'latest.json'), 'utf8')) : { stocks: [], counts: {} };
let M = MAIN ? JSON.parse(fs.readFileSync(path.join(OUTD, 'market.json'), 'utf8')) : { flows: [], sectors: [], div: { stocks: {}, sectors: {} } };
let BR = MAIN && fs.existsSync(path.join(OUTD, 'brokers.json')) ? JSON.parse(fs.readFileSync(path.join(OUTD, 'brokers.json'), 'utf8')) : null;
const csv = t => { const R = t.trim().split(/\r?\n/); const H = R[0].split(','); return R.slice(1).map(l => { const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = '' } else cur += ch } out.push(cur); const o = {}; H.forEach((k, j) => o[k] = out[j] ?? ''); return o }) };
const newsPath = path.join(DATA, 'news', 'announcements.csv');
const NEWS = MAIN && fs.existsSync(newsPath) ? csv(fs.readFileSync(newsPath, 'utf8')) : [];
// High-grade yield benchmark for Graham's earnings-yield comparison: average maximum individual fixed-deposit rate of
// commercial banks, Mangsir 2083 (ShareSansar, 2026-11-16). Update when rates change.
const FD_RATE = 3.906, FD_NOTE = 'वाणिज्य बैंकको व्यक्तिगत मुद्दती निक्षेपको औसत अधिकतम दर (मंसिर 2083)';

// ---------- helpers ----------
const n0 = x => x == null || !isFinite(x) ? '–' : Math.round(x).toLocaleString('en-IN');
const n1 = x => x == null || !isFinite(x) ? '–' : Number(x).toFixed(1);
const n2 = x => x == null || !isFinite(x) ? '–' : Number(x).toFixed(2);
const p = (x, d = 1) => x == null || !isFinite(x) ? '–' : (x > 0 ? '+' : '') + Number(x).toFixed(d) + '%';
const rs = x => x == null || !isFinite(x) ? '–' : 'रु. ' + Number(x).toFixed(x >= 1000 ? 0 : 1);
const crore = x => (x / 1e7).toFixed(2) + ' करोड';
const sum = a => a.reduce((x, y) => x + y, 0);
const median = a => { const b = a.filter(x => x != null && isFinite(x)).sort((x, y) => x - y); return b.length ? (b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2) : null };
const smaAt = (a, n, i) => i + 1 >= n ? sum(a.slice(i - n + 1, i + 1)) / n : null;
const emaArr = (a, n) => { const o = new Array(a.length).fill(null); if (a.length < n) return o; let e = sum(a.slice(0, n)) / n; o[n - 1] = e; const k = 2 / (n + 1); for (let i = n; i < a.length; i++) { e = a[i] * k + e * (1 - k); o[i] = e } return o };
const rsiArr = (C, n = 14) => { const o = new Array(C.length).fill(null); if (C.length <= n) return o; let g = 0, l = 0; for (let i = 1; i <= n; i++) { const d = C[i] - C[i - 1]; if (d > 0) g += d; else l -= d } g /= n; l /= n; o[n] = l === 0 ? 100 : 100 - 100 / (1 + g / l); for (let i = n + 1; i < C.length; i++) { const d = C[i] - C[i - 1]; g = (g * (n - 1) + (d > 0 ? d : 0)) / n; l = (l * (n - 1) + (d < 0 ? -d : 0)) / n; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l) } return o };
const SECNP = { 'Commercial Banks': 'वाणिज्य बैंक', 'Development Banks': 'विकास बैंक', 'Finance': 'वित्त', 'Hotels And Tourism': 'होटल तथा पर्यटन', 'Hydro Power': 'जलविद्युत', 'Investment': 'लगानी', 'Life Insurance': 'जीवन बीमा', 'Manufacturing And Processing': 'उत्पादन तथा प्रशोधन', 'Microfinance': 'लघुवित्त', 'Non Life Insurance': 'निर्जीवन बीमा', 'Others': 'अन्य', 'Tradings': 'व्यापार' };
const secNp = s => SECNP[s] || s || 'अवर्गीकृत';
const SIG = { buy: 'उच्च अङ्क', watch: 'निगरानी', hold: 'होल्ड', sell: 'बिक्री/सावधान' };
let flowsBy = Object.fromEntries((M.flows || []).map(f => [f.sym, f]));
const secRow = Object.fromEntries((M.sectors || []).map(s => [s.sector, s]));
const sectorOf = M.sectorOf || {};
const FUND = M.fundamentals || {};
let DIV = M.div || { stocks: {}, sectors: {} };
const CAPS = M.caps || {}; // NEPSE marketCapitalization is in Rs million
const DISC_T = 'John J. Murphy को "Technical Analysis of the Financial Markets" का Ten Laws को ढाँचामा नियमअनुसार स्वचालित रूपमा लेखिएको समीक्षा हो, लगानी सल्लाह होइन। यही समीक्षाको 2018–2026 backtest मा "अनुकूल" अवस्थाका शेयरले 20 दिनमा बजारलाई औसत 0.1–0.3% मात्र जिते (लागत करिब 1% भन्दा कम) र "कमजोर" ले लगातार हारे — त्यसैले यसलाई समय छान्न र कमजोर शेयरबाट टाढा रहन प्रयोग गर्नुहोस्।';
const DISC_F = 'Benjamin Graham को "The Intelligent Investor" का मापदण्डमा आधारित स्वचालित समीक्षा हो, लगानी सल्लाह होइन। NEPSE का लागि केही मापदण्ड अनुकूलन गरिएका छन् (जस्तै बैंकमा current ratio को सट्टा CAR र NPL)। उपलब्ध नभएका तथ्याङ्कको जाँच "डाटा छैन" भनी छाडिएको छ।';

// ---------- price-structure tools (Murphy) ----------
function pivots(V, k = 3, from = 0) { const hi = [], lo = []; for (let i = Math.max(k, from); i < V.length - k; i++) { const w = V.slice(i - k, i + k + 1); if (V[i] === Math.max(...w)) hi.push(i); if (V[i] === Math.min(...w)) lo.push(i) } return { hi, lo } }
function dowTrend(Hh, Ll, from) {
  const ph = pivots(Hh, 3, from).hi, pl = pivots(Ll, 3, from).lo;
  if (ph.length < 2 || pl.length < 2) return { t: 'अस्पष्ट', d: 0, txt: 'पर्याप्त swing high/low छैनन्' };
  const [h1, h2] = ph.slice(-2), [l1, l2] = pl.slice(-2);
  const hh = Hh[h2] > Hh[h1], hl = Ll[l2] > Ll[l1];
  const txt = `पछिल्ला शिखर ${n1(Hh[h1])} → ${n1(Hh[h2])}, पछिल्ला न्यून ${n1(Ll[l1])} → ${n1(Ll[l2])}`;
  if (hh && hl) return { t: 'उकालो (higher highs, higher lows)', d: 1, txt };
  if (!hh && !hl) return { t: 'ओरालो (lower highs, lower lows)', d: -1, txt };
  return { t: 'दायरा/सङ्क्रमण (शिखर र न्यून एउटै दिशामा छैनन्)', d: 0, txt };
}
function retracement(C, from) {
  const seg = C.slice(from); let iMax = 0, iMin = 0; seg.forEach((v, i) => { if (v > seg[iMax]) iMax = i; if (v < seg[iMin]) iMin = i });
  const hi = seg[iMax], lo = seg[iMin], c = C.at(-1); if (hi <= lo) return null;
  const up = iMax > iMin;
  const lv = r => up ? hi - (hi - lo) * r : lo + (hi - lo) * r;
  const pct = up ? (hi - c) / (hi - lo) * 100 : (c - lo) / (hi - lo) * 100;
  return { up, hi, lo, pct, l33: lv(1 / 3), l382: lv(0.382), l50: lv(0.5), l618: lv(0.618), l66: lv(2 / 3) };
}
function trendline(Hh, Ll, from, up, C) {
  // Murphy: a valid trendline touches at least two rising lows (or falling highs) and has not been broken since.
  // Try pairs among the last 6 pivots (>= 8 bars apart); keep only lines that no close crossed by more than 1% before today;
  // prefer the most recent second point.
  const n = Hh.length, P = (up ? pivots(Ll, 3, from).lo : pivots(Hh, 3, from).hi).slice(-6), V = up ? Ll : Hh;
  let best = null;
  for (let j = P.length - 1; j > 0; j--) for (let k = j - 1; k >= 0; k--) {
    const b = P[j], a = P[k]; if (b - a < 8) continue; if (up ? !(V[b] > V[a]) : !(V[b] < V[a])) continue;
    const slope = (V[b] - V[a]) / (b - a), line = t => V[b] + slope * (t - b);
    let ok = true; for (let t = a + 1; t < n - 1; t++) { if (up ? C[t] < line(t) * 0.99 : C[t] > line(t) * 1.01) { ok = false; break } }
    if (ok && (!best || b > best.b)) best = { a, b, va: V[a], vb: V[b], now: line(n - 1), slope };
  }
  return best;
}
function adx(Hh, Ll, C, n = 14) {
  const N = C.length; if (N < 2 * n + 2) return null; let tr = 0, pdm = 0, mdm = 0; const dx = [];
  let atr, pdi, mdi;
  for (let i = 1; i < N; i++) {
    const up = Hh[i] - Hh[i - 1], dn = Ll[i - 1] - Ll[i];
    const t = Math.max(Hh[i] - Ll[i], Math.abs(Hh[i] - C[i - 1]), Math.abs(Ll[i] - C[i - 1]));
    const pd = up > dn && up > 0 ? up : 0, md = dn > up && dn > 0 ? dn : 0;
    if (i <= n) { tr += t; pdm += pd; mdm += md; if (i === n) { atr = tr; pdi = pdm; mdi = mdm } continue }
    atr = atr - atr / n + t; pdi = pdi - pdi / n + pd; mdi = mdi - mdi / n + md;
    const P = atr > 0 ? 100 * pdi / atr : 0, Mn = atr > 0 ? 100 * mdi / atr : 0; dx.push({ dx: P + Mn > 0 ? 100 * Math.abs(P - Mn) / (P + Mn) : 0, P, Mn });
  }
  if (dx.length < n) return null; let a = sum(dx.slice(0, n).map(x => x.dx)) / n; const series = [a];
  for (let i = n; i < dx.length; i++) { a = (a * (n - 1) + dx[i].dx) / n; series.push(a) }
  return { adx: a, adxPrev: series.at(-6) ?? a, pdi: dx.at(-1).P, mdi: dx.at(-1).Mn };
}
function stoch(Hh, Ll, C, n = 14, s = 3) { const k = []; for (let i = n - 1; i < C.length; i++) { const hh = Math.max(...Hh.slice(i - n + 1, i + 1)), ll = Math.min(...Ll.slice(i - n + 1, i + 1)); k.push(hh > ll ? (C[i] - ll) / (hh - ll) * 100 : 50) } const K = smaAt(k, s, k.length - 1), D = (smaAt(k, s, k.length - 1) + smaAt(k, s, k.length - 2) + smaAt(k, s, k.length - 3)) / 3; return { K, D } }
function weeklyCloses(dates, C) { const W = []; let cur = null; for (let k = 0; k < C.length; k++) { const t = new Date(dates[k] + 'T00:00:00Z'), wk = new Date(t - t.getUTCDay() * 864e5).toISOString().slice(0, 10); if (cur !== wk) { W.push(C[k]); cur = wk } else W[W.length - 1] = C[k] } return W }
function divText(d, what) {
  if (!d) return null;
  return d.type === 'bear'
    ? `${what} ${d.a.d} मा ${n2(d.a.c)} को शिखरपछि ${d.b.d} मा झन् उच्च ${n2(d.b.c)} बनायो, तर RSI ${n1(d.a.r)} बाट ${n1(d.b.r)} मा झर्यो — Bearish divergence। Murphy अनुसार यो प्रवृत्ति कमजोर हुँदै गएको चेतावनी हो, तर पुष्टि (trendline वा support तोडिनु) चाहिन्छ। NEPSE जाँचमा यसपछि 20 दिनमा खास असर देखिएन।`
    : `${what} ${d.a.d} मा ${n2(d.a.c)} को न्यूनपछि ${d.b.d} मा झन् तल ${n2(d.b.c)} बनायो, तर RSI ${n1(d.a.r)} बाट ${n1(d.b.r)} मा उक्लियो — Bullish divergence। Murphy अनुसार यो तलको गति कमजोर भएको सङ्केत हो, तर पुष्टि चाहिन्छ। NEPSE जाँचमा यसपछि शेयर बजारभन्दा 1.2–1.4% कमजोर रहे, त्यसैले एक्लै खरिद सङ्केत होइन।`;
}

// ---------- stock technical review: Murphy's Ten Laws ----------
// Elliott Wave 5 पूरा (बिक्री चेतावनी) — 10% ZigZag, बोनस/हकप्रद जस्ता ±11% उछाल हटाएर। Backtest 2026-12-21: 60 दिनमा बजारभन्दा −2.0% (t −3.2) / −4.2% (t −3.2)
function ew5(H) { if (H.length < 120) return null; const A = [H[0][4]]; for (let k = 1; k < H.length; k++) { const r = H[k][4] / H[k - 1][4] - 1; A.push(A[k - 1] * (isFinite(r) && Math.abs(r) <= 0.11 ? 1 + r : 1)) }
  const th = 0.10, pv = []; let tr = 0, ei = 0, ex = A[0];
  for (let k = 1; k < A.length; k++) { const x = A[k];
    if (tr === 0) { if (x >= ex * (1 + th)) { pv.push([ei, 'L', ex, k]); tr = 1; ex = x; ei = k } else if (x <= ex * (1 - th)) { pv.push([ei, 'H', ex, k]); tr = -1; ex = x; ei = k } continue }
    if (tr === 1) { if (x > ex) { ex = x; ei = k } else if (x <= ex * (1 - th)) { pv.push([ei, 'H', ex, k]); tr = -1; ex = x; ei = k } }
    else { if (x < ex) { ex = x; ei = k } else if (x >= ex * (1 + th)) { pv.push([ei, 'L', ex, k]); tr = 1; ex = x; ei = k } } }
  for (let j = pv.length - 1; j >= 5; j--) { const q = pv.slice(j - 5, j + 1); if (q.map(x => x[1]).join('') !== 'LHLHLH') continue;
    const [L0, H1, L2, H3, L4, H5] = q.map(x => x[2]); if (!(L2 > L0 && L4 > H1 && H3 > H1 && H5 > H3 && H3 - L2 >= Math.min(H1 - L0, H5 - L4))) continue;
    const ago = H.length - 1 - pv[j][3]; return ago <= 60 ? { top: H[pv[j][0]][0], topC: H[pv[j][0]][4], conf: H[pv[j][3]][0], ago } : null }
  return null }
function stockTech(s) {
  const H = s.hist, C = H.map(r => r[4]), Hh = H.map(r => r[2]), Ll = H.map(r => r[3]), V = H.map(r => r[5]), n = C.length, i = n - 1, c = s.c, m = s.m, lv = s.lv || {};
  const f = flowsBy[s.sym];
  const P = [], ev = [];
  let evMark = 0; const LP = o => { const add = ev.slice(evMark); evMark = ev.length; o.g = add.length ? Math.sign(add.reduce((a, b) => a + b, 0)) : null; P.push(o) };
  const from120 = Math.max(0, n - 120);
  // Law 1: map the trends (weekly / long-term)
  const W = weeklyCloses(H.map(r => r[0]), C), w10 = smaAt(W, 10, W.length - 1), w40 = smaAt(W, 40, W.length - 1), w40p = smaAt(W, 40, W.length - 5);
  let l1 = `साप्ताहिक chart: अन्तिम हप्ताको close ${rs(W.at(-1))}`;
  if (w40) { const up40 = w40 > w40p; l1 += `, 40 हप्ते औसत ${rs(w40)} (${up40 ? 'उक्लँदो' : 'ओर्लँदो'}) भन्दा ${W.at(-1) > w40 ? 'माथि' : 'तल'}`; ev.push(W.at(-1) > w40 && up40 ? 1 : W.at(-1) < w40 && !up40 ? -1 : 0) }
  if (w10) l1 += `, 10 हप्ते औसत ${rs(w10)} भन्दा ${W.at(-1) > w10 ? 'माथि' : 'तल'}`;
  l1 += `। 52 हप्ते दायरा ${rs(m.lo52)} – ${rs(m.hi52)}; मूल्य दायराको ${n0((c - m.lo52) / (m.hi52 - m.lo52) * 100)}% मा छ। Murphy ले दैनिक निर्णयअघि लामो अवधिको chart हेर्न भन्छन्।`;
  LP({ h: '1. प्रवृत्तिको नक्सा (साप्ताहिक / लामो अवधि)', t: l1 });
  // Law 2: Dow theory
  const dt = dowTrend(Hh, Ll, from120); ev.push(dt.d);
  LP({ h: '2. प्रवृत्ति पहिचान (Dow theory)', t: `पछिल्लो 120 दिनको swing संरचना: ${dt.t}। ${dt.txt}। Murphy को नियम: प्रवृत्ति पहिचान गरेर त्यसैको दिशामा जानुहोस् — उकालोमा तल झरेको बेला किन्ने, ओरालोमा माथि उक्लिएको बेला बेच्ने।` });
  // Law 3: support / resistance
  const lvls = []; const add = (v, nm) => { if (v != null && isFinite(v) && v > 0) lvls.push({ v, nm }) };
  add(s.sup, '20 दिने न्यून'); add(s.res, '20 दिने उच्च'); add(m.ma50, '50 दिने औसत'); add(m.ma200, '200 दिने औसत'); add(lv.avwapLo, '52 हप्ते न्यूनदेखिको AVWAP'); add(lv.poc, '60 दिने POC'); add(lv.vah, 'VAH'); add(lv.val, 'VAL'); add(m.hi52, '52 हप्ते उच्च'); add(m.lo52, '52 हप्ते न्यून');
  pivots(Hh, 3, from120).hi.slice(-3).forEach(k => add(Hh[k], `swing high ${H[k][0]}`)); pivots(Ll, 3, from120).lo.slice(-3).forEach(k => add(Ll[k], `swing low ${H[k][0]}`));
  const below = lvls.filter(x => x.v < c * 0.998).sort((a, b) => b.v - a.v).slice(0, 3), above = lvls.filter(x => x.v > c * 1.002).sort((a, b) => a.v - b.v).slice(0, 3);
  LP({ h: '3. आधार र अवरोध (support / resistance)', t: (below.length ? `तल: ${below.map(x => `${rs(x.v)} (${x.nm}, ${p((x.v / c - 1) * 100)})`).join(', ')}। ` : 'नजिक तल प्रमुख आधार छैन। ') + (above.length ? `माथि: ${above.map(x => `${rs(x.v)} (${x.nm}, ${p((x.v / c - 1) * 100)})`).join(', ')}। ` : 'माथि नजिक प्रमुख अवरोध छैन। ') + 'Murphy अनुसार तोडिएको अवरोध पछि आधार बन्छ, र तोडिएको आधार अवरोध।' + (lv.warnAvwapLo ? ' ⚠️ मूल्य 52 हप्ते न्यूनदेखिको AVWAP तल छ (NEPSE जाँचमा कमजोर सङ्केत)।' : '') + (lv.warnVal ? ' ⚠️ मूल्य 60 दिने value area तल छ (NEPSE जाँचमा कमजोर सङ्केत)।' : '') });
  // Law 4: retracement
  const rt = retracement(C, from120);
  if (rt) LP({ h: '4. Retracement (कति फर्कियो)', t: rt.up
    ? `पछिल्लो 120 दिनको मुख्य उकालो चाल ${rs(rt.lo)} → ${rs(rt.hi)}। मूल्यले त्यसको ${n0(rt.pct)}% फिर्ता गरेको छ। सामान्य सुधार क्षेत्र: 33–38% ${rs(rt.l33)}–${rs(rt.l382)}, 50% ${rs(rt.l50)}, 62–66% ${rs(rt.l618)}–${rs(rt.l66)}। ` + (rt.pct < 33 ? 'सुधार सानो छ — प्रवृत्ति बलियो।' : rt.pct <= 66 ? 'मूल्य सामान्य सुधार क्षेत्रमा छ — Murphy अनुसार उकालो प्रवृत्ति कायम रहे यही क्षेत्र किन्ने अवसर हो।' : '66% भन्दा बढी फिर्ता — उकालो प्रवृत्ति कमजोर हुँदै।')
    : `पछिल्लो 120 दिनको मुख्य ओरालो चाल ${rs(rt.hi)} → ${rs(rt.lo)}। मूल्य त्यसको ${n0(rt.pct)}% माथि फर्किएको छ। अवरोध क्षेत्र: 33–38% ${rs(rt.l33)}–${rs(rt.l382)}, 50% ${rs(rt.l50)}, 62–66% ${rs(rt.l618)}–${rs(rt.l66)}। ` + (rt.pct < 33 ? 'उछाल सानो — ओरालो प्रवृत्ति कायम।' : rt.pct <= 66 ? 'उछाल सामान्य क्षेत्रमा — यहाँ बिक्री दबाब आउन सक्छ।' : '66% भन्दा बढी फिर्ता — ओरालो प्रवृत्ति कमजोर हुँदै।') });
  // Law 5: trendline
  const upT = dt.d >= 0, tl = trendline(Hh, Ll, from120, upT, C);
  if (tl) { const abv = c > tl.now; ev.push(abv ? 1 : -1);
    LP({ h: '5. Trendline', t: upT ? `${H[tl.a][0]} (${rs(tl.va)}) र ${H[tl.b][0]} (${rs(tl.vb)}) का उक्लँदा न्यून जोड्ने uptrend line आज करिब ${rs(tl.now)} मा छ; मूल्य त्यसभन्दा ${abv ? 'माथि — रेखा कायम' : 'तल — रेखा तोडियो (चेतावनी)'}।` : `${H[tl.a][0]} (${rs(tl.va)}) र ${H[tl.b][0]} (${rs(tl.vb)}) का झर्दा शिखर जोड्ने downtrend line आज करिब ${rs(tl.now)} मा छ; मूल्य त्यसभन्दा ${abv ? 'माथि — रेखा तोडियो (सुधारको सङ्केत, पुष्टि चाहिन्छ)' : 'तल — ओरालो कायम'}।` }) }
  // Law 6: moving averages
  const ma = [], e20 = s.reasons.find(r => r.k === 'ema20'), e20s = s.reasons.find(r => r.k === 'ema20_slope'), cr = s.reasons.find(r => r.k === 'cross');
  ma.push(`मूल्य 20 दिने EMA ${rs(m.ema20)} भन्दा ${c > m.ema20 ? 'माथि' : 'तल'} (EMA ${e20s?.pts > 0 ? 'उक्लँदो' : 'ओर्लँदो'}), 50 दिने ${rs(m.ma50)} भन्दा ${c > m.ma50 ? 'माथि' : 'तल'}${m.ma200 ? `, 200 दिने ${rs(m.ma200)} भन्दा ${c > m.ma200 ? 'माथि' : 'तल'}` : ''}`);
  if (m.ma200) ma.push(m.ma50 > m.ma200 ? '50 दिने औसत 200 दिनेभन्दा माथि' : '50 दिने औसत 200 दिनेभन्दा तल');
  if (cr) ma.push(cr.t);
  const maScore = (e20?.pts > 0 ? 1 : -1) + (e20s?.pts > 0 ? 1 : -1); ev.push(maScore >= 2 ? 1 : maScore <= -2 ? -1 : 0);
  LP({ h: '6. Moving average', t: ma.join('; ') + '। NEPSE को जाँचमा 20 दिने EMA माथि र उक्लँदो हुनु दुवै अवधिमा काम गरेको सूचक हो; 50/200 को golden cross भने उल्टो देखिएको थियो।' });
  // Law 7: oscillators
  const st = stoch(Hh, Ll, C); const r = s.rsi;
  ev.push(r > 70 ? -1 : r >= 50 ? 1 : r < 30 ? 0 : -1);
  const dv = divText(DIV.stocks?.[s.sym], 'मूल्यले');
  LP({ h: '7. Oscillator (RSI, Stochastic)', t: `RSI(14) ${n1(r)} — ${r > 70 ? 'overbought (Murphy: बलियो उकालोमा 70 माथि लामो समय रहन सक्छ, तर नयाँ खरिदमा जोखिम)' : r >= 50 ? 'सकारात्मक क्षेत्र' : r >= 30 ? 'कमजोर क्षेत्र' : 'oversold'}। Stochastic %K ${n0(st.K)} / %D ${n0(st.D)} — ${st.K > 80 ? 'overbought' : st.K < 20 ? 'oversold' : st.K > st.D ? '%K माथि (छोटो अवधि सकारात्मक)' : '%K तल (छोटो अवधि नकारात्मक)'}। Murphy अनुसार oscillator दायरामा बढी उपयोगी, बलियो प्रवृत्तिमा कम।` + (dv ? ' ' + dv : '') });
  // Law 8: MACD
  const C12 = emaArr(C, 12), C26 = emaArr(C, 26); const macd = C.map((x, k) => C12[k] != null && C26[k] != null ? C12[k] - C26[k] : null); const first = macd.findIndex(x => x != null); const sig = new Array(n).fill(null); emaArr(macd.slice(first), 9).forEach((v, k) => sig[first + k] = v);
  const hist = macd.map((x, k) => x != null && sig[k] != null ? x - sig[k] : null), hNow = hist[i], hPrev = hist[i - 3];
  ev.push(macd[i] > sig[i] ? (hNow > hPrev ? 1 : 0) : (hNow < hPrev ? -1 : 0));
  LP({ h: '8. MACD', t: `MACD ${n2(macd[i])}, signal ${n2(sig[i])} — MACD signal भन्दा ${macd[i] > sig[i] ? 'माथि' : 'तल'}; histogram ${n2(hNow)}, 3 दिनमा ${hNow > hPrev ? 'बढ्दो (गति सुधार हुँदै)' : 'घट्दो (गति कमजोर हुँदै)'}; MACD शून्यभन्दा ${macd[i] > 0 ? 'माथि' : 'तल'}। (NEPSE जाँचमा MACD crossover ले बजारभन्दा कमजोर नतिजा दिएकाले यसलाई स्कोरमा राखिएको छैन; यहाँ प्रवृत्ति पुष्टिका लागि मात्र।)` });
  // Law 9: ADX
  const ax = adx(Hh, Ll, C);
  if (ax) { ev.push(ax.adx > 25 ? (ax.pdi > ax.mdi ? 1 : -1) : 0);
    LP({ h: '9. प्रवृत्ति कि दायरा? (ADX)', t: `ADX(14) ${n1(ax.adx)} (${ax.adx > ax.adxPrev ? 'बढ्दो' : 'घट्दो'}), +DI ${n1(ax.pdi)}, −DI ${n1(ax.mdi)}। ` + (ax.adx > 25 ? `बलियो ${ax.pdi > ax.mdi ? 'उकालो' : 'ओरालो'} प्रवृत्ति — Murphy अनुसार यस्तो बेला moving average र प्रवृत्ति पछ्याउने तरिका उपयुक्त; oscillator का overbought/oversold सङ्केत कम भरपर्दो।` : ax.adx < 20 ? 'प्रवृत्ति कमजोर वा दायरामा — Murphy अनुसार यस्तो बेला oscillator (RSI, Stochastic) बढी उपयोगी; moving average crossover ले धोका दिन सक्छ।' : 'प्रवृत्ति बन्दै वा कमजोर हुँदै — पुष्टि पर्खनुहोस्।') }) }
  // Law 10: volume
  const w20 = Array.from({ length: 20 }, (_, k) => i - k).filter(k => k > 0);
  const upV = sum(w20.filter(k => C[k] > C[k - 1]).map(k => V[k])), dnV = sum(w20.filter(k => C[k] < C[k - 1]).map(k => V[k])), ratio = dnV > 0 ? upV / dnV : null;
  const obv = s.reasons.find(x => x.k === 'obv');
  ev.push(ratio == null ? 0 : ratio > 1.2 ? 1 : ratio < 0.8 ? -1 : 0);
  const vt = [`20 दिनमा बढ्ने दिनको volume घट्ने दिनको ${n2(ratio)} गुणा`, `आज volume 20 दिने औसतको ${n2(s.volR)} गुणा`];
  if (obv) vt.push(obv.pts > 0 ? 'OBV आफ्नो औसत माथि' : 'OBV आफ्नो औसत तल');
  if (f) { vt.push(`5 दिने CMF ${n2(f.cmf5)}`); if (f.ad === 'acc') vt.push('5 दिने Accumulation'); if (f.ad === 'dist') vt.push('5 दिने Distribution'); if (f.pp === 'pull') vt.push('आज खरिद Pull'); if (f.pp === 'push') vt.push('आज बिक्री Push') }
  const sb = BR?.stocks?.[s.sym]?.today;
  if (sb) vt.push(`ब्रोकर: ${sb.nBuy} ले किने, ${sb.nSell} ले बेचे; शीर्ष net खरिद #${sb.netBuyers[0]?.[0] ?? '–'}, शीर्ष net बिक्री #${sb.netSellers[0]?.[0] ?? '–'}; ${sb.asym > 10 ? 'खरिद केन्द्रित' : sb.asym < -10 ? 'बिक्री केन्द्रित' : 'दुवै छरिएका'}`);
  LP({ h: '10. Volume ले पुष्टि', t: vt.join('; ') + '। Murphy अनुसार प्रवृत्तिको दिशामा volume बढ्नुपर्छ; ' + (ratio > 1.2 ? 'यहाँ बढ्ने दिनमा volume बढी छ — उकालोलाई पुष्टि।' : ratio < 0.8 ? 'यहाँ घट्ने दिनमा volume बढी छ — बिक्री दबाबको सङ्केत।' : 'यहाँ volume ले कुनै दिशालाई स्पष्ट पुष्टि गर्दैन।') });
  // indicator state table (shown above the written review)
  const I = (nm, v, st, g) => ({ n: nm, v, s: st, g });
  const ind = [];
  if (w40) ind.push(I('40 हप्ते MA (प्रमुख प्रवृत्ति)', rs(w40), `मूल्य ${W.at(-1) > w40 ? 'माथि' : 'तल'}, MA ${w40 > w40p ? 'उक्लँदो' : 'ओर्लँदो'}`, W.at(-1) > w40 && w40 > w40p ? 1 : W.at(-1) < w40 && w40 < w40p ? -1 : 0));
  ind.push(I('Dow theory (120 दिन)', dt.d > 0 ? 'उकालो' : dt.d < 0 ? 'ओरालो' : 'दायरा', dt.txt, dt.d));
  if (m.ma200) ind.push(I('200 दिने MA', rs(m.ma200), `मूल्य ${c > m.ma200 ? 'माथि' : 'तल'} (${p((c / m.ma200 - 1) * 100)})`, c > m.ma200 ? 1 : -1));
  if (m.ma50 && m.ma200) ind.push(I('50 / 200 MA', `${rs(m.ma50)} / ${rs(m.ma200)}`, m.ma50 > m.ma200 ? '50 माथि' : '50 तल', 0));
  ind.push(I('20 दिने EMA', rs(m.ema20), `मूल्य ${c > m.ema20 ? 'माथि' : 'तल'}, EMA ${e20s?.pts > 0 ? 'उक्लँदो' : 'ओर्लँदो'}`, maScore >= 2 ? 1 : maScore <= -2 ? -1 : 0));
  if (tl) ind.push(I('Trendline', rs(tl.now), `${upT ? 'Uptrend' : 'Downtrend'} line, मूल्य ${c > tl.now ? 'माथि' : 'तल'}`, c > tl.now ? 1 : -1));
  if (rt) ind.push(I('Retracement (120 दिन)', `${n0(rt.pct)}%`, rt.up ? 'उकालोको फिर्ता' : 'ओरालोबाट उठान', 0));
  ind.push(I('RSI (14)', n1(r), r > 70 ? 'Overbought' : r >= 50 ? 'सकारात्मक' : r >= 30 ? 'कमजोर' : 'Oversold', r > 70 ? -1 : r >= 50 ? 1 : r < 30 ? 0 : -1));
  if (st && st.K != null) ind.push(I('Stochastic %K / %D', `${n0(st.K)} / ${n0(st.D)}`, st.K > 80 ? 'Overbought' : st.K < 20 ? 'Oversold' : st.K > st.D ? '%K माथि' : '%K तल', 0));
  ind.push(I('MACD (12,26,9)', `${n2(macd[i])} / ${n2(sig[i])}`, `Signal भन्दा ${macd[i] > sig[i] ? 'माथि' : 'तल'}, histogram ${hNow > hPrev ? 'बढ्दो' : 'घट्दो'}`, macd[i] > sig[i] ? (hNow > hPrev ? 1 : 0) : (hNow < hPrev ? -1 : 0)));
  if (ax) ind.push(I('ADX (14)', `${n1(ax.adx)} (+DI ${n0(ax.pdi)}, −DI ${n0(ax.mdi)})`, ax.adx > 25 ? `बलियो ${ax.pdi > ax.mdi ? 'उकालो' : 'ओरालो'}` : ax.adx < 20 ? 'दायरा / कमजोर प्रवृत्ति' : 'प्रवृत्ति बन्दै', ax.adx > 25 ? (ax.pdi > ax.mdi ? 1 : -1) : 0));
  ind.push(I('Volume (बढ्ने / घट्ने दिन, 20)', ratio == null ? '–' : n2(ratio) + '×', `आज ${n2(s.volR)}× औसत`, ratio == null ? 0 : ratio > 1.2 ? 1 : ratio < 0.8 ? -1 : 0));
  if (obv) ind.push(I('OBV', obv.pts > 0 ? 'औसत माथि' : 'औसत तल', '', 0));
  if (f) ind.push(I('CMF (5 दिन)', n2(f.cmf5), f.ad === 'acc' ? 'Accumulation' : f.ad === 'dist' ? 'Distribution' : f.pp === 'pull' ? 'आज Pull' : f.pp === 'push' ? 'आज Push' : '', f.ad === 'dist' || f.pp === 'push' ? -1 : 0));
  if (lv.avwapLo) ind.push(I('AVWAP (52 हप्ते न्यूनबाट)', rs(lv.avwapLo), `मूल्य ${c > lv.avwapLo ? 'माथि' : 'तल'}`, lv.warnAvwapLo ? -1 : 0));
  if (lv.val) ind.push(I('Volume profile (60 दिन)', `POC ${rs(lv.poc)}, VAL ${rs(lv.val)}`, lv.warnVal ? 'VAL तल झरेको' : c > lv.vah ? 'Value area माथि' : 'Value area भित्र', lv.warnVal ? -1 : 0));
  if (m.hi52) ind.push(I('52 हप्ते दायरा', `${rs(m.lo52)} – ${rs(m.hi52)}`, `दायराको ${n0((c - m.lo52) / (m.hi52 - m.lo52) * 100)}% मा`, 0));
  const ew = ew5(H); if (ew) ind.push(I('Elliott Wave 5 पूरा', `शिखर ${ew.top}`, `${ew.ago} दिनअघि पुष्टि — NEPSE जाँचमा पछि बजारभन्दा कमजोर`, -1));
  const dvS = DIV.stocks?.[s.sym]; if (dvS) ind.push(I('RSI divergence', dvS.type === 'bear' ? 'Bearish' : 'Bullish', 'NEPSE मा भरपर्दो सङ्केत देखिएको छैन', 0));
  // conclusion: weight of evidence
  const bull = ev.filter(x => x > 0).length, bear = ev.filter(x => x < 0).length, net = bull - bear;
  const warn = (lv.warnAvwapLo ? 1 : 0) + (lv.warnVal ? 1 : 0) + (f?.ad === 'dist' ? 1 : 0) + (f?.pp === 'push' ? 1 : 0) + (ew ? 1 : 0);
  let stance, stTxt;
  if (net >= 4 && warn === 0) { stance = 'positive'; stTxt = 'सकारात्मक' }
  else if (net >= 2 && warn <= 1) { stance = 'mildpos'; stTxt = 'सतर्क सकारात्मक' }
  else if (net <= -4) { stance = 'negative'; stTxt = 'नकारात्मक' }
  else if (net <= -2 || warn >= 2) { stance = 'weak'; stTxt = 'कमजोर' }
  else { stance = 'neutral'; stTxt = 'तटस्थ' }
  const sup1 = below[0], res1 = above[0];
  const hold = stance === 'positive' || stance === 'mildpos' ? `राखेका लगानीकर्ता: प्रवृत्ति कायम रहेसम्म होल्ड; ${rs(s.stop)} (2×ATR stop)${tl && upT ? ` वा uptrend line ${rs(tl.now)}` : ''} तल close भए जोखिम घटाउने।`
    : stance === 'neutral' ? `राखेका लगानीकर्ता: होल्ड; ${sup1 ? rs(sup1.v) + ' (' + sup1.nm + ')' : rs(s.stop)} तल close भए सावधान।`
    : `राखेका लगानीकर्ता: प्रमाण कमजोर; ${sup1 ? rs(sup1.v) + ' (' + sup1.nm + ')' : rs(s.stop)} पनि तल झरे घटाउने वा बेच्ने विचार, र मूल्य 20 दिने EMA (${rs(m.ema20)}) माथि नफर्किएसम्म थप नगर्ने।`;
  const fresh = stance === 'positive' ? `नयाँ खरिद: Murphy को "प्रवृत्तिसँगै जाने" नियमअनुसार अनुकूल; ${r > 70 ? 'तर RSI उच्च भएकाले 33–50% retracement वा 20 दिने EMA नजिक सुधार पर्खनु राम्रो' : rt && rt.up ? `सुधार क्षेत्र ${rs(rt.l382)}–${rs(rt.l50)} नजिक चरणबद्ध रूपमा, stop ${rs(s.stop)} सहित` : `stop ${rs(s.stop)} सहित चरणबद्ध रूपमा`}।`
    : stance === 'mildpos' ? `नयाँ खरिद: निगरानी; ${res1 ? res1.nm + ' ' + rs(res1.v) + ' माथि volume सहित टिके वा ' : ''}थप प्रमाण आए मात्र।`
    : stance === 'neutral' ? 'नयाँ खरिद: प्रवृत्ति स्पष्ट नहुन्जेल पर्खने।' : 'नयाँ खरिद: अहिले उपयुक्त देखिँदैन (प्रवृत्ति विरुद्ध नजाने — Murphy)।';
  if (ew) P.push({ h: 'Elliott Wave (चेतावनी मात्र)', t: `10% ZigZag अनुसार ${ew.top} को ${rs(ew.topC)} शिखरमा पाँच लहर पूरा भएको देखिन्छ, जुन ${ew.conf} मा पुष्टि भयो (${ew.ago} कारोबार दिनअघि)। NEPSE backtest (2018–2026) मा यसपछिको 60 दिनमा शेयर औसतमा बजारभन्दा 2–4% कमजोर रहे। नयाँ खरिदअघि सावधान, राखेको भए मुनाफा बुक गर्ने वा stop कस्ने विचार गर्नुहोस्। Elliott को खरिद सङ्केत (Wave 2 Fibonacci, Wave 3 breakout) NEPSE मा भरपर्दो नदेखिएकाले प्रयोग गरिएको छैन।` });
  P.push({ h: 'निष्कर्ष र सुझाव (प्रमाणको भार)', t: `दस नियमका सूचकमध्ये ${bull} सकारात्मक, ${bear} नकारात्मक${warn ? `, ${warn} चेतावनी` : ''} — समग्र: ${stTxt}। स्क्यान अङ्क ${s.sc > 0 ? '+' : ''}${s.sc} (${SIG[s.sig]})। ${hold} ${fresh}` });
  return { stance, stTxt, paras: P, disc: DISC_T, ev: { bull, bear, warn }, ind };
}

// ---------- stock fundamental review: Graham ----------
function fundRow(sym, c) {
  const F = FUND[sym]; if (!F) return null;
  const num = x => x === '' || x == null || !isFinite(+x) ? null : +x;
  // EPS for valuation: trailing 12 months (TTM) when available; otherwise last audited annual EPS when the latest report is only Q1/Q2
  // (an annualised early quarter is distorted by seasonality); otherwise the annualised latest quarter (flagged)
  const hist0 = (F.eps_hist || '').split(';').map(x => x.split(':')).filter(x => x.length === 2 && x[1] !== '' && isFinite(+x[1])).map(([y, v]) => ({ y, v: +v })).sort((a, b) => a.y < b.y ? -1 : 1);
  const epsT = num(F.eps_ttm), epsQ = num(F.eps_q1a), epsL = num(F.eps_ly) ?? (hist0.length ? hist0.at(-1).v : null), q = +((F.period || '').match(/Q([1-4])/) || [])[1] || null;
  const [eps, epsBasis] = epsT != null ? [epsT, 'TTM (पछिल्ला ४ त्रैमास)'] : epsL != null && (q === 1 || q === 2 || epsQ == null) ? [epsL, 'पछिल्लो वार्षिक (लेखापरीक्षित)'] : epsQ != null ? [epsQ, `वार्षिकीकृत Q${q || '?'} — मौसमी फरक हुन सक्छ`] : [null, 'छैन'];
  const bvps = num(F.pb_ref) ? +F.ref_price / +F.pb_ref : null;
  const hist = (F.eps_hist || '').split(';').map(x => x.split(':')).filter(x => x.length === 2 && x[1] !== '' && isFinite(+x[1])).map(([y, v]) => ({ y, v: +v }));
  const dh = (F.div_hist || '').split(';').map(x => x.split(':')).filter(x => x.length === 2).map(([y, v]) => ({ y, v })).sort((a, b) => a.y < b.y ? -1 : a.y > b.y ? 1 : 0);
  return { F, eps, epsBasis, epsQ, epsL, loss: eps != null && eps < 0, pe: eps > 0 ? c / eps : null, bvps, pb: bvps ? c / bvps : null, roe: num(F.roe), npl: num(F.npl), car: num(F.car), cr: num(F.current_ratio), de: num(F.de_ratio), hist, dh };
}
function stockFund(s) {
  const sec = sectorOf[s.sym], r = fundRow(s.sym, s.c), c = s.c, m = s.m;
  const news = NEWS.filter(n => n.symbol === s.sym).slice(0, 8);
  const P = []; let verdictOut = null, lt = 'na', ltWhy = 'आधारभूत तथ्याङ्क अझै डाटामा छैन', gnOut = null;
  if (!r) {
    P.push({ h: 'तथ्याङ्क', t: `${s.sym} को EPS, book value जस्ता आधारभूत तथ्याङ्क अझै डाटामा छैनन्, त्यसैले Graham का मापदण्ड जाँच्न सकिएन। साप्ताहिक अद्यावधिकमा थपिँदै जानेछ।` });
  } else {
    const grp = r.F.group || sec || '', isFin = /Bank|Finance|Microfinance/.test(grp), isIns = /Insurance/.test(grp);
    const caps = Object.entries(CAPS).filter(([k]) => sectorOf[k]).map(([, v]) => v).sort((a, b) => b - a), cap = CAPS[s.sym];
    const rank = cap ? caps.findIndex(v => v <= cap) + 1 : null, third = Math.ceil(caps.length / 3);
    const eps3 = r.hist.length >= 3 ? sum(r.hist.slice(-3).map(x => x.v)) / 3 : null;
    const peAvg = eps3 > 0 ? c / eps3 : r.pe;
    const gn = r.eps > 0 && r.bvps ? Math.sqrt(22.5 * r.eps * r.bvps) : null;
    const ey = r.eps > 0 ? r.eps / c * 100 : null;
    const chk = []; const C_ = (k, ok, v) => chk.push({ k, ok, v });
    C_('1. पर्याप्त आकार (NEPSE को माथिल्लो एक-तिहाइ market cap)', rank ? rank <= third : null, cap ? `market cap रु. ${(cap / 10).toFixed(0)} करोड, ${rank}/${caps.length} औँ` : 'डाटा छैन');
    if (isFin) C_('2. बलियो वित्तीय अवस्था (बैंक/वित्तका लागि अनुकूलन: CAR ≥ 12% र NPL ≤ 5%)', r.car != null && r.npl != null ? r.car >= 12 && r.npl <= 5 : r.npl != null && r.npl > 5 ? false : null, `CAR ${r.car != null ? n2(r.car) + '%' : 'छैन'}, NPL ${r.npl != null ? n2(r.npl) + '%' : 'छैन'}`);
    else if (isIns) C_('2. बलियो वित्तीय अवस्था (बीमा: solvency अनुपात चाहिन्छ)', null, 'डाटा छैन');
    else C_('2. बलियो वित्तीय अवस्था (current ratio ≥ 2, ऋण ≤ खुद चालु सम्पत्ति)', r.cr != null ? r.cr >= 2 && (r.de == null || r.de <= 1) : null, r.cr != null ? `current ratio ${n2(r.cr)}${r.de != null ? ', D/E ' + n2(r.de) : ''}` : 'डाटा छैन');
    C_('3. आम्दानी स्थिरता (10 वर्ष लगातार नाफा)', r.hist.length >= 10 ? r.hist.slice(-10).every(x => x.v > 0) : (r.hist.some(x => x.v <= 0) || r.loss) ? false : null, r.hist.length ? `${r.hist.length} वर्षको EPS: ${r.hist.map(x => `${x.y} ${n1(x.v)}`).join(', ')}` : `पछिल्लो: ${r.loss ? 'घाटा' : 'नाफा'} (बहुवर्षीय EPS डाटा छैन)`);
    const dh10 = r.dh.slice(-10), divOk = dh10.some(x => x.v === '0') ? false : r.dh.length < 10 || dh10.some(x => !x.v || x.v === '?') ? null : true;
    C_('4. लाभांश इतिहास (NEPSE अनुकूलन: 20 को सट्टा 10 वर्ष निरन्तर, नगद वा बोनस)', divOk, r.dh.length ? `${r.dh.length} वर्षको रेकर्ड: ${r.dh.slice(-5).map(x => `${x.y} ${x.v}`).join(', ')}` : 'डाटा छैन' + (news.some(n => n.type === 'dividend') ? ' (हालै लाभांश/बोनस घोषणा भएको छ)' : ''));
    C_('5. आम्दानी वृद्धि (10 वर्षमा कम्तीमा 33%, 3 वर्षे औसतमा)', r.hist.length >= 10 ? (sum(r.hist.slice(-3).map(x => x.v)) / 3) >= 1.33 * (sum(r.hist.slice(-10, -7).map(x => x.v)) / 3) : null, r.hist.length >= 10 ? '3 वर्षे औसत तुलना' : 'डाटा छैन');
    C_('6. मध्यम P/E (≤ 15, सम्भव भए 3 वर्षे औसत EPS मा)', peAvg != null ? peAvg <= 15 : r.loss ? false : null, peAvg != null ? `P/E ${n1(peAvg)}${eps3 ? ' (3 वर्षे औसत)' : ' (उपलब्ध EPS मा)'}` : r.loss ? 'घाटा' : 'डाटा छैन');
    C_('7. मध्यम P/B (≤ 1.5, वा P/E × P/B ≤ 22.5)', r.pb != null ? (r.pb <= 1.5 || (peAvg != null && peAvg * r.pb <= 22.5)) : null, r.pb != null ? `P/B ${n2(r.pb)}${peAvg ? `, P/E × P/B ${n1(peAvg * r.pb)}` : ''}` : 'डाटा छैन');
    const known = chk.filter(x => x.ok != null), pass = known.filter(x => x.ok).length;
    P.push({ h: 'Defensive लगानीकर्ताका सात मापदण्ड (अध्याय 14)', checks: chk, t: `उपलब्ध ${known.length} मध्ये ${pass} पास; ${chk.length - known.length} मापदण्डको डाटा छैन। Graham को defensive लगानीकर्ताले सबै सात पूरा गर्ने शेयर मात्र छान्छ।` });
    const ent = [];
    ent.push(r.pb != null ? `P/B ${n2(r.pb)} ${r.pb <= 1.2 ? '≤ 1.2: net tangible assets को 120% भित्र (पास)' : '> 1.2 (पास भएन)'}` : 'P/B: डाटा छैन');
    ent.push(`पछिल्लो अवधिमा ${r.loss ? 'घाटा (पास भएन)' : 'नाफा (पास)'}`);
    if (!isFin) ent.push(r.cr != null ? `current ratio ${n2(r.cr)} ${r.cr >= 1.5 ? '≥ 1.5 (पास)' : '< 1.5 (पास भएन)'}` : 'current ratio: डाटा छैन');
    ent.push(news.some(n => n.type === 'dividend') || r.dh.length ? 'हालको लाभांश/बोनस: छ' : 'हालको लाभांश: डाटा छैन');
    P.push({ h: 'Enterprising लगानीकर्ताको जाँच (अध्याय 15)', t: ent.join('; ') + '।' });
    P.push({ h: 'सुरक्षाको सीमा (Margin of Safety, अध्याय 20)', t: (gn ? `Graham number (√22.5 × EPS ${n2(r.eps)} × BVPS ${n1(r.bvps)}) = ${rs(gn)}; आजको मूल्य ${rs(c)} — ${c <= gn ? `Graham number भन्दा ${n0((1 - c / gn) * 100)}% तल (सुरक्षाको सीमा छ)` : `Graham number भन्दा ${n0((c / gn - 1) * 100)}% माथि (सुरक्षाको सीमा छैन)`}। ` : r.loss ? 'कम्पनी घाटामा भएकाले Graham number निकाल्न मिल्दैन; सुरक्षाको सीमा छैन। ' : 'Graham number निकाल्न EPS र book value चाहिन्छ। ') +
      (ey != null ? `Earnings yield ${n1(ey)}% — ${FD_NOTE} ${FD_RATE}% को ${n1(ey / FD_RATE)} गुणा। Graham अनुसार शेयरको earnings yield उच्च गुणस्तरको bond वा निक्षेपभन्दा स्पष्ट रूपमा बढी हुनुपर्छ (P/E 15 = 6.7%)। ` : '') +
      (r.F.note && /एकपटके|प्रोभिजन फिर्ता/i.test(r.F.note) ? 'ध्यान: नाफामा एकपटके वा प्रोभिजन फिर्ताको आम्दानी भएकाले EPS बढी देखिन सक्छ; Graham ले यस्तो आम्दानी हटाएर हेर्न भन्छन्। ' : '') +
      (r.epsQ != null ? 'EPS त्रैमासिक नाफालाई वार्षिक बनाएर निकालिएको हो; Graham ले धेरै वर्षको औसत आम्दानी प्रयोग गर्न भन्छन्, त्यसैले बहुवर्षीय EPS आएपछि यो हिसाब बढी भरपर्दो हुनेछ।' : '') });
    const q = [];
    if (r.roe != null) q.push(`ROE ${n1(r.roe)}%`); if (r.npl != null) q.push(`NPL ${n2(r.npl)}%${r.npl >= 10 ? ' (धेरै उच्च)' : r.npl >= 5 ? ' (उच्च)' : ''}`); if (r.car != null) q.push(`CAR ${n2(r.car)}%`);
    const peers = Object.keys(FUND).filter(x => sectorOf[x] === sec).map(x => { const z = L.stocks.find(y => y.sym === x); return z ? fundRow(x, z.c) : null }).filter(Boolean);
    const mPE = median(peers.map(z => z.pe)), mPB = median(peers.map(z => z.pb));
    if (mPE) q.push(`समूह मध्यिका P/E ${n1(mPE)}, P/B ${n2(mPB)}`);
    if (r.F.note) q.push(r.F.note);
    if (q.length) P.push({ h: 'गुणस्तर र समूह तुलना', t: q.join('; ') + '।' });
    const pos = m.hi52 > m.lo52 ? (c - m.lo52) / (m.hi52 - m.lo52) : null;
    const cheap = gn && c <= gn, dear = (gn && c > gn * 1.5) || (peAvg != null && peAvg > 25);
    P.push({ h: 'Mr. Market (अध्याय 8)', t: `मूल्य 120 दिनमा ${p(m.r120)} र 52 हप्ते दायराको ${pos != null ? n0(pos * 100) + '%' : '–'} मा छ। ` + (pos != null && pos < 0.3 && !r.loss && pass >= Math.ceil(known.length / 2) ? 'बजार निराश देखिन्छ तर आधारभूत तथ्याङ्क उल्लेखनीय रूपमा कमजोर छैनन् — Graham अनुसार Mr. Market को निराशा अवसर हुन सक्छ, यदि सुरक्षाको सीमा छ भने।' : pos != null && pos > 0.8 && dear ? 'बजार उत्साहित देखिन्छ र मूल्याङ्कन महँगो — Graham अनुसार Mr. Market को उत्साहमा किन्नुभन्दा पर्खनु राम्रो।' : 'मूल्यलाई बजारको मनोभावभन्दा व्यवसायको आम्दानी र सम्पत्तिका आधारमा हेर्नुहोस् — Mr. Market ले दिने मूल्य स्वीकार गर्न बाध्य छैन।') });
    const known7 = chk.filter(x => x.ok != null).length, fail7 = chk.filter(x => x.ok === false).length;
    lt = r.loss || (r.npl != null && r.npl >= 10) || (gn && c > 1.5 * gn) ? 'sell'
      : known7 === 7 && fail7 === 0 ? 'buy'
      : chk[5].ok === true && chk[6].ok === true && gn && c <= gn && fail7 === 0 ? 'watch' : 'no';
    ltWhy = lt === 'sell' ? (r.loss ? 'कम्पनी घाटामा' : r.npl != null && r.npl >= 10 ? `NPL ${n1(r.npl)}% धेरै उच्च` : `मूल्य Graham number (${rs(gn)}) को ${n1(c / gn)} गुणा — धेरै महँगो`)
      : lt === 'buy' ? 'Graham का सातै मापदण्ड पूरा'
      : lt === 'watch' ? `P/E ${n1(peAvg)} र P/B ${n2(r.pb)} मापदण्डभित्र, मूल्य Graham number (${rs(gn)}) भन्दा तल; ${7 - known7} मापदण्डको डाटा आउन बाँकी`
      : `${known7} मध्ये ${known7 - fail7} मापदण्ड पास; ${chk.filter(x => x.ok === false).map(x => x.k.replace(/^\d\. /, '').replace(/ \(.*$/, '')).join(', ')} पूरा भएन`;
    gnOut = gn;
    verdictOut = r.loss ? 'Graham को मापदण्डमा अयोग्य (घाटा)' : known.length >= 5 && pass === known.length ? 'Defensive लगानीकर्ताका लागि योग्य' : pass >= Math.max(3, known.length - 1) && cheap ? 'आंशिक रूपमा योग्य; सुरक्षाको सीमा छ' : cheap ? 'सुरक्षाको सीमा छ, तर अरू मापदण्ड अपूर्ण वा कमजोर' : 'Graham को मापदण्डमा अहिले योग्य होइन (मूल्य वा गुणस्तर)';
    P.push({ h: 'निष्कर्ष', t: `${verdictOut}। तथ्याङ्कको आधार: ${r.F.period}, स्रोत ${r.F.source.replace('claude/', '')}। P/E, P/B र Graham number हरेक दिनको मूल्यमा फेरि गणना हुन्छन्; EPS र book value नयाँ प्रतिवेदन आएपछि साप्ताहिक रूपमा अद्यावधिक हुन्छन्।` });
  }
  const typeNp = { quarterly: 'त्रैमासिक/वित्तीय प्रतिवेदन', dividend: 'लाभांश/बोनस', right: 'हकप्रद', agm: 'साधारण सभा', bookclose: 'बुक क्लोज', auction: 'लिलाम', merger: 'गाभ्ने/प्राप्ति', ipo: 'IPO/FPO/ऋणपत्र', other: 'अन्य' };
  const fresh = r && news.find(n => n.type === 'quarterly' && n.date > '2026-11-25');
  if (news.length) P.push({ h: 'हालका सूचना', list: news.map(n => ({ d: n.date, t: typeNp[n.type] || n.type, title: n.title, url: n.url })) });
  return { has: !!r, verdict: verdictOut, lt, ltWhy, gn: gnOut, paras: P, disc: DISC_F, stale: !!fresh, staleNote: fresh ? `नयाँ वित्तीय प्रतिवेदन सम्बन्धी सूचना (${fresh.date}) आएको छ; EPS र book value अर्को साप्ताहिक अद्यावधिकसम्म पुराना हुन सक्छन्।` : null };
}

// ---------- index-level technical review (market / sector): Murphy's laws on close-only series ----------
function indexTech(series, label, extra) {
  const D = series.map(x => x[0]), C = series.map(x => x[1]), n = C.length, i = n - 1, c = C[i], P = [], ev = [];
  if (n < 60) return { paras: [{ h: 'प्रवृत्ति', t: 'पर्याप्त इतिहास छैन।' }], bull: 0, bear: 0 };
  const m20 = emaArr(C, 20), m50 = smaAt(C, 50, i), m200 = smaAt(C, 200, i), m50p = smaAt(C, 50, i - 10), m200p = smaAt(C, 200, i - 20);
  const W = weeklyCloses(D, C), w40 = smaAt(W, 40, W.length - 1), w40p = smaAt(W, 40, W.length - 5);
  P.push({ h: '1. प्रवृत्तिको नक्सा', t: `${label} ${n2(c)}; ` + (w40 ? `40 हप्ते औसत ${n2(w40)} (${w40 > w40p ? 'उक्लँदो' : 'ओर्लँदो'}) भन्दा ${c > w40 ? 'माथि' : 'तल'}। ` : '') + `${n} दिनको उच्च ${n2(Math.max(...C))}, न्यून ${n2(Math.min(...C))}।` });
  if (w40) ev.push(c > w40 && w40 > w40p ? 1 : c < w40 && w40 < w40p ? -1 : 0);
  const dt = dowTrend(C, C, Math.max(0, n - 120)); ev.push(dt.d);
  P.push({ h: '2. प्रवृत्ति (Dow theory)', t: `${dt.t}। ${dt.txt}।` });
  const rt = retracement(C, Math.max(0, n - 120));
  if (rt) P.push({ h: '4. Retracement', t: rt.up ? `120 दिनको मुख्य उकालो ${n2(rt.lo)} → ${n2(rt.hi)} को ${n0(rt.pct)}% फिर्ता; 38 / 50 / 62% स्तर ${n2(rt.l382)} / ${n2(rt.l50)} / ${n2(rt.l618)}।` : `120 दिनको मुख्य ओरालो ${n2(rt.hi)} → ${n2(rt.lo)} को ${n0(rt.pct)}% उछाल; 38 / 50 / 62% अवरोध ${n2(rt.l382)} / ${n2(rt.l50)} / ${n2(rt.l618)}।` });
  ev.push(c > m20[i] && m20[i] > m20[i - 5] ? 1 : c < m20[i] && m20[i] < m20[i - 5] ? -1 : 0);
  P.push({ h: '6. Moving average', t: `20 दिने EMA ${n2(m20[i])} (${m20[i] > m20[i - 5] ? 'उक्लँदो' : 'ओर्लँदो'}) भन्दा ${c > m20[i] ? 'माथि' : 'तल'}; 50 दिने ${n2(m50)} (${m50 > m50p ? 'उक्लँदो' : 'ओर्लँदो'}) भन्दा ${c > m50 ? 'माथि' : 'तल'}` + (m200 ? `; 200 दिने ${n2(m200)} (${m200 > m200p ? 'उक्लँदो' : 'ओर्लँदो'}) भन्दा ${c > m200 ? 'माथि' : 'तल'}` : '') + '।' });
  const R = rsiArr(C), r = R[i]; ev.push(r > 70 ? -1 : r >= 50 ? 1 : -1);
  P.push({ h: '7. Oscillator', t: `RSI(14) ${n1(r)} — ${r > 70 ? 'overbought' : r >= 50 ? 'सकारात्मक' : r >= 30 ? 'कमजोर' : 'oversold'}।` + (extra?.div ? ' ' + divText(extra.div, label + ' ले') : ' RSI divergence छैन।') });
  const C12 = emaArr(C, 12), C26 = emaArr(C, 26), mac = C.map((x, k) => C12[k] != null && C26[k] != null ? C12[k] - C26[k] : null), f0 = mac.findIndex(x => x != null), sg = new Array(n).fill(null); emaArr(mac.slice(f0), 9).forEach((v, k) => sg[f0 + k] = v);
  ev.push(mac[i] > sg[i] ? 1 : -1);
  P.push({ h: '8. MACD', t: `MACD ${n2(mac[i])}, signal ${n2(sg[i])} भन्दा ${mac[i] > sg[i] ? 'माथि' : 'तल'}; histogram 3 दिनमा ${mac[i] - sg[i] > mac[i - 3] - sg[i - 3] ? 'बढ्दो' : 'घट्दो'}।` });
  if (extra?.vol) P.push({ h: '10. Volume', t: extra.vol });
  return { paras: P, bull: ev.filter(x => x > 0).length, bear: ev.filter(x => x < 0).length };
}

// ---------- market review ----------
function marketReview() {
  const mk = M.market, o = M.official, bh = M.breadthHist || [];
  const nepse = o?.indices?.find(x => /^nepse/i.test(x.index));
  const b = bh.at(-1)?.[1], b5 = bh.at(-6)?.[1], b20 = bh.at(-21)?.[1];
  const secs = [...(M.sectors || [])].filter(s => s.r20 != null).sort((a, b) => b.r20 - a.r20);
  const offH = (M.officialHist || []).filter(x => x[1] != null), useOff = offH.length > 260;
  const it = indexTech(useOff ? offH : (M.capIndex || []), useOff ? 'NEPSE सूचक (आधिकारिक)' : 'बजार सूचक (cap-weighted)', { div: DIV.market, vol: mk ? `आजको कारोबार ${crore(mk.turnover)} (20 दिने औसतको ${n2(mk.turnVs20)} गुणा)। Murphy अनुसार प्रवृत्तिको दिशामा कारोबार बढ्नुपर्छ; ${mk.r5 > 0 && mk.turnVs20 > 1 ? 'बजार बढ्दा कारोबार पनि बढेको — पुष्टि।' : mk.r5 < 0 && mk.turnVs20 > 1 ? 'बजार घट्दा कारोबार बढेको — बिक्री दबाब।' : 'कारोबारले स्पष्ट पुष्टि गर्दैन।'}` : null });
  const P = [];
  P.push({ h: 'आज', t: (nepse ? `NEPSE ${n2(nepse.close ?? nepse.currentValue)} (${p(nepse.perChange, 2)}, ${nepse.change > 0 ? '+' : ''}${n2(nepse.change)} अङ्क)। ` : '') + (mk ? `${mk.adv} बढे, ${mk.dec} घटे, ${mk.unch} स्थिर। Cap-weighted सूचक 1 / 5 / 20 / 60 दिन: ${p(mk.r1, 2)} / ${p(mk.r5, 2)} / ${p(mk.r20, 2)} / ${p(mk.r60, 2)}।` : '') });
  P.push(...it.paras);
  if (b != null) P.push({ h: 'बजार चौडाइ (breadth)', t: `50 दिने औसत माथि रहेका शेयर ${n1(b)}% (5 दिनअघि ${n1(b5)}%, 20 दिनअघि ${n1(b20)}%)। Murphy अनुसार सूचक र breadth एउटै दिशामा हुनुपर्छ; ${b >= 55 ? 'breadth बलियो।' : b >= 40 ? 'breadth मिश्रित।' : 'breadth कमजोर — थोरै शेयरले मात्र सूचक धानेका।'}` });
  if (secs.length) P.push({ h: 'क्षेत्र', t: `20 दिनमा बलिया: ${secs.slice(0, 3).map(s => `${secNp(s.sector)} (${p(s.r20)})`).join(', ')}; कमजोर: ${secs.slice(-3).reverse().map(s => `${secNp(s.sector)} (${p(s.r20)})`).join(', ')}। हालै पैसा बढी आइरहेका: ${(M.sectors || []).filter(s => s.turn5vs20 > 1.15).map(s => secNp(s.sector)).join(', ') || 'छैन'}।` });
  const dS = Object.entries(DIV.stocks || {}), F = M.flows || [];
  P.push({ h: 'प्रवाह र स्क्यान', t: `Pull ${F.filter(x => x.pp === 'pull').length}, Push ${F.filter(x => x.pp === 'push').length}; Accumulation ${F.filter(x => x.ad === 'acc').length}, Distribution ${F.filter(x => x.ad === 'dist').length}; RSI divergence: Bearish ${dS.filter(x => x[1].type === 'bear').length}, Bullish ${dS.filter(x => x[1].type === 'bull').length}। स्क्यान: उच्च अङ्क ${L.counts.buy}, निगरानी ${L.counts.watch}, होल्ड ${L.counts.hold}, बिक्री/सावधान ${L.counts.sell}।` });
  const net = it.bull - it.bear + (b >= 55 ? 1 : b < 40 ? -1 : 0);
  const stance = net >= 3 ? 'सकारात्मक' : net <= -3 ? 'कमजोर' : 'मिश्रित';
  P.push({ h: 'समग्र दृष्टिकोण (प्रमाणको भार)', t: `सूचकका ${it.bull} सकारात्मक र ${it.bear} नकारात्मक प्रमाण, साथै breadth ${b != null ? n1(b) + '%' : '–'} — समग्र: ${stance}। ` + (stance === 'सकारात्मक' ? 'प्रवृत्तिसँगै जाने समय; बलिया क्षेत्रका बलिया शेयरमा चरणबद्ध लगानी, stop-loss सहित।' : stance === 'कमजोर' ? 'प्रवृत्ति विरुद्ध नजाने; नयाँ लगानीमा सावधानी र नगद हिस्सा कायम।' : 'चयनात्मक रहने; क्षेत्रभन्दा बलियो र 20 दिने EMA माथि उक्लँदो शेयरमा मात्र।') });
  return { stance, paras: P, disc: DISC_T, bull: it.bull, bear: it.bear, breadth: b };
}

// ---------- sector review ----------
function sectorReview(sr) {
  const stocks = L.stocks.filter(s => sectorOf[s.sym] === sr.sector);
  const best = [...stocks].sort((a, b) => b.sc - a.sc).slice(0, 4), worst = [...stocks].sort((a, b) => a.sc - b.sc).slice(0, 3);
  const it = indexTech(sr.offHist && sr.offHist.length > 260 ? sr.offHist : (sr.series || []), secNp(sr.sector) + (sr.offHist && sr.offHist.length > 260 ? ' उप-सूचक (आधिकारिक)' : ' सूचक'), { div: DIV.sectors?.[sr.sector], vol: `कारोबार ${crore(sr.turnover)}; 5 दिने औसत कारोबार 20 दिनेको ${n2(sr.turn5vs20)} गुणा — ${sr.turn5vs20 > 1.15 ? 'हालै पैसा बढी आइरहेको।' : sr.turn5vs20 < 0.85 ? 'हालै चासो घटेको।' : 'सामान्य।'}` });
  const P = [];
  P.push({ h: 'प्रदर्शन', t: (sr.sub ? `${sr.sub.index} आज ${n2(sr.sub.value)} (${p(sr.sub.chg, 2)})। ` : '') + `5 / 20 / 60 दिन / 1 वर्ष: ${p(sr.r5)} / ${p(sr.r20)} / ${p(sr.r60)} / ${p(sr.r250)}।` + (M.market?.r20 != null && sr.r20 != null ? ` 20 दिनमा बजारभन्दा ${Math.abs(sr.r20 - M.market.r20).toFixed(1)} प्रतिशत-अङ्क ${sr.r20 >= M.market.r20 ? 'बलियो (सापेक्ष बल सकारात्मक)' : 'कमजोर'}।` : '') });
  P.push(...it.paras);
  P.push({ h: 'चौडाइ', t: `आज ${sr.adv} बढे, ${sr.dec} घटे; ${n1(sr.pctAbove50)}% कम्पनी 50 दिने औसत माथि; औसत स्क्यान अङ्क ${n1(sr.avgScore)}। स्क्यान: किन्न ${sr.cnt.buy}, निगरानी ${sr.cnt.watch}, होल्ड ${sr.cnt.hold}, बिक्री ${sr.cnt.sell}। Accumulation: ${sr.acc.join(', ') || 'छैन'}; Distribution: ${sr.dist.join(', ') || 'छैन'}।` });
  P.push({ h: 'शेयरहरू', t: `प्राविधिक रूपमा बलिया: ${best.map(s => `${s.sym} (${s.sc > 0 ? '+' : ''}${s.sc})`).join(', ')}। कमजोर: ${worst.map(s => `${s.sym} (${s.sc})`).join(', ')}।` + (stocks.some(x => DIV.stocks?.[x.sym]) ? ` RSI divergence: ${stocks.filter(x => DIV.stocks?.[x.sym]).map(x => `${x.sym} (${DIV.stocks[x.sym].type === 'bear' ? 'Bearish' : 'Bullish'})`).join(', ')}।` : '') });
  const fr = stocks.map(s => fundRow(s.sym, s.c)).filter(Boolean);
  if (fr.length >= 3) { const gn = fr.filter(q => q.eps > 0 && q.bvps).map(q => ({ sym: q.F.symbol, ratio: L.stocks.find(z => z.sym === q.F.symbol).c / Math.sqrt(22.5 * q.eps * q.bvps) })).sort((a, b) => a.ratio - b.ratio);
    P.push({ h: 'आधारभूत (Graham)', t: `उपलब्ध ${fr.length} कम्पनी: मध्यिका P/E ${n1(median(fr.map(q => q.pe)))}, P/B ${n2(median(fr.map(q => q.pb)))}${median(fr.map(q => q.roe)) != null ? `, ROE ${n1(median(fr.map(q => q.roe)))}%` : ''}। P/E ≤ 15 र P/B ≤ 1.5 दुवै पूरा गर्ने: ${fr.filter(q => q.pe && q.pe <= 15 && q.pb && q.pb <= 1.5).map(q => q.F.symbol).join(', ') || 'छैन'}। Graham number भन्दा तल: ${gn.filter(x => x.ratio <= 1).map(x => x.sym).join(', ') || 'छैन'}।` }) }
  const net = it.bull - it.bear + (sr.pctAbove50 >= 55 ? 1 : sr.pctAbove50 < 35 ? -1 : 0) + (M.market?.r20 != null && sr.r20 != null ? (sr.r20 >= M.market.r20 ? 1 : -1) : 0);
  P.push({ h: 'निष्कर्ष र सुझाव', t: net >= 3 ? 'प्रमाण सकारात्मक: क्षेत्र बजारभन्दा बलियो र प्रवृत्ति उकालो। यस क्षेत्रका बलिया शेयरलाई प्राथमिकता दिन सकिन्छ।' : net <= -3 ? 'प्रमाण नकारात्मक: क्षेत्र कमजोर। प्रवृत्ति नफेरिएसम्म नयाँ लगानीमा सावधानी।' : 'प्रमाण मिश्रित: कम्पनीअनुसार छनोट गर्नुपर्ने।' });
  return { paras: P, disc: DISC_T };
}

// ---------- build ----------
// short-term swing pattern (research/backtest_horizons.js rule) — shown as information only: no edge after costs in 2018–2026
const nepseOk = (() => { const H = (M.officialHist || []).filter(x => x[1] != null); if (H.length < 30) return null; const k = 2 / 21; let e = H[0][1]; H.forEach(x => e = x[1] * k + e * (1 - k)); return H.at(-1)[1] > e })();
const sw_ema = (a, n) => { const k = 2 / (n + 1), o = []; let e = a[0]; a.forEach((x, i) => { e = i ? x * k + e * (1 - k) : x; o.push(e) }); return o };
function swingNow(s) {
  const H = s.hist, n = H.length, i = n - 1; if (n < 60) return { on: false };
  const C = H.map(r => r[4]), e = sw_ema(C, 20), m50 = C.slice(-50).reduce((a, b) => a + b, 0) / 50, v20 = H.slice(i - 22, i - 2).reduce((a, r) => a + r[5], 0) / 20;
  const mkt = nepseOk !== false && (L.breadth ?? 0.5) >= 0.5;
  const ok = C[i] > m50 && e[i] > e[i - 5] && C[i] > e[i] && C[i] > H[i - 1][2] && [1, 2, 3].some(k => H[i - k][3] <= e[i - k] * 1.01)
    && (H[i][5] + H[i - 1][5] + H[i - 2][5]) / 3 < v20 && s.rsi >= 40 && s.rsi <= 70;
  if (!ok) return { on: false, mkt };
  const stop = Math.min(...H.slice(i - 4).map(r => r[3])) * 0.99, risk = C[i] - stop;
  if (!(risk > 0) || risk / C[i] > 0.08) return { on: false, mkt };
  return { on: true, mkt, stop: Math.round(stop * 10) / 10, tgt: Math.round((C[i] + 2 * risk) * 10) / 10,
    txt: `20 EMA मा pullback पछि उठान; stop ${rs(stop)}, लक्ष्य ${rs(C[i] + 2 * risk)}${mkt ? '' : '; बजार अवस्था अनुकूल छैन'}` } }
module.exports = { stockTech, swingNow, setFlow: (sym, f) => { flowsBy[sym] = f } };
if (MAIN) {
const out = { date: L.date, generated: new Date().toISOString(), market: marketReview(), sectors: {}, stocks: {}, news: NEWS.slice(0, 60), fdRate: FD_RATE };
for (const sr of M.sectors || []) { try { out.sectors[sr.sector] = sectorReview(sr) } catch (e) { console.error('sector review failed', sr.sector, e.message) } }
const LT = { buy: 'दीर्घकालीन खरिद', watch: 'दीर्घकालीन निगरानी', no: 'Graham योग्य छैन', sell: 'महँगो/कमजोर — बिक्री विचार', na: 'डाटा छैन' };
const ST = { positive: 'अनुकूल', mildpos: 'अनुकूल', neutral: 'तटस्थ', weak: 'प्रतिकूल', negative: 'प्रतिकूल' };
const STK = { positive: 'fav', mildpos: 'fav', neutral: 'neu', weak: 'unf', negative: 'unf' };
// short-term signal must hold two days before it changes (cuts day-to-day flip-flops): raw stance of the last 3 days
const { DEF, analyze } = require('./lib_scan.js');
const { lvl, flow } = require('./lib_levels.js');
function rawPast(s, k) { // stance k trading days ago, from the same history
  const H = s.hist.slice(0, s.hist.length - k); if (H.length < 260) return null;
  const rows = H.map(([ds, o, h, l, c, v]) => ({ ds, o, h, l, c, v }));
  const a = analyze(s.sym, rows, DEF, null); if (a.err) return null;
  const keep = flowsBy[s.sym]; flowsBy[s.sym] = flow(H);
  try { return STK[stockTech({ ...a, hist: H, lv: lvl(H) }).stance] } catch { return null } finally { flowsBy[s.sym] = keep } }
// probability model (research/prob_model.js → data/prob_model.json): P(beat the market over 20 days) → Buy / Hold / Sell
const PM = (() => { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'prob_model.json'), 'utf8')) } catch { return null } })();
const { prep: pPrep, featuresAt, prob: pProb, ema: pEma, sma: pSma, FEAT } = require('./lib_prob.js');
const MKT = (() => { // NEPSE above 20 EMA and breadth (share of stocks above 50 MA) for today and the 2 previous days
  const H = (M.officialHist || []).filter(x => x[1] != null), e = pEma(H.map(x => x[1]), 20), up = H.map((x, i) => x[1] > e[i]);
  const br = [0, 1, 2].map(k => { let a = 0, n = 0; for (const t of L.stocks) { const C = t.hist.map(r => r[4]), i = C.length - 1 - k; if (i < 50) continue; const m = C.slice(i - 49, i + 1).reduce((x, y) => x + y, 0) / 50; n++; if (C[i] > m) a++ } return n ? a / n : 0.5 });
  return [0, 1, 2].map(k => ({ up: up.length > k ? up[up.length - 1 - k] : true, breadth: br[k] })) })();
function modelSig(s) { if (!PM) return null; const p = pPrep(s.hist), n = s.hist.length;
  const lab = q => q == null ? null : q >= PM.model.cuts.buy ? 'buy' : q <= PM.model.cuts.sell ? 'sell' : 'hold';
  const P = [0, 1, 2].map(k => { const f = featuresAt(p, n - 1 - k, MKT[k]); return f ? pProb(PM.model, f) : null });
  const L3 = P.map(lab); if (!L3[0]) return null;
  const conf = L3[1] == null || L3[0] === L3[1] ? L3[0] : L3[1] === L3[2] ? L3[1] : 'hold';
  // each indicator's push on today's probability (percentage points, linear approximation around today's value)
  const f0 = featuresAt(p, n - 1, MKT[0]), q = P[0], FV = [b => b ? 'हो' : 'होइन', v => p1(v) + '%', v => p1(v) + '%', b => b ? 'हो' : 'होइन', v => p1(v) + '%', v => n1(v), b => b ? 'हो' : 'होइन', v => n2(v), v => p1(v) + '%', b => b ? 'हो' : 'होइन', v => n2(Math.exp(v)) + '×', b => b ? 'हो' : 'होइन', v => n0(v * 100) + '%'];
  const contrib = f0.map((v, k) => ({ f: PM.weights.find(w => w.f === FEAT[k])?.f || FEAT[k], val: FV[k](v), wt: PM.weights.find(w => w.f === FEAT[k])?.pct, pp: +(PM.model.w[k] * (v - PM.model.mu[k]) / PM.model.sd[k] * q * (1 - q) * 100).toFixed(2) }))
    .sort((a, b) => Math.abs(b.pp) - Math.abs(a.pp));
  return { p: +(q * 100).toFixed(1), raw: L3[0], lab: conf, pending: conf !== L3[0], contrib, cuts: { buy: +(PM.model.cuts.buy * 100).toFixed(1), sell: +(PM.model.cuts.sell * 100).toFixed(1) } } }
const p1 = v => (v >= 0 ? '+' : '') + n1(v);
const MAPST = { buy: 'fav', hold: 'neu', sell: 'unf' };
// ---------- सात अनुशासन (Buffett + Graham, नेपाल अनुकूलन) ----------
const SECPE = (() => { const g = {}; for (const t of L.stocks) { const r = (() => { try { return fundRow(t.sym, t.c) } catch { return null } })(); if (!r || !(r.pe > 0) || r.pe > 200) continue; const k = r.F.group || ''; (g[k] ??= []).push(r.pe) }
  const o = {}; for (const [k, v] of Object.entries(g)) { v.sort((a, b) => a - b); o[k] = v[v.length >> 1] } return o })();
// ---------- ७ आधारभूत नियम (दीर्घकालीन लगानी; Buffett + Graham, नेपाल अनुकूलन) ----------
// तथ्याङ्क नभए खाली नछोड्ने: पहिलो स्रोत नभए उपलब्ध विकल्पबाट नाप्ने र आधार लेख्ने; नाप्न नै नमिल्ने भए ✘ (पास मानिँदैन)।
const roeOf = r => r?.roe != null ? [r.roe, 'प्रकाशित ROE'] : r?.eps != null && r?.bvps > 0 ? [r.eps / r.bvps * 100, 'EPS ÷ प्रतिशेयर नेटवर्थ'] : [null, ''];
const SECROE = (() => { const g = {}; for (const t of L.stocks) { let r = null; try { r = fundRow(t.sym, t.c) } catch { } const [v] = roeOf(r); if (v == null || !isFinite(v) || Math.abs(v) > 100) continue; (g[r.F.group || ''] ??= []).push(v) }
  const o = {}; for (const [k, v] of Object.entries(g)) o[k] = median(v); return o })();
function sevenD(s, fund) {
  let r = null; try { r = fundRow(s.sym, s.c) } catch { }
  const C = (k, ok, v) => ({ k, ok, v }), c = s.c;
  if (!r) { const L7 = ['१. राम्रो व्यवसाय (ROE)', '२. आम्दानीको स्थिरता र वृद्धि', '३. वित्तीय बल', '४. लाभांश अनुशासन (जानकारी मात्र)', '५. व्यवस्थापन र सुशासन (सूचक)', '६. उचित मूल्य', '७. सुरक्षाको सीमा'].map(k => C(k, false, 'कम्पनीको कुनै आधारभूत तथ्याङ्क (EPS, नेटवर्थ, लाभांश) उपलब्ध छैन; पास मानिएन'));
    return { list: L7, pass: 0, fail: 7, unk: 0, verdict: 'no', vt: 'अहिले योग्य छैन', why: 'आधारभूत तथ्याङ्क नै उपलब्ध नभएकाले लगानी योग्य मानिएन।' } }
  const grp = r.F.group || sectorOf[s.sym] || '', fin = /Bank|Finance|Microfinance/.test(grp), sN = secNp(grp);
  const eps = r.eps, gn = eps > 0 && r.bvps > 0 ? Math.sqrt(22.5 * eps * r.bvps) : null;
  const H = r.hist.slice(-5), D = r.dh.filter(x => x.v !== '?').slice(-7);
  // १. ROE
  const [roe, roeB] = roeOf(r), sRoe = SECROE[grp], roeT = fin ? 12 : 15;
  const c1 = C('१. राम्रो व्यवसाय (ROE)', roe != null && roe >= Math.min(roeT, sRoe ?? roeT), roe == null ? 'ROE निकाल्न मिलेन (EPS वा नेटवर्थ छैन)' : `ROE ${n1(roe)}% (${roeB}); चाहिने ≥ ${roeT}% वा ${sN} को median ${n1(sRoe)}% मध्ये कम`);
  // २. आम्दानी
  let ok2, v2;
  if (H.length >= 3) { const cg = H[0].v > 0 && H.at(-1).v > 0 ? (Math.pow(H.at(-1).v / H[0].v, 1 / (H.length - 1)) - 1) * 100 : null; ok2 = H.every(x => x.v > 0) && cg != null && cg >= 5 && !(eps < 0); v2 = `${H.length} वर्ष ${H.every(x => x.v > 0) ? 'सधैँ नाफा' : 'कुनै वर्ष घाटा'}, EPS वृद्धि वार्षिक ${n1(cg)}% (चाहिने ≥ 5%)` }
  else if (H.length === 2) { ok2 = H.every(x => x.v > 0) && H[1].v >= H[0].v && !(eps < 0); v2 = `२ वर्षको EPS: ${H.map(x => x.y + ' ' + n1(x.v)).join(' → ')} (घटेको हुनु हुँदैन)` }
  else if (r.epsL != null && r.epsQ != null) { ok2 = r.epsL > 0 && r.epsQ >= 0.9 * r.epsL; v2 = `पछिल्लो वार्षिक EPS ${n1(r.epsL)} → चालु (वार्षिकीकृत) ${n1(r.epsQ)}` }
  else { ok2 = eps != null && eps > 0; v2 = eps == null ? 'EPS तथ्याङ्क छैन; पास मानिएन' : `एक अवधिको EPS मात्र (${n1(eps)}); ${eps > 0 ? 'नाफामा भएकाले पास' : 'घाटामा'}` }
  const c2 = C('२. आम्दानीको स्थिरता र वृद्धि', ok2, v2);
  // ३. वित्तीय बल
  let ok3, v3;
  if (fin && (r.car != null || r.npl != null)) { ok3 = (r.car == null || r.car >= 11) && (r.npl == null || r.npl <= 5); v3 = `${r.car != null ? `CAR ${n1(r.car)}% (≥ 11%)` : 'CAR छैन'}, ${r.npl != null ? `NPL ${n2(r.npl)}% (≤ 5%)` : 'NPL छैन'}` }
  else if (!fin && (r.de != null || r.cr != null)) { ok3 = (r.de == null || r.de <= 1) && (r.cr == null || r.cr >= 1.5); v3 = `D/E ${n2(r.de)} (≤ 1), current ratio ${n2(r.cr)} (≥ 1.5)` }
  else { ok3 = r.bvps != null && r.bvps >= 100 && !(eps < 0); v3 = r.bvps == null ? 'नेटवर्थ तथ्याङ्क छैन; पास मानिएन' : `${fin ? 'CAR/NPL' : 'ऋण अनुपात'} नभएकाले प्रतिशेयर नेटवर्थ हेरिएको: रु. ${n1(r.bvps)} (≥ 100 = जगेडा धनात्मक)${eps < 0 ? '; तर घाटामा' : ''}` }
  const c3 = C('३. वित्तीय बल', ok3, v3);
  // ४. लाभांश
  const paid = D.filter(x => x.v && x.v !== '0').length, cash = D.filter(x => /C/.test(x.v)).length;
  const c4 = C('४. लाभांश अनुशासन (जानकारी मात्र)', D.length ? paid / D.length >= 0.7 : false, D.length ? `${D.length} वर्षको रेकर्डमा ${paid} वर्ष लाभांश (चाहिने ≥ 70%), नगद ${cash} वर्ष` : 'लाभांशको कुनै रेकर्ड छैन; पास मानिएन');
  // ५. व्यवस्थापन र सुशासन (सूचकबाट)
  const yr = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10), rights = NEWS.filter(n => n.symbol === s.sym && /right|fpo/i.test(n.type + ' ' + n.title) && n.date >= yr);
  const lastDiv = D.length ? D.at(-1) : null, g5 = [], b5 = [];
  roe != null && sRoe != null && roe >= sRoe ? g5.push(`ROE क्षेत्रको median भन्दा माथि`) : b5.push(roe == null ? 'ROE नापिएन' : `ROE ${sN} को median (${n1(sRoe)}%) भन्दा कम`);
  if (fin && r.npl != null) (r.npl <= 5 ? g5 : b5).push(`NPL ${n2(r.npl)}%`);
  lastDiv && lastDiv.v !== '0' ? g5.push(`पछिल्लो वर्ष (${lastDiv.y}) लाभांश दिएको`) : b5.push(lastDiv ? `पछिल्लो वर्ष (${lastDiv.y}) लाभांश छैन` : 'लाभांश रेकर्ड छैन');
  rights.length ? b5.push(`१ वर्षभित्र हकप्रद/FPO (${rights[0].date})`) : g5.push('१ वर्षभित्र हकप्रद/FPO छैन');
  const c5 = C('५. व्यवस्थापन र सुशासन (सूचक)', b5.length === 0, [...g5.map(x => '✔ ' + x), ...b5.map(x => '✘ ' + x)].join('; '));
  // ६. उचित मूल्य
  const pe = r.pe, sPe = SECPE[grp] ?? PE_ALL;
  const c6 = C('६. उचित मूल्य', pe != null && pe <= sPe && 100 / pe > FD_RATE, pe == null ? (eps < 0 ? 'घाटामा — P/E अर्थहीन' : 'P/E निकाल्न मिलेन') : `P/E ${n1(pe)} (${sN} को median ${n1(sPe)}), earnings yield ${n1(100 / pe)}% बनाम FD ${FD_RATE}%`);
  // ७. सुरक्षाको सीमा
  const c7 = C('७. सुरक्षाको सीमा', !gn ? false : c <= 0.75 * gn ? true : c <= gn ? 'part' : false, !gn ? 'Graham number निकाल्न मिलेन (घाटा वा नेटवर्थ छैन)' : c <= 0.75 * gn ? `मूल्य Graham number (रु. ${n1(gn)}) भन्दा ${n0((1 - c / gn) * 100)}% तल — पूरा किन्न मिल्ने` : c <= gn ? `मूल्य Graham number (रु. ${n1(gn)}) भन्दा ${n0((1 - c / gn) * 100)}% मात्र तल — किस्तामा` : `मूल्य Graham number (रु. ${n1(gn)}) भन्दा ${n0((c / gn - 1) * 100)}% माथि`);
  const L7 = [c1, c2, c3, c4, c5, c6, c7], ok = i => L7[i].ok;
  const T = L7.filter(x => x.ok === true).length, F = L7.filter(x => x.ok === false).length, P = L7.filter(x => x.ok === 'part').length;
  // 2026-12-15: लाभांश नियम (४) जानकारी मात्र — backtest 2018–26 मा लाभांश दिने शेयरले १ वर्षमा बजारभन्दा कम गरे (research/basic7_dividend.js)
  const qual = [0, 1, 2, 4].every(i => ok(i) === true);
  const verdict = eps < 0 || ok(1) === false || ok(2) === false ? 'avoid' : qual && ok(5) && ok(6) ? 'invest' : qual ? 'watch' : 'no';
  const VT = { invest: 'लगानी योग्य', watch: 'निगरानी (राम्रो कम्पनी, मूल्य पर्खने)', avoid: 'टाढा रहने', no: 'अहिले योग्य छैन' }[verdict];
  const nm = x => x.k.replace(/^\S+ /, ''), failN = L7.filter((x, j) => j !== 3 && x.ok !== true).map(nm).join(', ');
  const why = verdict === 'avoid' ? `${eps < 0 ? 'कम्पनी घाटामा; ' : ''}${[1, 2].filter(i => ok(i) === false).map(i => nm(L7[i])).join(', ') || 'आम्दानी'} कमजोर भएकाले टाढा रहनु राम्रो।`
    : verdict === 'invest' ? (ok(6) === 'part' ? 'व्यवसायका चार नियम (लाभांशबाहेक) र उचित मूल्य पूरा; सुरक्षाको सीमा आंशिक भएकाले किस्तामा किन्ने।' : 'लाभांशबाहेकका छवटै नियम पूरा: लामो अवधिका लागि लगानी योग्य।')
    : verdict === 'watch' ? `व्यवसायका चार नियम (लाभांशबाहेक) पूरा, तर ${[5, 6].filter(i => !ok(i)).map(i => nm(L7[i])).join(' र ')} पूरा छैन; मूल्य घटेपछि किन्ने विचार गर्नुहोस्।`
    : `पूरा नभएका नियम: ${failN}।`;
  return { list: L7, pass: T, fail: F, part: P, unk: 0, verdict, vt: VT, why };
}
// ---------- Wyckoff चरण ----------
function phaseOf(s) {
  const H = s.hist, C = H.map(r => r[4]), V = H.map(r => r[5]), i = C.length - 1; if (i < 252) return null;
  const ma = (n, k = i) => C.slice(k - n + 1, k + 1).reduce((a, b) => a + b, 0) / n, m50 = ma(50), m200 = ma(200), m200p = ma(200, i - 20), hi52 = Math.max(...C.slice(i - 249)), lo52 = Math.min(...C.slice(i - 249));
  const W = C.slice(i - 59), rng = (Math.max(...W) / Math.min(...W) - 1) * 100, r250 = (C[i] / C[i - 249] - 1) * 100, r120 = (C[i] / C[i - 120] - 1) * 100;
  let obv = 0; const O = [0]; for (let k = i - 60; k <= i; k++) { obv += C[k] > C[k - 1] ? V[k] : C[k] < C[k - 1] ? -V[k] : 0; O.push(obv) } const obvUp = O.at(-1) > O[O.length - 21];
  const f = flowsBy[s.sym], b = BR?.stocks?.[s.sym]?.last5, cmf = f?.cmf5, asym = b?.asym;
  const flowIn = [obvUp, cmf != null && cmf > 0, asym != null && asym >= 3].filter(Boolean).length, flowOut = [!obvUp, cmf != null && cmf < 0, asym != null && asym <= -3].filter(Boolean).length;
  const R = [`60 दिनको दायरा ${n0(rng)}%`, `52 हप्ते उच्चबाट ${n0((C[i] / hi52 - 1) * 100)}%`, `1 वर्षमा ${p(r250, 0)}`, `OBV 20 दिनमा ${obvUp ? 'बढ्दो' : 'घट्दो'}`];
  if (cmf != null) R.push(`CMF (5 दिन) ${n2(cmf)}`); if (asym != null) R.push(`ब्रोकर खरिद-बिक्री केन्द्रीकरण ${asym > 0 ? '+' : ''}${n1(asym)}`);
  let ph;
  if (rng <= 18 && C[i] < 0.8 * hi52 && flowIn >= 2) ph = 'acc';
  else if (rng <= 18 && (r250 > 30 || C[i] >= 0.85 * hi52) && flowOut >= 2) ph = 'dist';
  else if (C[i] > m200 && m200 > m200p && C[i] > m50 && C[i] >= 0.85 * hi52) ph = 'up';
  else if (C[i] < m200 && m200 < m200p && C[i] < m50) ph = 'down';
  else ph = 'mix';
  const TXT = { acc: 'Accumulation (सङ्कलन)', dist: 'Distribution (वितरण)', up: 'Markup (उकालो)', down: 'Markdown (ओरालो)', mix: 'संक्रमण / अस्पष्ट' };
  const WHY = { acc: 'लामो गिरावटपछि मूल्य साँघुरो दायरामा छ र पैसाको प्रवाह (OBV/CMF/ब्रोकर) भित्र आउँदैछ — ठूला लगानीकर्ताले बिस्तारै किनिरहेको हुन सक्छ।',
    dist: 'उल्लेख्य वृद्धिपछि मूल्य उच्च स्तरमा अड्किएको छ तर पैसाको प्रवाह बाहिर जाँदैछ — ठूला लगानीकर्ताले बिस्तारै बेचिरहेको हुन सक्छ।',
    up: 'मूल्य 50 र 200 दिने औसतमाथि, 200 MA उक्लँदो र 52 हप्ते उच्च नजिक — उकालो प्रवृत्ति चलिरहेको छ।',
    down: 'मूल्य 50 र 200 दिने औसततल र 200 MA ओर्लँदो — ओरालो प्रवृत्ति चलिरहेको छ।', mix: 'प्रवृत्ति र पैसाको प्रवाहले स्पष्ट चरण देखाउँदैनन्।' };
  const NEXT = { acc: 'NEPSE मा लामो समय साँघुरो दायरा (squeeze) पछि 6–12 महिनामा शेयरले बजारभन्दा औसत +2 देखि +5% गरेका छन् (backtest)। तर accumulation को पुष्टि दायरा माथि volume सहित निस्किएपछि मात्र हुन्छ।',
    dist: 'NEPSE मा ठूलो वृद्धि (6 महिनामा 50%+) पछि शेयर 3–6 महिनामा बजारभन्दा −2.5 देखि −7% कमजोर भएका छन्। दायरा तल झरे markdown सुरु हुन सक्छ।',
    up: '52 हप्ते उच्च नजिकका शेयरले अर्को 2–4 हप्तामा बजारभन्दा औसत +0.8% गरेका छन्; 20 EMA तल बन्द भए उकालो कमजोर भएको सङ्केत।',
    down: 'ओरालो प्रवृत्तिमा "सस्तो भयो" भनेर किन्नु जोखिमपूर्ण; 200 MA माथि फर्किएपछि मात्र विचार गर्नुहोस्।', mix: 'स्पष्ट चरण नबनेसम्म निर्णय Graham र किन्ने समयको सङ्केतबाट गर्नुहोस्।' };
  return { ph, txt: TXT[ph], why: WHY[ph], next: NEXT[ph], facts: R };
}
// ---- "मेरो ७ प्राविधिक नियम" (user's own short/medium-term checklist; research/seven_tech.js: worked 2024–26, failed 2018–23) ----
// ---------- बजार अवस्था: Uptrend / Sideways / Downtrend (research: claude/bajar-awastha-regime-backtest-2026-12-10.md) ----------
// UP = सूचक 200 MA माथि र 200 MA 20 दिनमा +1% भन्दा बढी; DOWN = 200 MA तल र −1% भन्दा बढी झर्दो; बाँकी SIDE।
// Sideways भित्र NEPSE को 60 दिने दायरामा स्थान: तल्लो 1/3 भए अर्को 60 दिन बजार +7.9% (2018–23) / +6.0% (2024–26) — दुवै अवधिमा टिकेको उम्मेदवार।
// क्षेत्रको अवस्था दुवै अवधिमा स्थिर नभएकाले जानकारी मात्र (claude/sector-awastha-regime-2026-12-10.md)।
const readIHc = nm => { const f = path.join(DATA, 'index_hist', nm + '.csv'); if (!fs.existsSync(f)) return null;
  return fs.readFileSync(f, 'utf8').trim().split(/\r?\n/).slice(1).map(l => l.split(',')).map(r => [r[0], +r[4]]).filter(r => r[1] > 0) };
const regAt = (C, i) => { const m = smaAt(C, 200, i), mp = smaAt(C, 200, i - 20); if (m == null || mp == null) return null; const sl = (m / mp - 1) * 100;
  return C[i] > m && sl > 1 ? 'UP' : C[i] < m && sl < -1 ? 'DOWN' : 'SIDE' };
function regimeOf(H) {
  if (!H || H.length < 221) return null; const C = H.map(r => r[1]), i = C.length - 1, c = C[i], reg = regAt(C, i);
  const m = smaAt(C, 200, i), sl = (m / smaAt(C, 200, i - 20) - 1) * 100, w = C.slice(-60), hi = Math.max(...w), lo = Math.min(...w), pos = hi > lo ? (c - lo) / (hi - lo) : 0.5;
  let k = i; while (k > 220 && regAt(C, k - 1) === reg) k--;
  const zone = pos < 1 / 3 ? 'low' : pos > 2 / 3 ? 'high' : 'mid';
  const view = reg === 'UP' ? 'fav' : reg === 'DOWN' ? 'unf' : zone === 'low' ? 'fav' : zone === 'high' ? 'caution' : 'neu';
  return { reg, zone, view, pos: +pos.toFixed(2), c, ma200: +m.toFixed(2), ma50: +smaAt(C, 50, i).toFixed(2), slope: +sl.toFixed(2), hi60: hi, lo60: lo,
    lowLine: +(lo + (hi - lo) / 3).toFixed(2), highLine: +(lo + 2 * (hi - lo) / 3).toFixed(2), since: H[k][0], date: H[i][0] } }
const REGNP = { UP: 'Uptrend (उकालो)', SIDE: 'Sideways (दायराभित्र)', DOWN: 'Downtrend (ओरालो)' }, ZONENP = { low: 'तल्लो भाग', mid: 'बीच', high: 'माथिल्लो भाग' };
const VIEWNP = { fav: 'अनुकूल', neu: 'तटस्थ', caution: 'सावधान', unf: 'प्रतिकूल' };
const SECIDX = { 'Commercial Banks': 'BANKING', 'Development Banks': 'DEVBANK', 'Finance': 'FINANCE', 'Hotels And Tourism': 'HOTELS', 'Hydro Power': 'HYDROPOWER', 'Investment': 'INVESTMENT',
  'Life Insurance': 'LIFEINSU', 'Manufacturing And Processing': 'MANUFACTURE', 'Microfinance': 'MICROFINANCE', 'Non Life Insurance': 'NONLIFEINSU', 'Others': 'OTHERS', 'Tradings': 'TRADING' };
const REGIME = (() => { const nep = regimeOf(readIHc('NEPSE')); if (!nep) return null;
  nep.txt = nep.reg === 'UP' ? 'बजार Uptrend मा — प्राविधिक ७ का Buy सङ्केत प्रयोग गर्न मिल्ने।'
    : nep.reg === 'DOWN' ? 'बजार Downtrend मा — नयाँ खरिदमा सावधानी। ऐतिहासिक रूपमा 60 दिनमा औसत −0.9%।'
    : `बजार ${nep.since} देखि Sideways मा, 60 दिने दायराको ${ZONENP[nep.zone]} (${Math.round(nep.pos * 100)}%) मा। ` +
      (nep.zone === 'low' ? 'दायराको तल्लो भाग — ऐतिहासिक रूपमा अनुकूल (अर्को 60 दिन बजार +6–8%)।' : nep.zone === 'high' ? 'दायराको माथिल्लो भाग — सावधान; ऐतिहासिक नतिजा मिश्रित।' : `तटस्थ; अनुकूल क्षेत्र NEPSE ${n0(nep.lowLine)} भन्दा तल।`);
  const sectors = {}; for (const [sec, nm] of Object.entries(SECIDX)) { const r = regimeOf(readIHc(nm)); if (r) sectors[sec] = { reg: r.reg, zone: r.zone, pos: r.pos, since: r.since } }
  return { nepse: nep, sectors } })();
const EWUP = (() => { const by = {}; for (const t of L.stocks) { const H = t.hist || []; for (let i = 1; i < H.length; i++) { const r = H[i][4] / H[i - 1][4] - 1; if (!isFinite(r) || Math.abs(r) > 0.2) continue; const o = (by[H[i][0]] ??= [0, 0]); o[0] += r; o[1]++ } }
  const D = Object.keys(by).sort(); let lv = 1; const I = D.map(d => { const o = by[d]; if (o[1] >= 20) lv *= 1 + o[0] / o[1]; return lv });
  const n = I.length; if (n < 200) return null; return I[n - 1] > sum(I.slice(n - 200)) / 200 })();
function tech7(s) {
  const H = s.hist || [], C = H.map(r => r[4]), n = C.length, i = n - 1; if (n < 130) return null;
  const c = C[i], e20 = emaArr(C, 20), s50 = smaAt(C, 50, i), s200 = n >= 200 ? smaAt(C, 200, i) : null;
  const to20 = sum(H.slice(-20).map(r => r[4] * r[5])) / 20, hi = Math.max(...C.slice(-250)), r20 = c / C[i - 20] - 1, r120 = c / C[i - 120] - 1;
  const bw = k => { const w = C.slice(k - 19, k + 1), m = sum(w) / 20, sd = Math.sqrt(sum(w.map(x => (x - m) ** 2)) / 20); return 4 * sd / m };
  let bmin = Infinity; for (let k = i - 119; k <= i; k++) if (k >= 19) bmin = Math.min(bmin, bw(k));
  const rng = Math.max(...C.slice(-60)) / Math.min(...C.slice(-60)) - 1, conc = BR?.stocks?.[s.sym]?.last5?.conc;
  // २०० दिनको डाटा नभए उपलब्ध दिनमै नाप्ने (लामो औसत = n−20 दिन, मध्यम = त्यसको ७५%), कोष्ठकमा चेतावनी
  const short = n < 220, lenL = short ? Math.min(200, n - 20) : 200, lenM = short ? Math.round(lenL * 0.75) : 150;
  const sL = smaAt(C, lenL, i), sM = smaAt(C, lenM, i), sLp = smaAt(C, lenL, i - 20), lo = Math.min(...C.slice(-250));
  const wn = short ? ` (⚠ २०० दिनको डाटा छैन: उपलब्ध ${n} दिनको आधारमा, ${lenL} र ${lenM} दिने औसत)` : '';
  const s150 = sM;
  const TT7 = c > sM && c > sL && sM > sL && sL > sLp && s50 > sM && c >= 1.3 * lo && c >= 0.75 * hi;
  const ph = (() => { try { return phaseOf(s)?.ph } catch { return null } })(), bsig = BR?.stocks?.[s.sym]?.persist?.sig;
  const PHN = { acc: 'Accumulation (सञ्चय)', up: 'Markup (उकालो)', dist: 'Distribution (वितरण)', down: 'Markdown (ओरालो)', mix: 'मिश्रित' };
  const ph5 = bsig === 'dist' ? { ok: false, v: `ब्रोकर: केन्द्रित बिक्री (पछिल्ला ५ दिन शीर्ष-५ खुद बिक्री ≥ २०%)${ph ? '; चरण ' + PHN[ph] : ''}` }
    : ph ? { ok: ph === 'acc' || ph === 'up' || (ph === 'mix' && bsig === 'acc'), v: `चरण ${PHN[ph]}${bsig === 'acc' ? '; ब्रोकर शान्त सञ्चय' : ''} (Accumulation/Markup ✔, Distribution/Markdown ✘, मिश्रित भए ब्रोकर सञ्चय चाहिन्छ)` }
    : { ok: bsig === 'acc' || (conc != null && conc > -20 && s50 != null && c > s50), v: `१ वर्षको इतिहास नभएकाले चरण निकालिएन; ${bsig === 'acc' ? 'ब्रोकर शान्त सञ्चय' : conc != null ? `५ दिन शीर्ष-५ खुद ${conc >= 0 ? 'खरिद' : 'बिक्री'} ${n1(Math.abs(conc))}%, मूल्य ५० MA ${c > s50 ? 'माथि' : 'तल'}` : 'ब्रोकर तथ्याङ्क छैन; मूल्य ५० MA ' + (s50 != null && c > s50 ? 'माथि' : 'तल')}` };
  const L7 = [
    { k: '१. पर्याप्त कारोबार', ok: to20 >= 2e6, v: `२० दिनको औसत Rs ${n1(to20 / 1e5)} लाख (चाहिने ≥ २० लाख)` },
    { k: '२. प्रवृत्ति माथि', ok: e20[i] > e20[i - 5] && c > sL, v: `EMA20 ${e20[i] > e20[i - 5] ? 'उक्लँदो' : 'झर्दो'}, मूल्य ${lenL} MA (${n1(sL)}) ${c > sL ? 'माथि' : 'तल'}${wn}` },
    { k: '३. Trend Template (मिनर्भिनी)', ok: TT7, v: `MA ५०/${lenM}/${lenL} = ${n1(s50)}/${n1(sM)}/${n1(sL)}; ${lenL} MA ${sL > sLp ? 'उक्लँदो' : 'झर्दो'}; ${short ? n + ' दिनको' : '५२ हप्ते'} न्यूनबाट ${p((c / lo - 1) * 100, 0)}, उच्चबाट ${p((c / hi - 1) * 100, 0)}${wn}` },
    { k: '४. धेरै बढिसकेको छैन', ok: r20 < 0.10 && r120 < 0.30, v: `१ महिना ${p(r20 * 100)}, ६ महिना ${p(r120 * 100)} (सीमा +१०% / +३०%)` },
    { k: '५. ब्रोकर/बजार चरण (Wyckoff)', ok: ph5.ok, v: ph5.v },
    { k: '६. शान्त / सङ्कुचित', ok: bw(i) <= 1.25 * bmin || rng < 0.20, v: `Bollinger चौडाइ ${n1(bw(i) * 100)}% (६ महिनाको न्यून ${n1(bmin * 100)}%), ३ महिनाको दायरा ${n1(rng * 100)}%` },
    // 2026-12-15: backtest गरिएकै रूपमा फर्काइयो (research/tech7_ablation.js, research/tech7_long.js): NEPSE Downtrend नियमले 2025–26 मा कुनै शेयर छाँटेन, र 2018–26 मा यो रूपभन्दा कमजोर।
    EWUP != null ? { k: '७. बजार अनुकूल', ok: EWUP, v: `सबै शेयरको औसत आफ्नो 200 दिने औसत ${EWUP ? 'माथि' : 'तल'}${REGIME ? `; NEPSE: ${REGNP[REGIME.nepse.reg]} (जानकारी मात्र)` : ''}` }
      : REGIME ? { k: '७. बजार Downtrend मा छैन', ok: REGIME.nepse.reg !== 'DOWN', v: `सबै शेयरको औसत निकाल्न डाटा अपुग; NEPSE: ${REGNP[REGIME.nepse.reg]} (Downtrend मा मात्र ✘)` }
      : { k: '७. बजार अनुकूल', ok: null, v: 'बजार डाटा अपुग' }];
  const pass = L7.filter(x => x.ok === true).length, unk = L7.filter(x => x.ok == null).length;
  const status = pass === 7 ? 'buy' : s50 != null && c >= s50 ? 'hold' : 'sell';
  const txt = status === 'buy' ? 'Buy — सातै नियम पूरा। ५० MA (' + n1(s50) + ') तल बन्द नभएसम्म होल्ड।'
    : status === 'hold' ? `Hold — ${pass}/7 नियम पूरा; नयाँ खरिद होइन, तर मूल्य ५० MA (${n1(s50)}) माथि भएकाले भएको शेयर राख्न मिल्छ।`
    : `बिक्री विचार — मूल्य ५० MA (${n1(s50)}) तल बन्द भयो (${pass}/7 नियम पूरा)।`;
  const sr = REGIME?.sectors?.[sectorOf[s.sym]], sec = sr ? { name: secNp(sectorOf[s.sym]), reg: sr.reg, zone: sr.zone, since: sr.since } : null;
  return { list: L7, pass, unk, status, txt, s50: s50 == null ? null : +s50.toFixed(2), sec } }
// ---------- मिनर्भिनी NEPSE संस्करण (research: claude/minervini-nepse-backtest-2026-12-06.md) ----------
// Buy = गुणस्तर (Graham-lite, उपलब्ध तथ्याङ्कमा) ✔ + तरल + बेच्ने/नकिन्ने सङ्केत छैन + [बाटो क: Trend Template + साँघुरो (RS ले थप फाइदा नदिएकाले जानकारी मात्र)] वा [बाटो ख: ब्रोकर शान्त सञ्चय]
// Backtest 2025 / 2026 (60 दिन, बजारभन्दा): बाटो क +4.0% / +5.7%, बाटो ख +1.9% / +1.8%। Sell नियम backtest गरिएको छैन (जोखिम नियम)।
// तथ्याङ्क नभए खाली नछोड्ने: जुन उपलब्ध छ त्यसैमा निर्णय, आधार v मा लेखिन्छ।
const RS126 = (() => { const a = []; for (const t of L.stocks) { const C = (t.hist || []).map(r => r[4]), i = C.length - 1; if (i < 126) continue; const to = sum((t.hist).slice(-20).map(r => r[4] * r[5])) / 20; if (to < 5e5) continue; a.push([t.sym, C[i] / C[i - 126] - 1]) }
  a.sort((x, y) => x[1] - y[1]); const o = {}; a.forEach(([s], k) => o[s] = a.length > 1 ? k / (a.length - 1) * 100 : 50); return o })();
const PE_ALL = median(L.stocks.map(t => { try { return fundRow(t.sym, t.c)?.pe } catch { return null } }).filter(x => x > 0 && x < 200));
function mvNep(s) {
  const H = s.hist || [], n = H.length, i = n - 1; if (n < 60) return null;
  const C = H.map(r => r[4]), Hi = H.map(r => r[2]), Lo = H.map(r => r[3]), c = C[i];
  const ma = k => n >= k ? smaAt(C, k, i) : null, m50 = ma(50), m150 = ma(150), m200 = ma(200), m200p = n >= 220 ? smaAt(C, 200, i - 20) : null;
  const W = Math.min(250, n), C52 = C.slice(-W), hi = Math.max(...C52), lo = Math.min(...C52), loI = n - W + C52.lastIndexOf(lo);
  let pv = 0, vv = 0; for (let j = loI; j <= i; j++) { pv += (Hi[j] + Lo[j] + C[j]) / 3 * H[j][5]; vv += H[j][5] } const avwap = vv ? pv / vv : c;
  const rg = (a, b) => { const h = Math.max(...Hi.slice(a, b + 1)), l = Math.min(...Lo.slice(a, b + 1)); return (h - l) / h };
  const r20 = rg(i - 19, i), r60 = rg(i - 59, i), to20 = sum(H.slice(-20).map(r => r[4] * r[5])) / 20;
  const per = BR?.stocks?.[s.sym]?.persist, bsig = per?.sig || null;
  const L7 = [], A = (g, k, ok, v) => L7.push({ g, k, ok, v });
  // गुणस्तर (Graham-lite)
  const r = (() => { try { return fundRow(s.sym, c) } catch { return null } })(), grp = r?.F?.group || sectorOf[s.sym] || '';
  const eps = r?.eps ?? r?.epsQ ?? r?.epsL ?? null;
  A('q', 'नाफामा', eps == null ? false : eps > 0, eps == null ? 'EPS तथ्याङ्क नै छैन; पास मानिएन' : `EPS ${n2(eps)}${r?.epsBasis ? ' (' + r.epsBasis + ')' : ''}`);
  const hs = r?.hist || []; let prev = null, cur = null, basis = '';
  if (hs.length >= 2) { prev = hs.at(-2).v; cur = hs.at(-1).v; basis = `${hs.at(-2).y} → ${hs.at(-1).y}` }
  else if (r?.epsL != null && r?.epsQ != null) { prev = r.epsL; cur = r.epsQ; basis = 'पछिल्लो वार्षिक → चालु त्रैमासिक (वार्षिकीकृत)' }
  A('q', 'EPS घटेको छैन', prev == null ? (eps != null && eps > 0) : cur >= 0.9 * prev, prev == null ? (eps > 0 ? 'तुलना गर्ने अघिल्लो EPS छैन; नाफामा भएकाले पास' : 'तुलना गर्ने अघिल्लो EPS छैन र नाफामा छैन') : `${n2(prev)} → ${n2(cur)} (${basis}; १०% सम्म झर्दा पास)`);
  const sm = SECPE[grp] ?? PE_ALL, pe = r?.pe ?? (eps > 0 ? c / eps : null);
  A('q', 'P/E क्षेत्रको median भन्दा कम', pe == null ? false : pe <= sm, pe == null ? 'P/E निकाल्न मिलेन (घाटा वा EPS छैन)' : `P/E ${n1(pe)}; ${SECPE[grp] != null ? secNp(grp) + ' को' : 'सबै शेयरको'} median ${n1(sm)}`);
  const risk = r?.npl != null && r.npl >= 10;
  A('q', 'गम्भीर जोखिम छैन (NPL < 10%)', !risk, r?.npl != null ? `NPL ${n2(r.npl)}%` : 'NPL लागू नहुने वा तथ्याङ्क छैन; अरू जोखिम देखिएन');
  // प्राविधिक
  A('t', 'पर्याप्त कारोबार', to20 >= 5e5, `२० दिनको औसत Rs ${n1(to20 / 1e5)} लाख (चाहिने ≥ ५ लाख)`);
  const TT = m50 != null && m150 != null && m200 != null && c > m150 && c > m200 && m150 > m200 && (m200p == null || m200 > m200p) && m50 > m150 && c >= 1.3 * lo && c >= 0.75 * hi;
  A('a', 'Trend Template', TT, m200 == null ? `२०० दिनको इतिहास छैन (${n} दिन); उपलब्ध ${n} दिनमा ५० MA ${m50 != null && c > m50 ? 'माथि' : 'तल'}, तर पूरा जाँच नभएकाले पास मानिएन` : `मूल्य ${n1(c)}; MA ५०/१५०/२०० = ${n1(m50)}/${n1(m150)}/${n1(m200)}; २०० MA ${m200p == null || m200 > m200p ? 'उक्लँदो' : 'झर्दो'}; ५२ हप्ते न्यूनबाट ${p((c / lo - 1) * 100, 0)}, उच्चबाट ${p((c / hi - 1) * 100, 0)}`);
  const rs = RS126[s.sym];
  A('i', 'Relative Strength (जानकारी मात्र)', rs != null && rs >= 70, rs == null ? (n < 127 ? `६ महिनाको इतिहास छैन; ${n} दिनमा ${p((c / C[0] - 1) * 100, 0)}` : 'कारोबार कम भएकाले RS सूचीमा छैन') : `६ महिना ${p((c / C[i - 126] - 1) * 100, 0)}; RS ${n0(rs)}`);
  const tight = n >= 60 && r20 < 0.10 && r20 < 0.6 * r60;
  A('a', 'मूल्य साँघुरिएको', tight, `२० दिनको दायरा ${n1(r20 * 100)}%, ६० दिनको ${n1(r60 * 100)}% (चाहिने: १०% भित्र र ६० दिनेको ६०% भन्दा कम)`);
  A('b', 'ब्रोकर शान्त सञ्चय', bsig === 'acc', per ? `${per.n} floorsheet दिनमा प्रमुख खरिदकर्ता ${per.buyer ? per.buyer.days + ' दिन शीर्ष-५ मा' : 'छैन'}, २० दिन मूल्य ${per.r20 == null ? '–' : p(per.r20)}` : 'ब्रोकर तथ्याङ्क छैन; पास मानिएन');
  const dist = bsig === 'dist', below = c < avwap;
  A('x', 'केन्द्रित ब्रोकर बिक्री छैन', !dist, per?.c5 != null ? `पछिल्ला ५ दिन शीर्ष-५ खुद ${per.c5 >= 0 ? 'खरिद' : 'बिक्री'} ${n1(Math.abs(per.c5))}% (बिक्री २०%+ भए ✘)` : 'ब्रोकर तथ्याङ्क छैन; बिक्री दबाब देखिएन');
  A('x', '५२ हप्ते न्यूनदेखिको AVWAP माथि', !below, `AVWAP ${n1(avwap)}, मूल्य ${n1(c)}`);
  const ok = g => L7.filter(x => x.g === g).every(x => x.ok);
  const qual = ok('q'), liq = to20 >= 5e5, clean = ok('x'), routeA = ok('a'), routeB = ok('b');
  const buy = qual && liq && clean && (routeA || routeB);
  const loss = eps != null && eps < 0;
  const why = [];
  if (loss) why.push('कम्पनी घाटामा'); if (risk) why.push('NPL १०% वा बढी');
  if (m200 != null && c < m200) why.push(`मूल्य २०० MA (${n1(m200)}) तल`); else if (m200 == null && m50 != null && c < m50) why.push(`२०० दिनको इतिहास नभएकाले ५० MA (${n1(m50)}) तल`);
  if (dist && m50 != null && c < m50) why.push('केन्द्रित ब्रोकर बिक्री र मूल्य ५० MA तल');
  const status = buy ? 'buy' : why.length ? 'sell' : 'hold';
  const route = buy ? [routeA && 'क: Trend Template + साँघुरो', routeB && 'ख: ब्रोकर शान्त सञ्चय'].filter(Boolean).join(' र ') : null;
  const miss = L7.filter(x => (x.g === 'q' || x.g === 'x' || x.k === 'पर्याप्त कारोबार') && !x.ok).map(x => x.k);
  const stop = c * 0.9;
  const txt = status === 'buy' ? `Buy — बाटो ${route}। किनेको मूल्यबाट १०% तल (आजको मूल्यमा रु. ${n1(stop)}) बन्द भए बेच्ने; नत्र करिब ६० कारोबार दिन होल्ड।`
    : status === 'sell' ? `Sell — ${why.join('; ')}। राखेको भए बेच्ने विचार; नयाँ खरिद नगर्ने।`
    : `Hold — नयाँ खरिदको सर्त पूरा छैन${miss.length ? ' (' + miss.join(', ') + ')' : routeA || routeB ? '' : ' (बाटो क वा ख कुनै पूरा छैन)'}; बेच्ने सङ्केत पनि छैन, भएको शेयर राख्न मिल्छ।`;
  return { list: L7, status, txt, route, qual, routeA, routeB, why, rs: rs == null ? null : Math.round(rs), m50: m50 == null ? null : +m50.toFixed(2), m200: m200 == null ? null : +m200.toFixed(2) } }
function signals(s, tech, fund, seven, t7) {
  const sw = swingNow(s), md = modelSig(s), mst = STK[tech.stance];
  // किन्ने समय = Murphy (2-day confirmed) + probability model: Buy when Murphy favourable and the model is not Sell; Sell when the model says Sell
  const m1 = rawPast(s, 1), m2 = rawPast(s, 2), muC = m1 == null || mst === m1 ? mst : m1 === m2 ? m1 : 'neu';
  const fin = (mu, ml) => ml == null ? mu : mu === 'fav' && ml !== 'sell' ? 'fav' : ml === 'sell' ? 'unf' : 'neu';
  const raw = fin(mst, md?.raw), r1 = null, r2 = null;
  let st = fin(muC, md?.lab), pending = st !== raw;
  // Buy filters proven in research/multi_horizon.js + record_backfill.js (2024-10 → 2026-11, 20 days: Buy +0.59% → filtered +0.89% → ★ +1.9%)
  const Hc = s.hist.map(r => r[4]), ix = Hc.length - 1, r6 = ix >= 120 ? (Hc[ix] / Hc[ix - 120] - 1) * 100 : 0, v20p = s.hist.slice(ix - 20, ix).reduce((a, r) => a + r[5], 0) / 20, spike = s.hist[ix][5] > 2 * v20p;
  const bw = k => { const W = Hc.slice(k - 19, k + 1), m = W.reduce((a, b) => a + b, 0) / 20; return Math.sqrt(W.reduce((a, b) => a + (b - m) ** 2, 0) / 20) * 4 / m };
  let bmin = Infinity; if (ix >= 140) for (let k = ix - 119; k <= ix; k++) bmin = Math.min(bmin, bw(k)); const sq = ix >= 140 && bw(ix) <= bmin * 1.1;
  const m200 = ix >= 200 ? Hc.slice(ix - 199).reduce((a, b) => a + b, 0) / 200 : null, near = ix >= 250 && Hc[ix] >= 0.95 * Math.max(...Hc.slice(ix - 249)) && m200 && Hc[ix] > m200;
  let filt = null; if (st === 'fav' && r6 > 50) { st = 'neu'; filt = `6 महिनामा ${n0(r6)}% बढिसकेकाले Buy बाट Hold मा झारिएको (ठूला विजेता पछि कमजोर हुन्छन्)` } else if (st === 'fav' && spike && !sq) { st = 'neu'; filt = 'आज volume औसतको 2 गुणाभन्दा बढी भएकाले Buy बाट Hold मा झारिएको (त्यस्ता शेयर 1–2 हप्ता कमजोर रहन्छन्)' }
  const star = false && (near || sq), starWhy = star ? (near ? '52 हप्ते उच्च नजिक र 200 MA माथि' : 'Bollinger squeeze (लामो समय शान्त)') : null;
  // 2026-12-06: निर्णय अब "मेरो आधारभूत ७" (दीर्घकालीन) र "मेरो प्राविधिक ७" (छोटो–मध्यम) बाट। Graham र मोडेल जानकारी मात्र।
  const lt = seven ? { invest: 'buy', watch: 'watch', no: 'no', avoid: 'sell' }[seven.verdict] : 'no', val = lt === 'buy' || lt === 'watch';
  st = t7 ? { buy: 'fav', hold: 'neu', sell: 'unf' }[t7.status] : 'neu'; pending = false; filt = null;
  const star7 = false;
  const combo = val && st === 'fav' ? ['both', 'मूल्य र समय दुवै अनुकूल']
    : val ? ['value_wait', 'मूल्य राम्रो; किन्ने समय अनुकूल नभएसम्म पर्खने वा थोरै-थोरै किन्ने']
    : st === 'fav' && lt !== 'sell' ? ['trade', 'प्राविधिक ७ अनुकूल; आधारभूत ७ योग्य छैन — दीर्घकालीन लगानीका लागि होइन']
    : st === 'fav' && lt === 'sell' ? ['trade_dear', 'प्राविधिक ७ अनुकूल तर आधारभूत ७ ले टाढा रहन भन्छ — लगानीका लागि होइन']
    : lt === 'sell' ? ['avoid_sell', 'टाढा रहने; राखेको भए बेच्ने विचार']
    : ['avoid', 'अहिले टाढा रहने वा पर्खने'];
  const e = tech.ev, m = s.m;
  const stWhy = t7 ? `प्राविधिक ७: ${t7.pass}/7 पूरा — ${t7.txt}` : '१३० दिनभन्दा कम इतिहास; प्राविधिक ७ नाप्न पुग्दैन — Hold';
  const trend = s.c > m.ema20 && (s.reasons.find(r => r.k === 'ema20_slope')?.pts > 0) ? 'मूल्य 20 दिने EMA माथि र उकालो' : s.c < m.ema20 ? 'मूल्य 20 दिने EMA तल' : 'मूल्य 20 दिने EMA नजिक';
  const gnTxt = fund.gn ? `Graham number (रु. ${n1(fund.gn)})` : 'Graham number';
  const ltS = { buy: `Graham का सातै मापदण्ड पूरा भएकाले यो शेयर लामो अवधिका लागि किन्न योग्य छ।`,
    watch: `यसको P/E र P/B Graham को सीमाभित्र छन् र मूल्य ${gnTxt} भन्दा तल छ, तर केही मापदण्ड जाँच्ने डाटा अझै आएको छैन; त्यसैले लामो अवधिका लागि यसलाई निगरानीमा राख्नुहोस्।`,
    no: `${fund.ltWhy}; त्यसैले Graham को दृष्टिमा यो शेयर लामो अवधिका लागि अहिले योग्य छैन।`,
    sell: /घाटा/.test(fund.ltWhy) ? 'कम्पनी घाटामा भएकाले Graham को दृष्टिमा यो लगानीयोग्य छैन।' : /NPL/.test(fund.ltWhy) ? `${fund.ltWhy}, त्यसैले Graham को दृष्टिमा यो जोखिमपूर्ण छ।` : `मूल्य ${gnTxt} को ${fund.gn ? n1(s.c / fund.gn) : '1.5+'} गुणा भएकाले Graham को दृष्टिमा यो शेयर धेरै महँगो छ।`,
    na: 'आधारभूत तथ्याङ्क नभएकाले लामो अवधिको मूल्याङ्कन गर्न सकिएन।' }[lt];
  const pTxt = md ? `मोडेलले अर्को 20 दिनमा बजारलाई जित्ने सम्भावना ${md.p}% देखाउँछ` : 'मोडेलको सम्भावना निकाल्न पर्याप्त इतिहास छैन';
  const stS = { fav: `प्राविधिक रूपमा किन्ने समय अनुकूल (Buy) छ: Murphy का ${e.bull} प्रमाण सकारात्मक र ${e.bear} नकारात्मक छन्, र ${pTxt}।`,
    neu: `किन्ने समय तटस्थ (Hold) छ: ${pTxt}, जुन Buy वा Sell को सीमामा पुगेको छैन; त्यसैले हतार गर्नु पर्दैन।`,
    unf: `किन्ने समय प्रतिकूल (Sell) छ: ${pTxt}, जुन सबैभन्दा कमजोर 20% भित्र पर्छ; त्यसैले अहिले नयाँ खरिद नगर्नुहोस्।` }[st];
  const stX = (st === 'fav' && star ? ` यसमा थप बल छ (${starWhy}) — Buy ★: विगतमा यस्ता शेयरले 1 महिनामा बजारलाई औसत करिब 1.9% ले जिते।` : '') + (filt ? ` ${filt}।` : '');
  const sug = { both: `सुझाव: यो शेयर थोरै-थोरै गरी किन्न सकिन्छ; मूल्य रु. ${n1(s.stop)} भन्दा तल बन्द भयो भने जोखिम घटाउनुहोस्।`,
    value_wait: `सुझाव: शेयर राम्रो मूल्यमा छ, तर किन्ने समय अनुकूल नभएसम्म पर्खनुहोस् वा सानो किस्तामा मात्र किन्नुहोस्।`,
    trade: `सुझाव: यो लामो अवधिको लगानीका लागि होइन; छोटो कारोबार गर्ने भए सानो रकम मात्र लगाउनुहोस् र रु. ${n1(s.stop)} को stop-loss अनिवार्य राख्नुहोस्।`,
    trade_dear: `सुझाव: प्राविधिक चाल अनुकूल भए पनि Graham को दृष्टिमा लगानीयोग्य नभएकाले नयाँ लगानी नगर्नुहोस्; राखेको भए रु. ${n1(s.stop)} तल झरे बेच्ने विचार गर्नुहोस्।`,
    avoid_sell: 'सुझाव: नयाँ खरिद नगर्नुहोस्; राखेको भए बेच्ने विचार गर्नुहोस्।',
    avoid: 'सुझाव: अहिले नयाँ खरिद नगर्नुहोस्; अवस्था सुध्रिएसम्म पर्खनुहोस्।' }[combo[0]];
  const stop7 = t7?.s50;
  const sug7 = { both: `सुझाव: दीर्घकालीन र प्राविधिक दुवै अनुकूल; थोरै-थोरै किन्न सकिन्छ${stop7 ? `, मूल्य ५० MA (रु. ${n1(stop7)}) तल बन्द भए जोखिम घटाउने` : ''}।`,
    value_wait: 'सुझाव: कम्पनी आधारभूत ७ अनुसार राम्रो छ; प्राविधिक ७ Buy नभएसम्म पर्खने वा सानो किस्तामा मात्र किन्ने।',
    trade: `सुझाव: छोटो–मध्यम कारोबार मात्र, सानो रकममा${stop7 ? `; ५० MA (रु. ${n1(stop7)}) तल बन्द भए बेच्ने` : ''}।`,
    trade_dear: 'सुझाव: आधारभूत ७ ले टाढा रहन भनेकाले नयाँ लगानी नगर्ने।',
    avoid_sell: 'सुझाव: नयाँ खरिद नगर्ने; राखेको भए बेच्ने विचार।',
    avoid: 'सुझाव: अहिले नयाँ खरिद नगर्ने; अवस्था सुध्रिएसम्म पर्खने।' }[combo[0]];
  const summary = [`${s.sym} को मूल्य आज रु. ${n1(s.c)} छ (${s.chg >= 0 ? '+' : ''}${n2(s.chg)}%)।`,
    seven ? `आधारभूत ७: ${seven.vt} (${seven.pass}/7 पूरा) — ${seven.why}` : '',
    t7 ? `प्राविधिक ७: ${t7.txt}` : 'प्राविधिक ७: इतिहास कम भएकाले Hold।', sug7].filter(Boolean).join(' ');
  return { md, mst, star, starWhy, filt, sw, lt, ltTxt: LT[lt], ltWhy: seven ? `आधारभूत ७: ${seven.pass}/7 पूरा — ${seven.why}` : fund.ltWhy, st, raw, pending, stTxt: { fav: 'अनुकूल', neu: 'तटस्थ', unf: 'प्रतिकूल' }[st], stWhy, combo: combo[0], comboTxt: combo[1], summary };
}
out.regime = REGIME;
for (const s of L.stocks) { try { const tech = stockTech(s), fund = stockFund(s), seven = sevenD(s, fund), t7 = tech7(s); out.stocks[s.sym] = { tech, fund, sig: signals(s, tech, fund, seven, t7), seven, phase: phaseOf(s), t7, mv: mvNep(s) } } catch (e) { console.error('review failed', s.sym, e.message) } }
{ const pc = {}, sv = {}; for (const x of Object.values(out.stocks)) { if (x.phase) pc[x.phase.ph] = (pc[x.phase.ph] || 0) + 1; if (x.seven) sv[x.seven.verdict] = (sv[x.seven.verdict] || 0) + 1 } out.phases = pc; out.sevenCount = sv; console.log('phases', JSON.stringify(pc), 'seven', JSON.stringify(sv)) }
if (PM) out.model = { generated: PM.generated, horizon: PM.horizon, rows: PM.rows, weights: PM.weights, train: PM.train, test: PM.test, calibration: PM.calibration.test, cuts: PM.model.cuts };
{ const mc = {}; for (const x of Object.values(out.stocks)) if (x.mv) mc[x.mv.status] = (mc[x.mv.status] || 0) + 1; out.mvCount = mc; console.log('minervini-nepse', JSON.stringify(mc)) }
const sc = {}; Object.values(out.stocks).forEach(x => { const k = x.sig.lt + '/' + x.sig.st; sc[k] = (sc[k] || 0) + 1 }); console.log('signals (Graham/Murphy):', JSON.stringify(sc));
fs.writeFileSync(path.join(OUTD, 'reviews.json'), JSON.stringify(out));
const st = {}; Object.values(out.stocks).forEach(x => st[x.tech.stance] = (st[x.tech.stance] || 0) + 1);
const gv = {}; Object.values(out.stocks).forEach(x => { if (x.fund.verdict) gv[x.fund.verdict] = (gv[x.fund.verdict] || 0) + 1 });
console.log(`reviews.json: market ${out.market.stance}, ${Object.keys(out.sectors).length} sectors, ${Object.keys(out.stocks).length} stocks ${JSON.stringify(st)}, Graham ${JSON.stringify(gv)}, news ${NEWS.length}`);
}
