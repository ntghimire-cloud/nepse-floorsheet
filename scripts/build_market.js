// Market, sector, broker and flow analysis for the dashboard.
// Usage: node scripts/build_market.js <repo data dir> <docs/data/latest.json> <out dir>
// Reads data/companies.csv, data/prices_full/*.csv.gz, data/index/*.json, data/floorsheet/*.csv.gz,
// data/fundamentals.csv and the scan report; writes market.json and brokers.json into <out dir>.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const [DATA, REPORT, OUT] = process.argv.slice(2);
const r2 = x => x == null || !isFinite(x) ? null : Math.round(x * 100) / 100;
const csv = (txt) => { const L = txt.trim().split(/\r?\n/); const H = L[0].split(','); return L.slice(1).map(l => { const p = l.split(','); const o = {}; H.forEach((k, j) => o[k] = p[j]); return o }) };
const gz = f => zlib.gunzipSync(fs.readFileSync(f)).toString();
const listDates = d => fs.existsSync(d) ? fs.readdirSync(d).map(f => f.slice(0, 10)).filter(x => /^\d{4}-\d\d-\d\d$/.test(x)).sort() : [];
const sum = a => a.reduce((x, y) => x + y, 0);
const rep = JSON.parse(fs.readFileSync(REPORT, 'utf8'));
const scanBy = Object.fromEntries(rep.stocks.map(s => [s.sym, s]));

// ---------- companies / sectors ----------
const comp = fs.existsSync(path.join(DATA, 'companies.csv')) ? csv(fs.readFileSync(path.join(DATA, 'companies.csv'), 'utf8')) : [];
const sectorOf = {};
for (const c of comp) if (c.instrumentType === 'Equity' && c.status === 'A' && c.sectorName && c.sectorName !== 'Mutual Fund') sectorOf[c.symbol] = c.sectorName;
const nameOf = Object.fromEntries(comp.map(c => [c.symbol, c.companyName]));

// ---------- full day prices -> cap-weighted market and sector indices ----------
const pdir = path.join(DATA, 'prices_full');
const pdates = listDates(pdir).slice(-400);
const days = []; // {date, rows: {sym: {...}}}
for (const d of pdates) {
  const rows = {};
  for (const r of csv(gz(path.join(pdir, d + '.csv.gz')))) {
    if (!sectorOf[r.symbol]) continue;
    const c = +r.closePrice, pc = +r.previousDayClosePrice, cap = +r.marketCapitalization;
    if (!(c > 0)) continue;
    rows[r.symbol] = { o: +r.openPrice, h: +r.highPrice, l: +r.lowPrice, c, pc, v: +r.totalTradedQuantity, amt: +r.totalTradedValue, tr: +r.totalTrades, cap, hi52: +r.fiftyTwoWeekHigh, lo52: +r.fiftyTwoWeekLow };
  }
  if (Object.keys(rows).length > 50) days.push({ date: d, rows });
}
const sectors = [...new Set(Object.values(sectorOf))].sort();
function capIndex(filter) {
  // chain-linked: each day's return = sum(cap_t)/sum(cap_{t-1}) over symbols present both days
  const out = []; let lvl = 1000;
  for (let i = 0; i < days.length; i++) {
    if (i > 0) {
      let a = 0, b = 0; const P = days[i - 1].rows, T = days[i].rows;
      for (const s in T) if (filter(s) && P[s] && T[s].cap > 0 && P[s].cap > 0) {
        // use price change for the return (cap jumps on bonus/right listing day otherwise)
        const prevClose = T[s].pc > 0 ? T[s].pc : P[s].c;
        a += P[s].cap * (T[s].c / prevClose); b += P[s].cap;
      }
      if (b > 0) lvl *= a / b;
    }
    out.push([days[i].date, r2(lvl)]);
  }
  return out;
}
const ret = (ser, k) => ser.length > k ? r2((ser[ser.length - 1][1] / ser[ser.length - 1 - k][1] - 1) * 100) : null;
const retY = ser => ser.length > 120 ? ret(ser, Math.min(250, ser.length - 1)) : null; // ~1 year, or all available history
const smaLast = (ser, n) => ser.length >= n ? sum(ser.slice(-n).map(x => x[1])) / n : null;
const mktSeries = capIndex(s => true);

// ---------- official indices ----------
const idir = path.join(DATA, 'index');
const idates = listDates(idir);
const official = idates.length ? JSON.parse(fs.readFileSync(path.join(idir, idates.at(-1) + '.json'), 'utf8')) : null;
// official index / sub-index daily history (merolagani chart feed, fetch_history.py) when available
const ihDir = path.join(DATA, 'index_hist');
const readIH = nm => { const f = path.join(ihDir, nm + '.csv'); if (!fs.existsSync(f)) return null;
  return fs.readFileSync(f, 'utf8').trim().split('\n').slice(1).map(l => l.split(',')).map(([d, o, h, l, c, v]) => [d, +o, +h, +l, +c, +v]).filter(r => r[4] > 0) };
const SUBIDX = { 'Commercial Banks': 'BANKING', 'Development Banks': 'DEVBANK', 'Finance': 'FINANCE', 'Hotels And Tourism': 'HOTELS', 'Hydro Power': 'HYDROPOWER',
  'Investment': 'INVESTMENT', 'Life Insurance': 'LIFEINSU', 'Manufacturing And Processing': 'MANUFACTURE', 'Microfinance': 'MICROFINANCE',
  'Mutual Fund': 'MUTUAL', 'Non Life Insurance': 'NONLIFEINSU', 'Others': 'OTHERS', 'Tradings': 'TRADING' };
