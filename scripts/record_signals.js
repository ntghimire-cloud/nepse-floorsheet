// Daily: add today's signals to the encrypted record (data/signal_log.enc) and write docs/data/record.json for the dashboard.
// Usage: DASH_PASSWORD=... node scripts/record_signals.js docs/data
const fs = require('fs'), path = require('path');
const { keyOf, encWrite, encRead, summarize } = require('./lib_record.js');
const OUTD = process.argv[2] || 'docs/data', LOG = 'data/signal_log.enc';
const pw = process.env.DASH_PASSWORD; if (!pw) { console.log('no DASH_PASSWORD: record skipped'); process.exit(0) }
const key = keyOf(pw);
const rd = f => { try { return JSON.parse(fs.readFileSync(path.join(OUTD, f), 'utf8')) } catch { return null } };
const BR = rd('brokers.json'), MK = rd('market.json'), FL = Object.fromEntries((MK?.flows || []).map(x => [x.sym, x]));
// possible accumulation / distribution by big players (last 5 floorsheet days): buying (selling) concentrated in few brokers
// (asym = buyer HHI − seller HHI) together with money flow (CMF 5) in the same direction; liquid stocks only
const bk = s => { const b = BR?.stocks?.[s.sym]?.last5, f = FL[s.sym]; if (!b || !f || (BR.dates?.last5 || []).length < 3 || s.illiq) return '0';
  if (b.asym >= 3 && f.cmf5 >= 0.1 && s.m.r5 > -3) return 'a'; if (b.asym <= -3 && f.cmf5 <= -0.1 && s.m.r5 < 3) return 'd'; return '0' };
const mv = s => { const r = s.hist?.at(-1); if (!r || s.illiq || !s.m?.avgVol20) return '0'; const vr = r[5] / s.m.avgVol20;
  return s.chg >= 8 && r[4] >= r[2] * 0.99 && vr >= 1.5 ? 'u' : s.chg <= -8 && r[4] <= r[3] * 1.01 && vr >= 1.5 ? 'd' : '0' };
const L = JSON.parse(fs.readFileSync(path.join(OUTD, 'latest.json'), 'utf8')), RV = JSON.parse(fs.readFileSync(path.join(OUTD, 'reviews.json'), 'utf8'));
let log = { days: [] }; if (fs.existsSync(LOG)) { try { log = encRead(LOG, key) } catch (e) { console.log('could not read old record:', e.message); process.exit(1) } }
const day = { d: L.date, c: {}, s: {} };
for (const s of L.stocks) { day.c[s.sym] = s.c; const g = RV.stocks[s.sym]?.sig; if (g) day.s[s.sym] = `${g.lt}|${g.st}|${g.sw?.on ? 1 : 0}|${bk(s)}|${mv(s)}|${g.star ? 1 : 0}|${BR?.stocks?.[s.sym]?.persist?.flag || '0'}|${({acc:'a',dist:'d'})[BR?.stocks?.[s.sym]?.persist?.sig] || '0'}|${({buy:'b',sell:'s'})[RV.stocks[s.sym]?.t7?.status] || '0'}|${({w2done:'2',w3:'3',w5done:'5'})[RV.stocks[s.sym]?.tech?.ew?.s] || '0'}` }
log.days = log.days.filter(x => x.d !== day.d).concat(day).sort((a, b) => a.d < b.d ? -1 : 1);
encWrite(LOG, log, key);
// recent entries: a stock entering a category (vs the previous record day), with return so far vs the market
const D = log.days, recent = [];
const ENTER = [['both', c => (c[0] === 'buy' || c[0] === 'watch') && c[1] === 'fav'], ['lt_watch', c => c[0] === 'watch' || c[0] === 'buy'], ['st_fav', c => c[1] === 'fav'], ['st_unf', c => c[1] === 'unf'], ['sw', c => c[2] === '1'], ['bk_acc', c => c[3] === 'a'], ['bk_dist', c => c[3] === 'd'], ['ew_w2', c => c[9] === '2'], ['ew_w3', c => c[9] === '3'], ['ew_w5', c => c[9] === '5']];
const last = D.at(-1);
for (let i = Math.max(1, D.length - 30); i < D.length; i++) {
  const a = D[i], p = D[i - 1];
  let bs = 0, bn = 0; for (const sym in a.c) if (last.c[sym]) { bs += last.c[sym] / a.c[sym] - 1; bn++ } const bm = bn ? bs / bn * 100 : 0;
  for (const [k, f] of ENTER) for (const [sym, code] of Object.entries(a.s)) {
    if (!f(code.split('|')) || (p.s[sym] && f(p.s[sym].split('|')))) continue;
    if (!last.c[sym]) continue; const r = (last.c[sym] / a.c[sym] - 1) * 100;
    recent.push({ d: a.d, sym, k, px: a.c[sym], now: last.c[sym], r: +r.toFixed(2), ex: +(r - bm).toFixed(2), age: D.length - 1 - i });
  }
}
const bt = fs.existsSync('research/record_backtest.json') ? JSON.parse(fs.readFileSync('research/record_backtest.json', 'utf8')) : null;
fs.writeFileSync(path.join(OUTD, 'record.json'), JSON.stringify({ from: D[0].d, to: last.d, nDays: D.length, live: summarize(D, 1), bt, recent: recent.sort((a, b) => a.d < b.d ? 1 : -1).slice(0, 300) }));
console.log(`record: ${D.length} days (${D[0].d} – ${last.d}), ${recent.length} recent entries`);
