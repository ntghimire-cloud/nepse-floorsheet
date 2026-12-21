// Elliott Wave (नियममा आधारित, अध्ययनका लागि) — browser (window.EW) र Node (require) दुवैमा चल्छ।
// ZigZag (close, पूर्वनिर्धारित 10%) बाट उकालो impulse गन्छ। Pivot reversal पुष्टि भएपछि मात्र मानिन्छ (भविष्य हेरिँदैन)।
// ±11% भन्दा ठूलो एक दिने उछाल (बोनस/हकप्रद) लाई अनुपातमा हटाइन्छ; chart मा भने वास्तविक close देखाइन्छ।
// Backtest 2026-12-21 (claude/elliott-wave-backtest-2026-12-21.md): W5 पूरा = 60 दिनमा बजारभन्दा −2.0% (t −3.2) / −4.2% (t −3.2) — चेतावनी।
// W2 Fibonacci खरिद र W3 breakout बजारभन्दा राम्रो देखिएनन् — अध्ययन मात्र।
(function (root) {
  function adjust(C) { const A = [C[0]]; for (let k = 1; k < C.length; k++) { const r = C[k] / C[k - 1] - 1; A.push(A[k - 1] * (isFinite(r) && Math.abs(r) <= 0.11 ? 1 + r : 1)) } return A }
  // confirmed pivots [{i, t:'L'|'H', ci}] + running extreme {i, t}
  function zigzag(A, th) {
    const pv = []; let tr = 0, ei = 0, ex = A[0];
    for (let k = 1; k < A.length; k++) { const x = A[k]; if (!(x > 0)) continue;
      if (tr === 0) { if (x >= ex * (1 + th)) { pv.push({ i: ei, t: 'L', ci: k }); tr = 1; ex = x; ei = k } else if (x <= ex * (1 - th)) { pv.push({ i: ei, t: 'H', ci: k }); tr = -1; ex = x; ei = k } else if (Math.abs(x / A[0] - 1) < 1e-9) { } continue }
      if (tr === 1) { if (x > ex) { ex = x; ei = k } else if (x <= ex * (1 - th)) { pv.push({ i: ei, t: 'H', ci: k }); tr = -1; ex = x; ei = k } }
      else { if (x < ex) { ex = x; ei = k } else if (x >= ex * (1 + th)) { pv.push({ i: ei, t: 'L', ci: k }); tr = 1; ex = x; ei = k } } }
    return { pv, run: tr ? { i: ei, t: tr === 1 ? 'H' : 'L' } : null };
  }
  const okImpulse = (L0, H1, L2, H3, L4, H5) => L2 > L0 && H3 > H1 && L4 > H1 && H5 > H3 && H3 - L2 >= Math.min(H1 - L0, H5 - L4);
  // dates: ['YYYY-MM-DD'], C: closes. Returns { s, txt, piv:[{d,v,lb}], lv:{target, invalid, zone}, ago }
  function count(dates, C, opt) {
    opt = opt || {}; const th = opt.th || 0.10, recent = opt.recent || 60, n = C.length, last = n - 1;
    const none = { s: 'none', txt: 'स्पष्ट उकालो Elliott गणना छैन (बजार दायरा, ओरालो वा सुधारमा हुन सक्छ)।', piv: [], lv: {} };
    if (n < 60) return none;
    const A = adjust(C), { pv, run } = zigzag(A, th), a = k => A[k], P = (o, lb) => ({ d: dates[o.i], v: C[o.i], lb });
    const types = pv.map(x => x.t).join('');
    // 1) W5 पूरा (पछिल्लो recent bar भित्र पुष्टि)
    for (let j = pv.length - 1; j >= 5; j--) { if (types.slice(j - 5, j + 1) !== 'LHLHLH') continue;
      const q = pv.slice(j - 5, j + 1), v = q.map(x => a(x.i)); if (!okImpulse(...v)) continue;
      const ago = last - pv[j].ci; if (ago > recent) break;
      const top = C[q[5].i], w = C[q[5].i] - C[q[0].i];
      return { s: 'w5done', warn: true, ago, txt: `पाँच लहर पूरा भएको देखिन्छ: Wave 5 को शिखर ${dates[q[5].i]} मा ${f(top)}, ${ago} bar अघि पुष्टि। अब A-B-C सुधार चरण हुन सक्छ; पूरै उकालोको 38.2% / 50% फिर्ता ${f(top - 0.382 * w)} / ${f(top - 0.5 * w)}। NEPSE backtest मा यसपछिको 60 दिनमा शेयर औसतमा बजारभन्दा 2–4% कमजोर रहे — चेतावनी।`,
        piv: q.map((o, k) => P(o, String(k))), lv: { zone: [top - 0.5 * w, top - 0.382 * w] } } }
    if (!run || !pv.length) return none;
    const T = { i: run.i, t: run.t }, seq = pv.concat([T]), st = seq.map(x => x.t).join(''), m = seq.length, cl = C[last];
    const tail = k => seq.slice(m - k), V = o => a(o.i), R = o => C[o.i];
    // 2) Wave 5 चलिरहेको: L0 H1 L2 H3 L4 + T(H)
    if (m >= 6 && st.endsWith('LHLHLH')) { const q = tail(6), v = q.map(V);
      if (v[2] > v[0] && v[3] > v[1] && v[4] > v[1] && v[3] - v[2] >= v[1] - v[0]) { const tg = R(q[4]) + (R(q[1]) - R(q[0]));
        return { s: 'w5', txt: `Wave 5 चलिरहेको हुन सक्छ (Wave 4 को न्यून ${f(R(q[4]))}, ${dates[q[4].i]})। Wave 1 बराबरको लक्ष्य करिब ${f(tg)}। ${f(R(q[4]))} तल close भए गणना रद्द। Wave 5 अन्तिम लहर भएकाले नयाँ खरिदमा सावधानी।`,
          piv: q.slice(0, 5).map((o, k) => P(o, String(k))), lv: { target: tg, invalid: R(q[4]) } } } }
    // 3) Wave 4 सुधार: L0 H1 L2 H3 + T(L)
    if (m >= 5 && st.endsWith('LHLHL')) { const q = tail(5), v = q.map(V);
      if (v[2] > v[0] && v[3] > v[1] && v[4] > v[1]) { const w3 = R(q[3]) - R(q[2]);
        return { s: 'w4', txt: `Wave 3 को शिखर ${f(R(q[3]))} (${dates[q[3].i]}) पछि Wave 4 सुधार चलिरहेको हुन सक्छ। सामान्य सुधार क्षेत्र (Wave 3 को 23.6–38.2%) ${f(R(q[3]) - 0.382 * w3)}–${f(R(q[3]) - 0.236 * w3)}। Wave 1 को शिखर ${f(R(q[1]))} तल गए impulse गणना रद्द।`,
          piv: q.slice(0, 4).map((o, k) => P(o, String(k))), lv: { invalid: R(q[1]), zone: [R(q[3]) - 0.382 * w3, R(q[3]) - 0.236 * w3] } } } }
    // 4) Wave 3 / Wave 2 पूरा: L0 H1 L2 + T(H)
    if (m >= 4 && st.endsWith('LHLH')) { const q = tail(4), v = q.map(V), rt = (v[1] - v[2]) / (v[1] - v[0]);
      if (v[2] > v[0] && rt >= 0.382 && rt <= 0.786) { const w1 = R(q[1]) - R(q[0]), tg = R(q[2]) + 1.618 * w1, pr = Math.round(rt * 100);
        if (V(T) > v[1]) return { s: 'w3', txt: `Wave 3 चलिरहेको हुन सक्छ: Wave 2 ले Wave 1 को ${pr}% फिर्ता गरेपछि मूल्यले Wave 1 को शिखर ${f(R(q[1]))} तोड्यो। 1.618 लक्ष्य करिब ${f(tg)}; Wave 2 को न्यून ${f(R(q[2]))} तल गए गणना रद्द। (NEPSE जाँचमा Wave 3 breakout भरपर्दो खरिद सङ्केत देखिएन।)`,
          piv: q.slice(0, 3).map((o, k) => P(o, String(k))), lv: { target: tg, invalid: R(q[2]) } };
        return { s: 'w2done', txt: `Wave 2 पूरा भएको हुन सक्छ: Wave 1 (${f(R(q[0]))} → ${f(R(q[1]))}) को ${pr}% फिर्ता भई ${f(R(q[2]))} मा उठ्यो। ${f(R(q[1]))} माथि close भए Wave 3 को सङ्केत; ${f(R(q[2]))} तल गए गणना कमजोर, ${f(R(q[0]))} तल रद्द। (NEPSE जाँचमा Wave 2 को Fibonacci खरिद बजारभन्दा कमजोर।)`,
          piv: q.slice(0, 3).map((o, k) => P(o, String(k))), lv: { invalid: R(q[0]), target: R(q[1]) } } } }
    // 5) Wave 2 सुधार चलिरहेको: L0 H1 + T(L)
    if (m >= 3 && st.endsWith('LHL')) { const q = tail(3), w1 = R(q[1]) - R(q[0]);
      const lo0 = Math.min(...A.slice(Math.max(0, q[0].i - 120), q[0].i + 1));
      if (V(q[2]) > V(q[0]) && V(q[0]) <= lo0 * 1.001) return { s: 'w2', txt: `Wave 1 (${f(R(q[0]))} → ${f(R(q[1]))}) पछि Wave 2 सुधार चलिरहेको हुन सक्छ। Fibonacci 50 / 61.8% फिर्ता ${f(R(q[1]) - 0.5 * w1)} / ${f(R(q[1]) - 0.618 * w1)}; ${f(R(q[0]))} तल गए गणना रद्द। (अध्ययन मात्र।)`,
        piv: q.slice(0, 2).map((o, k) => P(o, String(k))), lv: { invalid: R(q[0]), zone: [R(q[1]) - 0.618 * w1, R(q[1]) - 0.5 * w1] } } }
    return none;
  }
  function f(x) { return x == null || !isFinite(x) ? '–' : (+x).toLocaleString('en-IN', { maximumFractionDigits: 2 }) }
  const NAME = { none: 'गणना छैन', w2: 'Wave 2 सुधार', w2done: 'Wave 2 पूरा?', w3: 'Wave 3', w4: 'Wave 4 सुधार', w5: 'Wave 5', w5done: 'Wave 5 पूरा ⚠️' };
  // backtest helper: events on a close series (same rules as the 2026-12-21 Python backtest). Returns [{k:'w2'|'w3'|'w5', e}] (e = entry index = signal+1)
  function events(C, th) { th = th || 0.10; const A = adjust(C), { pv } = zigzag(A, th), out = [], n = C.length;
    for (let k = 2; k < pv.length; k++) { const [p0, p1, p2] = pv.slice(k - 2, k + 1); if (p0.t + p1.t + p2.t !== 'LHL' || A[p2.i] <= A[p0.i]) continue;
      const rt = (A[p1.i] - A[p2.i]) / (A[p1.i] - A[p0.i]); if (rt < 0.382 || rt > 0.786) continue;
      if (p2.ci + 1 < n) out.push({ k: 'w2', e: p2.ci + 1, gold: rt >= 0.5 && rt <= 0.618 });
      for (let j = p2.ci; j < Math.min(p2.ci + 60, n); j++) { if (A[j] < A[p2.i]) break; if (A[j] > A[p1.i]) { if (j + 1 < n) out.push({ k: 'w3', e: j + 1, gold: rt >= 0.5 && rt <= 0.618 }); break } } }
    for (let k = 5; k < pv.length - 1 + 1; k++) { const q = pv.slice(k - 5, k + 1); if (q.map(x => x.t).join('') !== 'LHLHLH') continue;
      if (!okImpulse(...q.map(x => A[x.i]))) continue; if (q[5].ci + 1 < n) out.push({ k: 'w5', e: q[5].ci + 1 }) }
    return out }
  const EW = { count, events, NAME, zigzag, adjust };
  if (typeof module !== 'undefined' && module.exports) module.exports = EW; else root.EW = EW;
})(typeof window !== 'undefined' ? window : this);