const subHist = sec => { const k = SUBIDX[sec]; for (const nm of [].concat(k || [])) { const r = readIH(nm); if (r && r.length) return r } return null };
const nepseIH = readIH('NEPSE');
const officialHist0 = idates.map(d => { const j = JSON.parse(fs.readFileSync(path.join(idir, d + '.json'), 'utf8')); const n = (j.indices || []).find(x => /nepse/i.test(x.index) && !/sensitive|float/i.test(x.index)); return [d, n ? r2(n.close ?? n.currentValue) : null] });
// NEPSE's own index file wins for every day it covers; merolagani only fills the older history
const offMap = Object.fromEntries(officialHist0.filter(x => x[1] != null)); const officialHist = nepseIH && nepseIH.length > 100 ? [...new Set([...nepseIH.map(r => r[0]), ...Object.keys(offMap)])].sort().map(d => [d, offMap[d] ?? (nepseIH.find(r => r[0] === d) || [])[4] ?? null]).filter(x => x[1] != null) : officialHist0;
const officialOHLC = nepseIH ? nepseIH.map(r => [r[0], r[1], r[2], r[3], r[4]]) : null;
const SUBMAP = [['Commercial Banks', /bank/i, /develop/i], ['Development Banks', /develop/i], ['Finance', /finance/i, /micro/i], ['Hotels And Tourism', /hotel/i], ['Hydro Power', /hydro/i], ['Investment', /invest/i], ['Life Insurance', /^life/i], ['Manufacturing And Processing', /manuf/i], ['Microfinance', /micro/i], ['Non Life Insurance', /non ?life/i], ['Others', /other/i], ['Tradings', /trad/i]];
const subFor = sec => { if (!official) return null; const m = SUBMAP.find(x => x[0] === sec); if (!m) return null; return (official.sub || []).find(x => m[1].test(x.index) && !(m[2] && m[2].test(x.index))) || null };

// ---------- per-stock metrics from the scan report (adjusted history) ----------
const today = rep.date;
const flows = [];
for (const s of rep.stocks) {
  const H = s.hist; const n = H.length; if (n < 25) continue;
  const C = H.map(r => r[4]), Hi = H.map(r => r[2]), Lo = H.map(r => r[3]), V = H.map(r => r[5]);
  const i = n - 1, avg20 = sum(V.slice(i - 20, i)) / 20;
  const loc = k => Hi[k] > Lo[k] ? (C[k] - Lo[k]) / (Hi[k] - Lo[k]) : 0.5;
  const mfm = k => Hi[k] > Lo[k] ? ((C[k] - Lo[k]) - (Hi[k] - C[k])) / (Hi[k] - Lo[k]) : 0;
  const w5 = [i - 4, i - 3, i - 2, i - 1, i];
  const v5 = sum(w5.map(k => V[k]));
  const cmf5 = v5 > 0 ? sum(w5.map(k => mfm(k) * V[k])) / v5 : 0;
  const upV = sum(w5.filter(k => C[k] > C[k - 1]).map(k => V[k])), dnV = sum(w5.filter(k => C[k] < C[k - 1]).map(k => V[k]));
  const upRatio = upV + dnV > 0 ? upV / (upV + dnV) : 0.5;
  const obv5 = avg20 > 0 ? sum(w5.map(k => Math.sign(C[k] - C[k - 1]) * V[k])) / (5 * avg20) : 0;
  const r5 = (C[i] / C[i - 5] - 1) * 100, chg = (C[i] / C[i - 1] - 1) * 100, volR = avg20 > 0 ? V[i] / avg20 : null, vol5R = avg20 > 0 ? v5 / 5 / avg20 : null;
  const liquid = avg20 * C[i] >= 2e5; // ~Rs 2 lakh/day
  let pp = null;
  if (liquid && volR >= 1.5 && chg >= 2 && loc(i) >= 0.7) pp = 'pull';
  if (liquid && volR >= 1.5 && chg <= -2 && loc(i) <= 0.3) pp = 'push';
  let ad = null;
  if (liquid && vol5R >= 1.0 && cmf5 >= 0.25 && upRatio >= 0.65 && r5 > -3) ad = 'acc';
  if (liquid && vol5R >= 1.0 && cmf5 <= -0.25 && upRatio <= 0.35 && r5 < 3) ad = 'dist';
  const clamp = x => Math.max(0, Math.min(100, x));
  const cmfScore = clamp((cmf5 + 0.4) / 0.8 * 100), obvScore = clamp((obv5 + 1) / 2 * 100), upScore = clamp(upRatio * 100), volScore = clamp((vol5R || 0) / 2 * 100);
  const accPct = r2(cmfScore * 0.30 + obvScore * 0.25 + upScore * 0.25 + volScore * 0.20);
  const distPct = r2((100 - cmfScore) * 0.30 + (100 - obvScore) * 0.25 + (100 - upScore) * 0.25 + volScore * 0.20);
  flows.push({ sym: s.sym, sector: sectorOf[s.sym] || null, c: s.c, chg: r2(chg), loc: r2(loc(i)), volR: r2(volR), vol5R: r2(vol5R), r5: r2(r5), cmf5: r2(cmf5), upRatio: r2(upRatio), obv5: r2(obv5), accPct, distPct, pp, ad, liquid, sc: s.sc, sig: s.sig });
}

// breadth history: % of scanned stocks above their 50-day average close (adjusted)
const bh = {};
for (const s of rep.stocks) { const C = s.hist.map(r => r[4]); for (let i = Math.max(50, C.length - 120); i < C.length; i++) { const m = sum(C.slice(i - 49, i + 1)) / 50; const d = s.hist[i][0]; (bh[d] ??= [0, 0]); bh[d][1]++; if (C[i] > m) bh[d][0]++ } }
const breadthHist = Object.keys(bh).sort().filter(d => bh[d][1] > 100).map(d => [d, r2(bh[d][0] / bh[d][1] * 100)]);

