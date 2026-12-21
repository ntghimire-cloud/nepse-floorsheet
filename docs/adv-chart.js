// Advance Chart: NEPSE / sector index / company candlestick chart with indicators and drawing tools.
// Uses KLineChart (open source, Apache-2.0), loaded from jsDelivr only when the chart is first opened.
// Reads the dashboard's decrypted data: D.stocks[].hist (company OHLCV), M.sectorOf, and data/idxhist.enc (index OHLCV).
// Information only: the official signals stay with the dashboard's own rules.
(function () {
  const KC_URL = 'https://cdn.jsdelivr.net/npm/klinecharts@9.8.12/dist/umd/klinecharts.min.js';
  const IDX_NAME = { NEPSE: 'NEPSE सूचक', SENSITIVE: 'Sensitive', FLOAT: 'Float', BANKING: 'बैंकिङ', DEVBANK: 'विकास बैंक', FINANCE: 'फाइनान्स',
    HOTELS: 'होटल तथा पर्यटन', HYDROPOWER: 'जलविद्युत्', INVESTMENT: 'लगानी', LIFEINSU: 'जीवन बीमा', MANUFACTURE: 'उत्पादन तथा प्रशोधन',
    MICROFINANCE: 'लघुवित्त', MUTUAL: 'म्युचुअल फन्ड', NONLIFEINSU: 'निर्जीवन बीमा', OTHERS: 'अन्य', TRADING: 'व्यापार' };
  const MAIN_IND = [['MA', 'MA 20/50/200', [20, 50, 200], true], ['EMA', 'EMA 9/21', [9, 21]], ['BOLL', 'Bollinger', [20, 2]], ['SAR', 'SAR']];
  const SUB_IND = [['VOL', 'Volume', [20], true], ['RSI', 'RSI 14', [14], true], ['MACD', 'MACD'], ['OBV', 'OBV'], ['KDJ', 'KDJ'], ['CCI', 'CCI'], ['RSN', 'RS: NEPSE'], ['RSS', 'RS: क्षेत्र']];
  const TOOLS = [['segment', 'ट्रेन्ड लाइन'], ['rayLine', 'Ray'], ['straightLine', 'सीधा रेखा'], ['horizontalStraightLine', 'तेर्सो रेखा'], ['priceLine', 'मूल्य रेखा'],
    ['parallelStraightLine', 'समानान्तर च्यानल'], ['priceChannelLine', 'मूल्य च्यानल'], ['fibonacciLine', 'Fibonacci'], ['verticalStraightLine', 'ठाडो रेखा'], ['simpleAnnotation', 'टिप्पणी']];
  let kcP = null, ihP = null, IH = null, chart = null, el = null, inited = false, cur = { kind: 'NEPSE', key: 'NEPSE', tf: 'D' }, sel = null;
  const subPanes = {}, mainOn = {};
  const $ = s => document.querySelector(s);
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch (e) { return null } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } } };
  const prefs = Object.assign({ main: ['MA'], sub: ['VOL', 'RSI'], type: 'candle_solid', ew: false }, store.get('adv.prefs') || {});

  function loadKC() {
    if (window.klinecharts) return Promise.resolve();
    return kcP || (kcP = new Promise((ok, no) => { const s = document.createElement('script'); s.src = window.ADV_KC_URL || KC_URL; s.onload = ok; s.onerror = () => { kcP = null; no(new Error('chart library')) }; document.head.appendChild(s) }));
  }
  function loadIH() {
    if (IH) return Promise.resolve(IH);
    if (window.ADV_IDXHIST) return Promise.resolve(IH = window.ADV_IDXHIST);
    // until the next data build publishes idxhist.enc, fall back to the NEPSE OHLC already in market data (company charts still work)
    return ihP || (ihP = dec(DKEY, 'data/idxhist.enc').then(j => IH = j).catch(() => (IH = { subIdx: {}, hist: M?.officialOHLC?.length ? { NEPSE: M.officialOHLC.map(r => [...r, 0]) } : {} })));
  }
  const ts = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  const day = t => new Date(t).toISOString().slice(0, 10);
  function toBars(rows) { return rows.filter(r => r[4] > 0).map(r => ({ timestamp: ts(r[0]), open: +r[1] || +r[4], high: +r[2] || +r[4], low: +r[3] || +r[4], close: +r[4], volume: +r[5] || 0 })) }
  function resample(bars, tf) {
    if (tf === 'D') return bars;
    const key = t => { const d = new Date(t); if (tf === 'M') return d.getUTCFullYear() * 100 + d.getUTCMonth(); const m = new Date(t - ((d.getUTCDay() + 6) % 7) * 864e5); return day(m.getTime()) };
    const out = []; let k = null;
    for (const b of bars) { const kk = key(b.timestamp); if (kk !== k) { out.push({ ...b }); k = kk } else { const o = out[out.length - 1]; o.high = Math.max(o.high, b.high); o.low = Math.min(o.low, b.low); o.close = b.close; o.volume += b.volume; o.timestamp = b.timestamp } }
    return out;
  }
  function sectorKey(sym) { const sec = M?.sectorOf?.[sym]; const k = IH?.subIdx?.[sec]; return k && IH.hist[k] ? k : null }
  function rawRows(kind, key) { if (kind === 'SYM') return D?.stocks?.find(x => x.sym === key)?.hist || []; return IH?.hist?.[key] || [] }
  // relative strength vs a benchmark index (rebased to 100 at the first common bar)
  function rsCalc(benchKey) {
    return list => { const B = benchKey && IH?.hist?.[benchKey]; if (!B) return list.map(() => ({}));
      const bm = new Map(resample(toBars(B), cur.tf).map(b => [day(b.timestamp).slice(0, cur.tf === 'M' ? 7 : 10), b.close]));
      const kf = t => day(t).slice(0, cur.tf === 'M' ? 7 : 10); let base = null, last = null;
      return list.map(k => { const b = bm.get(kf(k.timestamp)) ?? last; if (b) last = b; if (!b) return {}; const r = k.close / b; if (base == null) base = r; return { rs: r / base * 100 } }) };
  }
  function registerCustom() {
    const mk = (name, shortName, bench) => klinecharts.registerIndicator({ name, shortName, precision: 1, figures: [{ key: 'rs', title: 'RS: ', type: 'line' }],
      calc: list => rsCalc(bench())(list) });
    mk('RSN', 'RS vs NEPSE', () => cur.kind === 'IDX' && cur.key === 'NEPSE' ? null : 'NEPSE');
    mk('RSS', 'RS vs क्षेत्र', () => cur.kind === 'SYM' ? sectorKey(cur.key) : null);
  }
  function stylesFor(type) {
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#202b3c';
    const mute = getComputedStyle(document.documentElement).getPropertyValue('--mute').trim() || '#667085';
    const line = getComputedStyle(document.documentElement).getPropertyValue('--line').trim() || '#e4e7ec';
    return { grid: { horizontal: { color: line }, vertical: { color: line } },
      candle: { type, bar: { upColor: '#16815e', downColor: '#c03936', noChangeColor: '#98a2b3', upBorderColor: '#16815e', downBorderColor: '#c03936', upWickColor: '#16815e', downWickColor: '#c03936' },
        area: { lineColor: '#2457a7' }, tooltip: { text: { color: ink } }, priceMark: { last: { upColor: '#16815e', downColor: '#c03936' } } },
      indicator: { tooltip: { text: { color: mute } }, bars: [{ upColor: 'rgba(22,129,94,.55)', downColor: 'rgba(192,57,54,.55)', noChangeColor: '#98a2b3' }],
        lines: [{ color: '#d97706' }, { color: '#2563eb' }, { color: '#8b5cf6' }, { color: '#0d9488' }, { color: '#e11d48' }] },
      xAxis: { axisLine: { color: line }, tickText: { color: mute } }, yAxis: { axisLine: { color: line }, tickText: { color: mute } },
      separator: { color: line }, crosshair: { horizontal: { text: { backgroundColor: '#344054' } }, vertical: { text: { backgroundColor: '#344054' } } } };
  }
  function buildUI() {
    const box = $('#advBox'); if (!box || inited) return; inited = true;
    const secOpts = Object.keys(IH?.hist || {}).filter(k => !['NEPSE'].includes(k)).sort((a, b) => (IDX_NAME[a] || a).localeCompare(IDX_NAME[b] || b)).map(k => `<option value="${k}">${IDX_NAME[k] || k}</option>`).join('');
    const btn = (g, k, t, on) => `<button data-${g}="${k}" class="${on ? 'on' : ''}">${t}</button>`;
    box.innerHTML = `
      <div class="adv-bar">
        <div class="range-tabs" id="advKind">${btn('kind', 'NEPSE', 'NEPSE', 1)}${btn('kind', 'IDX', 'क्षेत्र')}${btn('kind', 'SYM', 'कम्पनी')}</div>
        <select id="advSec" hidden>${secOpts}</select>
        <input id="advSym" list="symList" placeholder="Symbol (जस्तै NABIL)" size="14" hidden autocomplete="off">
        <div class="range-tabs" id="advTf">${btn('tf', 'D', 'दैनिक', 1)}${btn('tf', 'W', 'साप्ताहिक')}${btn('tf', 'M', 'मासिक')}</div>
        <select id="advType"><option value="candle_solid">Candle</option><option value="ohlc">OHLC</option><option value="area">रेखा</option></select>
        <button class="prbtn" id="advFull" title="पूरा पर्दा">⛶ पूरा पर्दा</button>
      </div>
      <div class="adv-bar adv-ind"><span class="note">Chart मा:</span>${MAIN_IND.map(([k, t]) => btn('main', k, t, prefs.main.includes(k))).join('')}
        ${btn('ew', 'EW', 'Elliott Wave', prefs.ew)}
        <span class="note">तल:</span>${SUB_IND.map(([k, t]) => btn('sub', k, t, prefs.sub.includes(k))).join('')}</div>
      <div class="adv-wrap"><div class="adv-tools" id="advTools">${TOOLS.map(([k, t]) => `<button data-tool="${k}" title="${t}">${t}</button>`).join('')}
        <button data-act="del" title="छानेको रेखा मेटाउनुहोस्">✕ छानेको</button><button data-act="clear" title="यो chart का सबै रेखा मेटाउनुहोस्">🗑 सबै</button></div>
        <div id="advChart" class="adv-chart"></div></div>
      <div id="advInfo" class="adv-info"></div>
      <div id="advEw" class="note" style="margin:4px 0"></div>
      <p class="note">रेखा कोर्न: बायाँको औजार छान्नुहोस्, chart मा बिन्दुहरू क्लिक गर्नुहोस्। रेखा यही browser मा Symbol अनुसार सुरक्षित रहन्छ। Scroll/pinch = zoom, तान्नु = सार्नु।
        कम्पनीमा हरियो धर्का = support, रातो = resistance, खैरो = stop (dashboard कै गणना)। Chart हेर्नका लागि मात्र हो; सङ्केत dashboard का नियमले नै दिन्छ। Chart: KLineChart (Apache-2.0).</p>`;
    $('#advType').value = prefs.type;
    box.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => setKind(b.dataset.kind));
    box.querySelectorAll('[data-tf]').forEach(b => b.onclick = () => { cur.tf = b.dataset.tf; box.querySelectorAll('[data-tf]').forEach(x => x.classList.toggle('on', x === b)); draw() });
    box.querySelectorAll('[data-main]').forEach(b => b.onclick = () => { const k = b.dataset.main, on = !b.classList.contains('on'); b.classList.toggle('on', on); prefs.main = on ? [...prefs.main, k] : prefs.main.filter(x => x !== k); store.set('adv.prefs', prefs); setMain(k, on) });
    box.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => { const k = b.dataset.sub, on = !b.classList.contains('on'); b.classList.toggle('on', on); prefs.sub = on ? [...prefs.sub, k] : prefs.sub.filter(x => x !== k); store.set('adv.prefs', prefs); setSub(k, on) });
    box.querySelectorAll('[data-ew]').forEach(b => b.onclick = () => { prefs.ew = !prefs.ew; b.classList.toggle('on', prefs.ew); store.set('adv.prefs', prefs); drawEW(lastBars) });
    box.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => startTool(b.dataset.tool));
    box.querySelector('[data-act="del"]').onclick = () => { if (sel) { chart.removeOverlay({ id: sel }); sel = null; saveDrawings() } };
    box.querySelector('[data-act="clear"]').onclick = () => { if (confirm('यो chart का सबै कोरिएका रेखा मेटाउने?')) { chart.removeOverlay({ groupId: 'user' }); saveDrawings() } };
    $('#advSec').onchange = () => { cur.key = $('#advSec').value; draw() };
    const symGo = () => { const v = $('#advSym').value.trim().toUpperCase(); if (v && D?.stocks?.some(x => x.sym === v)) { cur.key = v; draw() } };
    $('#advSym').onchange = symGo; $('#advSym').onkeydown = e => { if (e.key === 'Enter') symGo() };
    $('#advType').onchange = () => { prefs.type = $('#advType').value; store.set('adv.prefs', prefs); chart.setStyles(stylesFor(prefs.type)) };
    $('#advFull').onclick = () => { const w = box.querySelector('.adv-wrap'); if (document.fullscreenElement) document.exitFullscreen(); else w.requestFullscreen?.() };
    document.addEventListener('fullscreenchange', () => setTimeout(() => chart?.resize(), 120));
    window.addEventListener('resize', () => chart?.resize());
  }
  function setKind(k) {
    cur.kind = k; document.querySelectorAll('#advKind [data-kind]').forEach(x => x.classList.toggle('on', x.dataset.kind === k));
    $('#advSec').hidden = k !== 'IDX'; $('#advSym').hidden = k !== 'SYM';
    if (k === 'NEPSE') { cur.kind = 'IDX'; cur.key = 'NEPSE'; draw() }
    else if (k === 'IDX') { cur.key = $('#advSec').value; draw() }
    else { const v = $('#advSym').value.trim().toUpperCase(); if (v && D?.stocks?.some(x => x.sym === v)) { cur.key = v; draw() } else $('#advSym').focus() }
  }
  function setMain(k, on) { if (on) { const d = MAIN_IND.find(x => x[0] === k); chart.createIndicator(d[2] ? { name: k, calcParams: d[2] } : k, true, { id: 'candle_pane' }); mainOn[k] = 1 } else { chart.removeIndicator('candle_pane', k); delete mainOn[k] } }
  function setSub(k, on) {
    if (on) { const d = SUB_IND.find(x => x[0] === k), o = { name: k }; if (d[2]) o.calcParams = d[2]; if (!['VOL', 'OBV', 'RSN', 'RSS'].includes(k)) o.precision = 2; subPanes[k] = chart.createIndicator(o, false, { height: 90 }) }
    else if (subPanes[k]) { chart.removeIndicator(subPanes[k], k); delete subPanes[k] }
    fitHeight()
  }
  function fitHeight() { if (!el || document.fullscreenElement) return; const n = Object.keys(subPanes).length, base = innerWidth < 760 ? 330 : 420; el.style.height = (base + 95 * n) + 'px'; chart?.resize() }
  const dKey = () => 'adv.draw.' + (cur.kind === 'SYM' ? cur.key : 'IDX:' + cur.key);
  function saveDrawings() {
    const ids = chart?.__userIds || []; const keep = [];
    for (const id of ids) { const o = chart.getOverlayById(id); if (o) keep.push({ name: o.name, points: o.points.map(p => ({ timestamp: p.timestamp, value: p.value })), extendData: o.extendData }) }
    chart.__userIds = ids.filter(id => chart.getOverlayById(id)); store.set(dKey(), keep);
  }
  function overlayOpts(name, extra) {
    return Object.assign({ name, groupId: 'user', onDrawEnd: () => { setTimeout(saveDrawings, 0); return false }, onPressedMoveEnd: () => { setTimeout(saveDrawings, 0); return false },
      onSelected: e => { sel = e.overlay.id; return false }, onDeselected: () => { setTimeout(() => sel = null, 200); return false }, onRemoved: () => { setTimeout(saveDrawings, 0); return false } }, extra || {});
  }
  function track(id) { if (id) (chart.__userIds = chart.__userIds || []).push(id) }
  function startTool(name) {
    let extra = {};
    if (name === 'simpleAnnotation') { const t = prompt('टिप्पणी लेख्नुहोस्:', ''); if (!t) return; extra.extendData = t }
    track(chart.createOverlay(overlayOpts(name, extra)));
  }
  function restoreDrawings() {
    chart.__userIds = [];
    for (const o of store.get(dKey()) || []) track(chart.createOverlay(overlayOpts(o.name, { points: o.points, extendData: o.extendData })));
  }
  function autoLevels(bars) {
    chart.removeOverlay({ groupId: 'auto' }); if (cur.kind !== 'SYM' || !bars.length) return;
    const s = D?.stocks?.find(x => x.sym === cur.key); if (!s) return; const t = bars[bars.length - 1].timestamp;
    for (const [v, c, lbl] of [[s.sup, '#16815e', 'Support'], [s.res, '#c03936', 'Resistance'], [s.stop, '#98a2b3', 'Stop']]) if (v > 0)
      chart.createOverlay({ name: 'priceLine', groupId: 'auto', lock: true, points: [{ timestamp: t, value: v }], styles: { line: { color: c, style: 'dashed', dashedValue: [5, 4] }, text: { color: '#fff', backgroundColor: c, borderColor: c, size: 11 } } });
  }
  function info(bars) {
    const box = $('#advInfo'); if (!box) return; if (!bars.length) { box.innerHTML = '<span class="note">यसको मूल्य इतिहास उपलब्ध छैन।</span>'; return }
    const L = bars[bars.length - 1], P = bars[bars.length - 2], ch = P ? (L.close / P.close - 1) * 100 : 0, f = v => v == null ? '–' : (+v).toLocaleString('en-IN', { maximumFractionDigits: 2 });
    const yr = bars.filter(b => b.timestamp >= L.timestamp - 365 * 864e5), hi = Math.max(...yr.map(b => b.high)), lo = Math.min(...yr.map(b => b.low));
    let name = cur.kind === 'SYM' ? (M?.nameOf?.[cur.key] ? cur.key + ' · ' + M.nameOf[cur.key] : cur.key) : (IDX_NAME[cur.key] || cur.key);
    let extra = '';
    if (cur.kind === 'SYM') { const s = D?.stocks?.find(x => x.sym === cur.key), sk = sectorKey(cur.key), sg = { buy: 'उच्च अङ्क', sell: 'बिक्री/सावधान' }[s?.sig] || (s?.sig || '–');
      extra = `<span>क्षेत्र: <b>${M?.sectorOf?.[cur.key] || '–'}</b>${sk ? ` <a href="#" id="advToSec">(सूचक हेर्नुहोस्)</a>` : ''}</span><span>Dashboard अवस्था: <b>${sg}</b>${s?.sc != null ? ' · अङ्क ' + s.sc : ''}</span>` }
    box.innerHTML = `<span><b>${name}</b></span><span>${day(L.timestamp)} बन्द <b>${f(L.close)}</b> <b style="color:${ch >= 0 ? '#16815e' : '#c03936'}">${ch >= 0 ? '+' : ''}${ch.toFixed(2)}%</b></span><span>52 हप्ता: ${f(lo)} – ${f(hi)}</span>${extra}<span class="note">${bars.length} bar · ${day(bars[0].timestamp)} देखि</span>`;
    const a = $('#advToSec'); if (a) a.onclick = e => { e.preventDefault(); const sk = sectorKey(cur.key); $('#advSec').value = sk; setKind('IDX') };
  }
  // Elliott Wave (अध्ययन): docs/lib-ew.js को 10% ZigZag गणना; chart मा लहर नम्बर, लक्ष्य र रद्द हुने स्तर
  let lastBars = [];
  function drawEW(bars) {
    if (!chart) return; chart.removeOverlay({ groupId: 'ew' }); const box = $('#advEw'); if (box) box.innerHTML = '';
    if (!prefs.ew || !window.EW || !bars.length) return;
    const r = EW.count(bars.map(b => day(b.timestamp)), bars.map(b => b.close)), col = r.warn ? '#c03936' : '#7c3aed';
    const pts = r.piv.map(p => ({ timestamp: ts(p.d), value: p.v }));
    for (let k = 1; k < pts.length; k++) chart.createOverlay({ name: 'segment', groupId: 'ew', lock: true, points: [pts[k - 1], pts[k]], styles: { line: { color: col, size: 2 } } });
    if (pts.length && !r.warn) { const L = bars[bars.length - 1]; chart.createOverlay({ name: 'segment', groupId: 'ew', lock: true, points: [pts[pts.length - 1], { timestamp: L.timestamp, value: L.close }], styles: { line: { color: col, size: 1, style: 'dashed', dashedValue: [4, 4] } } }) }
    r.piv.forEach((p, k) => chart.createOverlay({ name: 'simpleAnnotation', groupId: 'ew', lock: true, extendData: p.lb === '0' ? 'सुरु' : p.lb, points: [pts[k]] }));
    const t = bars[bars.length - 1].timestamp;
    for (const [v, c, lbl] of [[r.lv?.target, '#2563eb', 'EW लक्ष्य'], [r.lv?.invalid, '#6b7280', 'EW रद्द'], ...(r.lv?.zone || []).map(z => [z, '#a78bfa', 'EW क्षेत्र'])]) if (v > 0)
      chart.createOverlay({ name: 'priceLine', groupId: 'ew', lock: true, points: [{ timestamp: t, value: v }], styles: { line: { color: c, style: 'dashed', dashedValue: [2, 4] }, text: { color: '#fff', backgroundColor: c, borderColor: c, size: 11 } } });
    if (box) box.innerHTML = `<b style="color:${col}">Elliott Wave (अध्ययन): ${EW.NAME[r.s]}</b> — ${r.txt} <span class="note">मेसिनको 10% ZigZag गणना; ${r.warn ? 'Wave 5 पूरा मात्र NEPSE जाँचमा प्रमाणित चेतावनी।' : 'निर्णयमा प्रयोग नगर्नुहोस्।'}${cur.tf !== 'D' ? ' (यो timeframe का bar मा गनिएको)' : ''}</span>`;
  }
  function draw() {
    if (!chart) return;
    const bars = resample(toBars(rawRows(cur.kind, cur.key)), cur.tf);
    chart.setPriceVolumePrecision(2, 0);
    chart.applyNewData(bars);
    autoLevels(bars); chart.removeOverlay({ groupId: 'user' }); restoreDrawings(); info(bars); lastBars = bars; drawEW(bars);
  }
  async function open(sym) {
    const box = $('#advBox'); if (!box) return;
    if (!chart) box.innerHTML = '<p class="note">Chart लोड हुँदैछ…</p>';
    try { await Promise.all([loadKC(), loadIH()]) } catch (e) { box.innerHTML = '<p class="note">Chart लोड हुन सकेन (' + e.message + ')। Internet जाँचेर फेरि खोल्नुहोस्।</p>'; inited = false; return }
    if (!chart) {
      buildUI(); registerCustom();
      el = $('#advChart');
      chart = klinecharts.init(el, { styles: stylesFor(prefs.type), customApi: { formatDate: (f, t, fmt, type) => { const d = day(t); return type === 2 ? (cur.tf === 'M' ? d.slice(0, 7) : d.slice(2)) : d } } });
      prefs.main.forEach(k => setMain(k, true)); prefs.sub.forEach(k => setSub(k, true));
      draw();
    }
    if (sym) { $('#advSym').value = sym; setKind('SYM') }
    setTimeout(() => chart.resize(), 50);
  }
  window.ADV = { open };
})();