// ---------- floorsheet: brokers ----------
const fdir = path.join(DATA, 'floorsheet');
const fdates = listDates(fdir);
const weekStart = d => { const t = new Date(d + 'T00:00:00Z'); return new Date(t - t.getUTCDay() * 864e5).toISOString().slice(0, 10) }; // NEPSE week starts Sunday
const lastF = fdates.at(-1);
const thisW = lastF ? weekStart(lastF) : null;
const prevW = thisW ? new Date(Date.parse(thisW) - 7 * 864e5).toISOString().slice(0, 10) : null;
const periodsOf = d => { const p = []; if (d === lastF) p.push('today'); const w = weekStart(d); if (w === thisW) p.push('thisWeek'); if (w === prevW) p.push('lastWeek');
  if (fdates.slice(-2).includes(d)) p.push('last2'); if (fdates.slice(-5).includes(d)) p.push('last5'); if (fdates.slice(-10).includes(d)) p.push('last10');
  if (fdates.slice(-21).includes(d)) p.push('last1m'); if (fdates.slice(-63).includes(d)) p.push('last3m');
  if (fdates.slice(-126).includes(d)) p.push('last6m'); if (fdates.slice(-252).includes(d)) p.push('last1y'); return p };
const PER = ['today', 'thisWeek', 'lastWeek', 'last2', 'last5', 'last10', 'last1m', 'last3m', 'last6m', 'last1y'];
// promoter shares trade under the ordinary symbol + 'P' (e.g. CZBILP); map them back to the company
const EQ = new Set(csv(fs.readFileSync(path.join(DATA, 'companies.csv'), 'utf8')).filter(r => r.instrumentType === 'Equity').map(r => r.symbol));
const PROMO_OF = new Proxy({}, { get: (_, k) => typeof k === 'string' && k.length > 2 && k.endsWith('P') && EQ.has(k.slice(0, -1)) && !EQ.has(k) ? k.slice(0, -1) : undefined });
const PR = {}; // company -> date -> promoter trades
const B = {}; // broker -> period -> aggregate
const S = {}; // sym -> period -> aggregate
const SD = {}; // sym -> date -> broker -> [buyQty,sellQty,buyAmount,sellAmount]
const usedDates = {}; PER.forEach(p => usedDates[p] = []);
for (const d of fdates) {
  const ps = periodsOf(d); if (!ps.length) continue; ps.forEach(p => usedDates[p].push(d));
  const L = gz(path.join(fdir, d + '.csv.gz')).trim().split(/\r?\n/); const Hh = L[0].split(','); const ix = k => Hh.indexOf(k);
  const iS = ix('stockSymbol'), iB = ix('buyerMemberId'), iSe = ix('sellerMemberId'), iQ = ix('contractQuantity'), iA = ix('contractAmount'), iRate = ix('contractRate');
  for (let j = 1; j < L.length; j++) {
    const q = L[j].split(','); const sym = q[iS], b = q[iB], se = q[iSe], Q = +q[iQ], rawA = +q[iA], rate = +q[iRate], A = Number.isFinite(rawA) && rawA > 0 ? rawA : rate * Q;
    if (!sym || !b || !se || !(Q > 0) || !(A > 0)) continue;
    if (PROMO_OF[sym]) { const o = ((PR[PROMO_OF[sym]] ??= {})[d] ??= { q: 0, a: 0, sell: {}, buy: {} }); o.q += Q; o.a += A; o.sell[se] = (o.sell[se] || 0) + Q; o.buy[b] = (o.buy[b] || 0) + Q }
    const day = ((SD[sym] ??= {})[d] ??= {});
    const db = (day[b] ??= [0,0,0,0]); db[0] += Q; db[2] += A;
    const ds = (day[se] ??= [0,0,0,0]); ds[1] += Q; ds[3] += A;
    for (const p of ps) {
      const bb = ((B[b] ??= {})[p] ??= { bq: 0, ba: 0, sq: 0, sa: 0, t: 0, st: {} }); bb.bq += Q; bb.ba += A; bb.t++; const x = (bb.st[sym] ??= [0, 0]); x[0] += Q; x[1] += A;
      const ss = ((B[se] ??= {})[p] ??= { bq: 0, ba: 0, sq: 0, sa: 0, t: 0, st: {} }); ss.sq += Q; ss.sa += A; ss.t++; const y = (ss.st[sym] ??= [0, 0]); y[0] -= Q; y[1] -= A;
      const sp = ((S[sym] ??= {})[p] ??= { tot: 0, amt: 0, br: {} }); sp.tot += Q; sp.amt += A;
      const bs = (sp.br[b] ??= [0, 0, 0, 0]); bs[0] += Q; bs[2] += A; const ssx = (sp.br[se] ??= [0, 0, 0, 0]); ssx[1] += Q; ssx[3] += A;
    }
  }
}
const brokers = Object.entries(B).map(([id, per]) => {
  const o = { id };
  for (const p of PER) { const x = per[p]; if (!x) continue;
    const st = Object.entries(x.st).map(([s, [nq, na]]) => [s, nq, Math.round(na)]);
    o[p] = { bq: x.bq, ba: Math.round(x.ba), sq: x.sq, sa: Math.round(x.sa), nq: x.bq - x.sq, na: Math.round(x.ba - x.sa), t: x.t,
      topBuy: st.filter(z => z[2] > 0).sort((a, b) => b[2] - a[2]).slice(0, 10), topSell: st.filter(z => z[2] < 0).sort((a, b) => a[2] - b[2]).slice(0, 10) } }
  return o;
}).sort((a, b) => (+a.id) - (+b.id));
const stockBrokers = {};
for (const [sym, per] of Object.entries(S)) {
  const o = {};
  for (const p of PER) { const x = per[p]; if (!x) continue;
    const net = Object.entries(x.br).map(([id, [bq, sq, ba, sa]]) => [id, bq - sq, Math.round(ba - sa), bq, sq, Math.round(ba), Math.round(sa)]);
    const nb = net.filter(z => z[1] > 0).sort((a, b) => b[1] - a[1]), ns = net.filter(z => z[1] < 0).sort((a, b) => a[1] - b[1]);
    const top5b = sum(nb.slice(0, 5).map(z => z[1])), top5s = -sum(ns.slice(0, 5).map(z => z[1]));
    const activity = Object.entries(x.br).map(([id,z])=>[id,(z[2]+z[3])/2]).sort((a,b)=>b[1]-a[1]);
    const top3ActivityPct = x.amt>0 ? r2(activity.slice(0,3).reduce((a,z)=>a+z[1],0)/x.amt*100) : null;
    o[p] = { tot: x.tot, amt: Math.round(x.amt), nBuy: Object.values(x.br).filter(z => z[0] > 0).length, nSell: Object.values(x.br).filter(z => z[1] > 0).length,
      netBuyers: nb, netSellers: ns, brokers: net, top3ActivityPct, conc: r2((top5b - top5s) / x.tot * 100), top5b: r2(top5b / x.tot * 100), top5s: r2(top5s / x.tot * 100),
      // broker asymmetry (information only, not yet backtested): Herfindahl concentration of buying vs selling; >0 = buying more concentrated
      hhiB: r2(sum(Object.values(x.br).map(z => (z[0] / x.tot) ** 2)) * 100), hhiS: r2(sum(Object.values(x.br).map(z => (z[1] / x.tot) ** 2)) * 100) };
    o[p].asym = r2(o[p].hhiB - o[p].hhiS); o[p].ratio = o[p].nBuy ? r2(o[p].nSell / o[p].nBuy) : null;
  }
  stockBrokers[sym] = o;
}
// broker-based accumulation (last 5 floorsheet days): top-5 net buyers' net minus top-5 net sellers' net, as % of volume
for (const f of flows) { const x = stockBrokers[f.sym]?.last5; if (x) { f.bconc = x.conc; f.bdays = usedDates.last5.length } }

// ---------- sectors ----------
// sector turnover share (% of market turnover) per day, and today's market-cap share
const dayTot = days.map(d => sum(Object.values(d.rows).map(r => r.amt || 0)));
const capTot = sum(Object.values(days.at(-1)?.rows || {}).map(r => r.cap || 0));
function shareStats(syms) {
  const sh = days.map((d, i) => dayTot[i] > 0 ? sum(syms.map(s => d.rows[s]?.amt || 0)) / dayTot[i] * 100 : null);
  const avg = a => { const v = a.filter(x => x != null); return v.length ? r2(sum(v) / v.length) : null; };
  const T = days.at(-1)?.rows || {};
  const cap = capTot > 0 ? sum(syms.map(s => T[s]?.cap || 0)) / capTot * 100 : null;
  const now = sh.at(-1) != null ? r2(sh.at(-1)) : null;
  return { turnShare: now, turnShare5: avg(sh.slice(-5)), turnShare20: avg(sh.slice(-21, -1)), capShare: cap != null ? r2(cap) : null,
    activity: now != null && cap > 0 ? r2(now / cap) : null, shareHist: sh.slice(-60).map((v, i, a) => [days[days.length - a.length + i].date, v == null ? null : r2(v)]) };
}
const secRows = sectors.map(sec => {
  const syms = Object.keys(sectorOf).filter(s => sectorOf[s] === sec);
  const ser = capIndex(s => sectorOf[s] === sec);
  const T = days.at(-1)?.rows || {};
  const inT = syms.filter(s => T[s]);
  const adv = inT.filter(s => T[s].c > T[s].pc).length, dec = inT.filter(s => T[s].c < T[s].pc).length;
  const turn = sum(inT.map(s => T[s].amt || 0));
  const turn20 = days.length > 21 ? sum(days.slice(-21, -1).map(d => sum(syms.map(s => d.rows[s]?.amt || 0)))) / 20 : null;
  const turn5 = days.length > 5 ? sum(days.slice(-5).map(d => sum(syms.map(s => d.rows[s]?.amt || 0)))) / 5 : null;
  const sc = syms.map(s => scanBy[s]).filter(Boolean);
  const cnt = { buy: 0, watch: 0, hold: 0, sell: 0 }; sc.forEach(x => cnt[x.sig]++);
  const above50 = sc.filter(x => x.m.ma50 != null && x.c > x.m.ma50).length;
  const movers = inT.map(s => [s, r2((T[s].c / T[s].pc - 1) * 100)]).filter(x => isFinite(x[1])).sort((a, b) => b[1] - a[1]);
  const fl = flows.filter(f => f.sector === sec);
  const sub = subFor(sec);
  const m50 = smaLast(ser, 50);
  return { sector: sec, n: syms.length, scanned: sc.length, sub: sub ? { index: sub.index, value: r2(sub.currentValue), chg: r2(sub.perChange) } : null,
    r1: ret(ser, 1), r5: ret(ser, 5), r20: ret(ser, 20), r60: ret(ser, 60), r120: ret(ser, 120), r250: retY(ser), aboveIdx50: m50 ? ser.at(-1)[1] > m50 : null,
    adv, dec, turnover: Math.round(turn), turn5vs20: turn20 ? r2(turn5 / turn20) : null, avgScore: sc.length ? r2(sum(sc.map(x => x.sc)) / sc.length) : null, cnt,
    pctAbove50: sc.length ? r2(above50 / sc.length * 100) : null, top: movers.slice(0, 3), bottom: movers.slice(-3).reverse(),
    ...shareStats(syms), acc: fl.filter(f => f.ad === 'acc').map(f => f.sym), dist: fl.filter(f => f.ad === 'dist').map(f => f.sym), series: ser.slice(-250) };
});

// ---------- market summary ----------
const T = days.at(-1);
let mkt = null;
if (T) {
  const syms = Object.keys(T.rows);
  const turnover = sum(syms.map(s => T.rows[s].amt || 0)), trades = sum(syms.map(s => T.rows[s].tr || 0)), vol = sum(syms.map(s => T.rows[s].v || 0));
  const turn20 = days.length > 21 ? sum(days.slice(-21, -1).map(d => sum(Object.values(d.rows).map(r => r.amt || 0)))) / 20 : null;
  const ch = s => (T.rows[s].c / T.rows[s].pc - 1) * 100;
  const valid = syms.filter(s => T.rows[s].pc > 0);
  mkt = { date: T.date, adv: valid.filter(s => ch(s) > 0).length, dec: valid.filter(s => ch(s) < 0).length, unch: valid.filter(s => ch(s) === 0).length,
    turnover: Math.round(turnover), trades, volume: vol, turnVs20: turn20 ? r2(turnover / turn20) : null,
    gainers: valid.map(s => [s, r2(ch(s)), T.rows[s].c]).sort((a, b) => b[1] - a[1]).slice(0, 10),
    losers: valid.map(s => [s, r2(ch(s)), T.rows[s].c]).sort((a, b) => a[1] - b[1]).slice(0, 10),
    topTurnover: syms.map(s => [s, Math.round(T.rows[s].amt), r2(ch(s))]).sort((a, b) => b[1] - a[1]).slice(0, 10),
    turnHist: days.slice(-120).map(d => [d.date, Math.round(sum(Object.values(d.rows).map(r => r.amt || 0)))]),
    volumeHist: days.slice(-120).map(d => [d.date, Math.round(sum(Object.values(d.rows).map(r => r.v || 0)))]),
    r1: ret(mktSeries, 1), r5: ret(mktSeries, 5), r20: ret(mktSeries, 20), r60: ret(mktSeries, 60), r250: retY(mktSeries) };
}

// ---------- RSI divergence (regular, pivot-based; same rules as research/walkforward_div.py) ----------
function rsiW(C, n = 14) { const o = new Array(C.length).fill(null); if (C.length <= n) return o; let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = C[i] - C[i - 1]; if (d > 0) g += d; else l -= d } g /= n; l /= n; o[n] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  for (let i = n + 1; i < C.length; i++) { const d = C[i] - C[i - 1]; g = (g * (n - 1) + (d > 0 ? d : 0)) / n; l = (l * (n - 1) + (d < 0 ? -d : 0)) / n; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l) } return o }
function divergence(D, C, k = 3, lookback = 60, gap = 5) {
  // D dates, C closes. Pivot at p is confirmed k bars later. Signal active if the 2nd pivot was within the last 10 days (+k).
  const n = C.length; if (n < 40) return null; const R = rsiW(C), t = n - 1; const ph = [], pl = [];
  for (let p = Math.max(k, t - lookback); p <= t - k; p++) { const w = C.slice(p - k, p + k + 1); if (C[p] === Math.max(...w)) ph.push(p); if (C[p] === Math.min(...w)) pl.push(p) }
  const pt = i => ({ d: D[i], c: r2(C[i]), r: r2(R[i]) });
  if (ph.length >= 2) { const a = ph.at(-2), b = ph.at(-1); if (b - a >= gap && t - b <= 10 + k && C[b] > C[a] && R[b] < R[a] - 2 && R[a] >= 55) return { type: 'bear', a: pt(a), b: pt(b), ago: t - b, rsi: r2(R[t]) } }
  if (pl.length >= 2) { const a = pl.at(-2), b = pl.at(-1); if (b - a >= gap && t - b <= 10 + k && C[b] < C[a] && R[b] > R[a] + 2 && R[a] <= 45) return { type: 'bull', a: pt(a), b: pt(b), ago: t - b, rsi: r2(R[t]) } }
  return null;
}
const div = { market: divergence(mktSeries.map(x => x[0]), mktSeries.map(x => x[1])), sectors: {}, stocks: {} };
for (const sr of secRows) { const h = subHist(sr.sector); sr.offHist = h ? h.map(r => [r[0], r[4]]) : null }
for (const sr of secRows) { const d = divergence(sr.series.map(x => x[0]), sr.series.map(x => x[1])); if (d) div.sectors[sr.sector] = d; sr.div = d ? d.type : null }
for (const s of rep.stocks) { const d = divergence(s.hist.map(r => r[0]), s.hist.map(r => r[4])); if (d) div.stocks[s.sym] = d }

// ---------- Chart patterns (same rules as the 2026-12-11 backtest, project doc chart-pattern-backtest-2026-12-11.md) ----------
// Pivots: highest high / lowest low with 5 bars each side, usable only 5 bars later (no look-ahead).
// Inverse H&S breakout = candidate (2018-23 / 2024-26, 60 days vs market +3.3 / +5.8, few events) -> information only.
// Descending triangle breakdown = warning (−2.5 / −1.0; with volume ≥1.5× about −5 to −6) -> "caution before new buying".
function chartPat(H, K = 5, recent = 10) {
  const n = H.length; if (n < 160) return null;
  const h = H.map(r => r[2]), l = H.map(r => r[3]), c = H.map(r => r[4]), v = H.map(r => r[5]);
  const isPH = i => { for (let j = i - K; j <= i + K; j++) if (h[j] > h[i]) return false; return true };
  const isPL = i => { for (let j = i - K; j <= i + K; j++) if (l[j] < l[i]) return false; return true };
  const ph = [], pl = []; for (let i = Math.max(K, n - 300); i < n - K; i++) { if (isPH(i)) ph.push(i); if (isPL(i)) pl.push(i) }
  const mx = (a, i, j) => Math.max(...a.slice(i, j)), mn = (a, i, j) => Math.min(...a.slice(i, j));
  let out = null;
  for (let t = n - recent; t < n; t++) {
    const P = ph.filter(i => i + K <= t && i >= t - 160), Q = pl.filter(i => i + K <= t && i >= t - 160);
    const v20 = v.slice(t - 20, t).reduce((a, b) => a + b, 0) / 20, volOk = v20 > 0 && v[t] >= 1.5 * v20;
    const base = { d: H[t][0], c: r2(c[t]), ago: n - 1 - t, vol: volOk, volR: r2(v20 > 0 ? v[t] / v20 : null) };
    if (Q.length >= 3) { const [a, b, e] = Q.slice(-3);
      if (b - a >= 10 && b - a <= 60 && e - b >= 10 && e - b <= 60 && l[b] <= 0.97 * Math.min(l[a], l[e]) && Math.abs(l[e] / l[a] - 1) <= 0.06) {
        const neck = Math.max(mx(h, a, b + 1), mx(h, b, e + 1));
        if (neck >= 1.08 * l[b] && t - e <= 40 && c[t] > neck && c[t - 1] <= neck && (t === e || mx(c, e, t) <= neck))
          out = { type: 'ihs', lvl: r2(neck), head: r2(l[b]), pts: [H[a][0], H[b][0], H[e][0]], ...base } } }
    if (P.length >= 2 && Q.length >= 2) { const [h1, h2] = P.slice(-2), [l1, l2] = Q.slice(-2);
      if (h2 - h1 >= 10 && l2 - l1 >= 10 && Math.min(h1, l1) >= t - 120 && t - Math.max(h2, l2) <= 30) {
        const bot = Math.min(l[l1], l[l2]);
        if (h[h2] <= 0.97 * h[h1] && Math.abs(l[l2] / l[l1] - 1) <= 0.02 && c[t] < bot && c[t - 1] >= bot)
          out = { type: 'desc', lvl: r2(bot), pts: [H[h1][0], H[h2][0], H[l1][0], H[l2][0]], ...base } } }
  }
  return out;
}
const pat = { stocks: {} };
for (const s of rep.stocks) { try { const p = chartPat(s.hist); if (p) pat.stocks[s.sym] = p } catch (e) { } }

// ---------- fundamentals ----------
const fpath = path.join(DATA, 'fundamentals.csv');
const fundManual = fs.existsSync(fpath) ? Object.fromEntries(csv(fs.readFileSync(fpath, 'utf8')).map(f => [f.symbol, f])) : {};
const apath = path.join(DATA, 'fundamentals_auto.csv');
const fundAuto = fs.existsSync(apath) ? Object.fromEntries(csv(fs.readFileSync(apath, 'utf8')).map(f => [f.symbol, f])) : {};
// manual rows (from project research docs: NPL, CAR, ROE, EPS history) win; automatic rows fill gaps and cover the rest
const autoRow = a => ({ symbol: a.symbol, group: a.sector, ref_price: a.price, eps_q1a: a.eps, eps_ly: '', pb_ref: a.pbv, roe: '', npl: '', car: '', note: '',
  period: `FY${a.eps_fy}${a.eps_q ? ' Q' + a.eps_q : ''} (वार्षिकीकृत)`, source: `merolagani (स्वचालित, ${a.fetched})`, eps_hist: (epsLogHist[a.symbol] || []).join(';'), div_hist: ssDiv[a.symbol] || (a.div_hist || '').replace(/:0(?=;|$)/g, ':?'), current_ratio: '', de_ratio: '', auto: 1 });
// ShareSansar dividend history (public repo bikakhilesh/dividend-history, refreshed weekly into data/dividend_history.csv):
// complete cash+bonus record. Years between a company's first and latest record with no announcement = '0' (no dividend);
// the newest fiscal year still being announced is left out rather than counted as zero.
const ssDiv = {};
{ const f = path.join(DATA, 'dividend_history.csv');
  if (fs.existsSync(f)) { const qs = l => { const o = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { o.push(cur); cur = '' } else cur += ch } o.push(cur); return o };
    const L = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/), H = qs(L[0]); const rows = L.slice(1).map(l => { const p = qs(l), o = {}; H.forEach((k, j) => o[k] = (p[j] || '').replace(/,/g, '')); return o }); const by = {}; let maxFY = 0;
    for (const r of rows) { const fy = +(r['Fiscal Year'] || '').slice(0, 4); if (!r.Symbol || !fy) continue; maxFY = Math.max(maxFY, fy);
      const b = +r['Bonus (%)'] || 0, c = +r['Cash (%)'] || 0, x = (by[r.Symbol] ??= {}); const o = x[fy] ??= [0, 0]; o[0] += c; o[1] += b }
    const fmt = v => String(+v.toFixed(2));
    for (const [sym, Y] of Object.entries(by)) { const ys = Object.keys(Y).map(Number), lo = Math.min(...ys), hi = Math.max(...ys), out = [];
      for (let y = hi; y >= lo; y--) { const v = Y[y], lab = `${y}/${String(y + 1).slice(2)}`;
        if (v && (v[0] || v[1])) out.push(`${lab}:${[v[0] ? fmt(v[0]) + '%C' : '', v[1] ? fmt(v[1]) + '%B' : ''].filter(Boolean).join('+')}`);
        else if (y < maxFY) out.push(`${lab}:0`) }
      ssDiv[sym] = out.join(';') } } }
// Book close phase (event study 2026-12-11, project doc book-close-labhansh-ghatana-2026-12-11.md):
// after book close, shares lagged the market (bonus ≥10%: 20 days −4.5 / −3.5%) -> warning for 30 calendar days after BC;
// the 10 days before BC ran up +2–3% (bonus ≥10%) -> information only.
const bcInfo = {};
{ const f = path.join(DATA, 'dividend_history.csv');
  if (fs.existsSync(f)) { const qs = l => { const o = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { o.push(cur); cur = '' } else cur += ch } o.push(cur); return o };
    const L = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/), H = qs(L[0]), T0 = Date.parse(today);
    for (const l of L.slice(1)) { const p = qs(l), r = {}; H.forEach((k, j) => r[k] = (p[j] || '').replace(/,/g, ''));
      const bc = (r['Book Closure Date'] || '').slice(0, 10); if (!r.Symbol || !/^\d{4}-\d\d-\d\d$/.test(bc)) continue;
      const days = Math.round((Date.parse(bc) - T0) / 864e5), b = +r['Bonus (%)'] || 0, cs = +r['Cash (%)'] || 0; if (!(b + cs > 0)) continue;
      const phase = days > 0 && days <= 30 ? 'pre' : days <= 0 && days >= -30 ? 'post' : null; if (!phase) continue;
      const old = bcInfo[r.Symbol]; if (old && Math.abs(old.days) <= Math.abs(days)) continue;
      bcInfo[r.Symbol] = { bc, days, phase, b, cs, fy: r['Fiscal Year'] || '' } } } }
// EPS history built up week by week from merolagani (scripts/eps_log.py): a Q4 annualised EPS is the full-year EPS.
const epsLogHist = {};
{ const f = path.join(DATA, 'eps_log.csv');
  if (fs.existsSync(f)) { for (const r of csv(fs.readFileSync(f, 'utf8'))) if (r.q === '4' && r.eps !== '' && isFinite(+r.eps)) (epsLogHist[r.symbol] ??= []).push(`2${r.fy.slice(0, 3)}/${r.fy.slice(5)}:${+r.eps}`) } }
const mergeHist = (a, b) => { const m = {}; for (const x of [...(b || '').split(';'), ...(a || '').split(';')]) { const [y, v] = x.split(':'); if (y && v !== undefined && v !== '') m[y] = v } return Object.entries(m).sort().map(([y, v]) => y + ':' + v).join(';') };
// NRB Bank Supervision Dept: official bank-wise CAR/NPL (scripts/fetch_nrb.py, monthly). Fills npl/car where the row has none.
const nrb = fs.existsSync(path.join(DATA, 'nrb_banks.csv')) ? Object.fromEntries(csv(fs.readFileSync(path.join(DATA, 'nrb_banks.csv'), 'utf8')).map(r => [r.symbol, r])) : {};
const fund = {};
for (const [k, a] of Object.entries(fundAuto)) if (a.eps !== '' || a.pbv !== '') fund[k] = autoRow(a);
for (const [k, m] of Object.entries(fundManual)) { const a = fund[k]; fund[k] = a ? { ...m, div_hist: m.div_hist || a.div_hist, eps_hist: mergeHist(m.eps_hist, a.eps_hist) } : { ...m, div_hist: m.div_hist || ssDiv[k] || '', eps_hist: mergeHist(m.eps_hist, (epsLogHist[k] || []).join(';')) };
  // a newer automatic figure replaces stale manual EPS/P/B (keep manual NPL/CAR/ROE/history)
  const fy = fundAuto[k]?.eps_fy || '', aFy = fy ? '2' + fy.slice(0, 3) + '/' + fy.slice(5) : '', aQ = fundAuto[k]?.eps_q;
  if (a && aFy && a.eps_q1a !== '' && !((m.period || '').includes(aFy) && (!aQ || (m.period || '').includes('Q' + aQ)))) Object.assign(fund[k], { ref_price: a.ref_price, eps_q1a: a.eps_q1a, eps_ly: '', pb_ref: a.pb_ref, period: a.period, source: a.source + ' + ' + m.source }) }

// official NRB figures are newer than hand-entered ones, so they win for npl/car
for (const [k, r] of Object.entries(nrb)) { if (!fund[k]) continue; Object.assign(fund[k], { npl: r.npl, car: r.car, nrb_asof: r.as_of, nrb_src: r.source }) }
// size classes among listed ordinary equities by market cap: top 30% Large, next 40% Mid, bottom 30% Small
const capClass = {};
if (T) { const L = Object.entries(T.rows).filter(([k, r]) => EQ.has(k) && r.cap > 0).sort((a, b) => b[1].cap - a[1].cap);
  L.forEach(([k], i) => capClass[k] = i < L.length * 0.3 ? 'L' : i < L.length * 0.7 ? 'M' : 'S') }
const market = { date: today, generated: new Date().toISOString(), priceDays: days.length, priceFrom: days[0]?.date || null,
  official, officialHist, officialOHLC, capIndex: mktSeries.slice(-250), breadthHist, market: mkt, sectors: secRows, sectorOf, nameOf,
  flows, fundamentals: fund, div, pat, bcInfo, capClass, caps: T ? Object.fromEntries(Object.entries(T.rows).map(([k, r]) => [k, Math.round(r.cap)])) : {} };
const stockDaily = {};
for (const [sym, daysByDate] of Object.entries(SD)) {
  let cumulative = 0;
  stockDaily[sym] = Object.entries(daysByDate).sort((a,b)=>a[0].localeCompare(b[0])).map(([date, br]) => {
    const rows = Object.entries(br).map(([id,z])=>({id,bq:z[0],sq:z[1],ba:z[2],sa:z[3],netQ:z[0]-z[1],netA:z[2]-z[3]}));
    const buyRows = rows.filter(x=>x.netQ>0).sort((a,b)=>b.netQ-a.netQ), sellRows = rows.filter(x=>x.netQ<0).sort((a,b)=>a.netQ-b.netQ);
    const buyers = buyRows.slice(0,3), sellers = sellRows.slice(0,3);
    const buyQ = buyers.reduce((a,x)=>a+x.netQ,0), sellQ = sellers.reduce((a,x)=>a+Math.abs(x.netQ),0);
    const flow = buyQ-sellQ; cumulative += flow;
    return {date, buyQ, sellQ, flow, cumulative, buyers:buyers.map(x=>[x.id,x.netQ,Math.round(x.ba/(x.bq||1))]), sellers:sellers.map(x=>[x.id,Math.abs(x.netQ),Math.round(x.sa/(x.sq||1))]), topBuyers:buyRows.slice(0,10).map(x=>[x.id,x.netQ]), topSellers:sellRows.slice(0,10).map(x=>[x.id,Math.abs(x.netQ)])};
  });
}
const bnF = path.join(DATA, 'broker_names.csv'), brokerNames = fs.existsSync(bnF) ? Object.fromEntries(fs.readFileSync(bnF, 'utf8').trim().split('\n').slice(1).map(l => { const i = l.indexOf(','); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')] })) : {};
// broker persistence (information; backtest once ~3 months of floorsheet exist): over the last up-to-10 floorsheet days,
// how many days the most persistent broker was among the stock's top-5 net buyers (sellers)
for (const [sym, D] of Object.entries(stockDaily)) { const L = D.slice(-10); if (!L.length) continue;
  const cnt = side => { const c = {}; for (const d of L) for (const [id] of (d[side] || []).slice(0, 5)) c[id] = (c[id] || 0) + 1; const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return top ? { id: top[0], days: top[1] } : null };
  const b = cnt('topBuyers'), se = cnt('topSellers'), n = L.length, top5b = stockBrokers[sym]?.last5?.top5b ?? null, top5s = stockBrokers[sym]?.last5?.top5s ?? null;
  const flag = n >= 5 && b && b.days / n >= 0.7 && (top5b ?? 0) >= 30 && !(se && se.days / n >= 0.7 && (top5s ?? 0) >= top5b) ? 'p' : n >= 5 && se && se.days / n >= 0.7 && (top5s ?? 0) >= 30 ? 'q' : '0';
  // 20-day price change chained through previous-close (bonus-safe); backtested 2025–26 on the public floorsheet archive (research/broker_backtest.js):
  // 'acc' = persistent buyer while price within ±5% over 20 days → +1.6% / +2.4% vs market over 60 days (2025 / 2026);
  // 'dist' = last-5-day top-5 net selling ≥20% of volume → −1.7% vs market over 60 days in both years.
  let r20 = 1, k = 0; for (let i = days.length - 1; i > 0 && k < 20; i--, k++) { const T = days[i].rows[sym], P = days[i - 1].rows[sym]; if (!T) break; const pc = T.pc > 0 ? T.pc : P?.c; if (pc > 0) r20 *= T.c / pc }
  r20 = k >= 15 ? r2((r20 - 1) * 100) : null; const c5 = stockBrokers[sym]?.last5?.conc ?? null;
  const sig = flag === 'p' && r20 != null && Math.abs(r20) < 5 ? 'acc' : c5 != null && c5 <= -20 ? 'dist' : null;
  if (stockBrokers[sym]) stockBrokers[sym].persist = { n, buyer: b, seller: se, top5b, top5s, flag, r20, c5, sig } }
// promoter selling over the last 21 floorsheet days (and today), with discount to the ordinary share and % of all shares
const promoter = {};
{ const last21 = fdates.slice(-21);
  for (const [sym, D] of Object.entries(PR)) { let q = 0, a = 0, days = 0, qT = 0; const sell = {}, buy = {};
    for (const d of last21) { const o = D[d]; if (!o) continue; days++; q += o.q; a += o.a; if (d === lastF) qT += o.q;
      for (const [k, v] of Object.entries(o.sell)) sell[k] = (sell[k] || 0) + v; for (const [k, v] of Object.entries(o.buy)) buy[k] = (buy[k] || 0) + v }
    if (!q) continue; const top = o => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([id, v]) => ({ id, pct: r2(v / q * 100) }));
    const avg = a / q, px = T?.rows?.[sym]?.c, sh = +(fundAuto[sym]?.shares || fund[sym]?.shares || 0);
    promoter[sym] = { days, qty: q, amount: Math.round(a), avg: r2(avg), price: px ?? null, disc: px ? r2((avg / px - 1) * 100) : null, pctShares: sh ? r2(q / sh * 100) : null,
      today: qT, last: Object.keys(D).filter(d => last21.includes(d)).sort().at(-1), sellers: top(sell), buyers: top(buy) } } }
const brokersOut = { promoter, names: brokerNames, date: lastF, dates: usedDates, thisWeekStart: thisW, lastWeekStart: prevW, brokers, stocks: stockBrokers, stockDaily };
fs.writeFileSync(path.join(OUT, 'market.json'), JSON.stringify(market));
fs.writeFileSync(path.join(OUT, 'brokers.json'), JSON.stringify(brokersOut));
// Advance Chart: full OHLCV history of NEPSE and every sub-index (loaded by the dashboard only when the chart opens)
{ const idxHist = {}; if (fs.existsSync(ihDir)) for (const f of fs.readdirSync(ihDir).filter(f => f.endsWith('.csv'))) { const r = readIH(f.slice(0, -4)); if (r && r.length) idxHist[f.slice(0, -4)] = r.map(x => [x[0], r2(x[1]), r2(x[2]), r2(x[3]), r2(x[4]), Math.round(x[5] || 0)]) }
  fs.writeFileSync(path.join(OUT, 'idxhist.json'), JSON.stringify({ subIdx: SUBIDX, hist: idxHist })) }
console.log(`Chart patterns: Inverse H&S ${Object.values(pat.stocks).filter(x => x.type === 'ihs').length}, Descending triangle ${Object.values(pat.stocks).filter(x => x.type === 'desc').length}`);
console.log(`RSI divergence: market ${div.market?.type || '-'}, sectors ${JSON.stringify(Object.fromEntries(Object.entries(div.sectors).map(([k, v]) => [k, v.type])))}, stocks bear ${Object.values(div.stocks).filter(x => x.type === 'bear').length} bull ${Object.values(div.stocks).filter(x => x.type === 'bull').length}`);
console.log(`market.json: ${days.length} price days, ${sectors.length} sectors, ${flows.length} flows (pull ${flows.filter(f => f.pp === 'pull').length}, push ${flows.filter(f => f.pp === 'push').length}, acc ${flows.filter(f => f.ad === 'acc').length}, dist ${flows.filter(f => f.ad === 'dist').length})`);
console.log(`brokers.json: ${brokers.length} brokers, floorsheet days ${fdates.length}, periods ${JSON.stringify(usedDates)}`);
