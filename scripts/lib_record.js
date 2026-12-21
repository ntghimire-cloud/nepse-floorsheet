// Signal record: day snapshots {d, c:{sym:close}, s:{sym:"lt|st|sw"}} and their later outcome.
const fs = require('fs'), zlib = require('zlib'), crypto = require('crypto');
const SALT = 'ntghimire-cloud/nepse-floorsheet:v1', ITER = 310000;
const keyOf = pw => crypto.pbkdf2Sync(pw, SALT, ITER, 32, 'sha256');
function encWrite(file, obj, key) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([c.update(zlib.gzipSync(JSON.stringify(obj))), c.final(), c.getAuthTag()]);
  fs.writeFileSync(file, JSON.stringify({ v: 1, iv: iv.toString('base64'), ct: ct.toString('base64') }));
}
function encRead(file, key) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8')), b = Buffer.from(j.ct, 'base64'), iv = Buffer.from(j.iv, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv); d.setAuthTag(b.subarray(b.length - 16));
  return JSON.parse(zlib.gunzipSync(Buffer.concat([d.update(b.subarray(0, b.length - 16)), d.final()])).toString());
}
// categories a code "lt|st|sw" belongs to
const CATS = {
  lt_buy: ['लामो: Graham खरिद', c => c[0] === 'buy'], lt_watch: ['लामो: Graham निगरानी', c => c[0] === 'watch'], lt_sell: ['लामो: Graham बिक्री विचार', c => c[0] === 'sell'],
  both: ['मूल्य र समय दुवै अनुकूल', c => (c[0] === 'buy' || c[0] === 'watch') && c[1] === 'fav'],
  st_fav: ['किन्ने समय: Buy', c => c[1] === 'fav'], st_neu: ['किन्ने समय: Hold', c => c[1] === 'neu'], st_unf: ['किन्ने समय: Sell', c => c[1] === 'unf'],
  sw: ['छोटो: swing ढाँचा', c => c[2] === '1'],
  bk_acc: ['ब्रोकर: सम्भावित accumulation', c => c[3] === 'a'], bk_dist: ['ब्रोकर: सम्भावित distribution', c => c[3] === 'd'],
  st_star: ['किन्ने समय: Buy ★', c => c[1] === 'fav' && c[5] === '1'],
  bp_buy: ['ब्रोकर: निरन्तर खरिद', c => c[6] === 'p'], bp_sell: ['ब्रोकर: निरन्तर बिक्री', c => c[6] === 'q'], t7_buy: ['मेरो ७ नियम: Buy (७/७)', c => c[8] === 'b'], ew_w2: ['Elliott: Wave 2 पूरा? (अध्ययन)', c => c[9] === '2'], ew_w3: ['Elliott: Wave 3 (अध्ययन)', c => c[9] === '3'], ew_w5: ['Elliott: Wave 5 पूरा ⚠️', c => c[9] === '5'], t7_sell: ['मेरो ७ नियम: बिक्री विचार (५० MA तल)', c => c[8] === 's'], b_acc: ['ब्रोकर: शान्त सञ्चय (प्रमाणित)', c => c[7] === 'a'], b_dist: ['ब्रोकर: केन्द्रित बिक्री (प्रमाणित)', c => c[7] === 'd'],
  mv_up: ['ठूलो चाल: उकालो', c => c[4] === 'u'], mv_dn: ['ठूलो चाल: ओरालो', c => c[4] === 'd'] };
const HS = [5, 10, 20, 60];
// days sorted by date; step = trading days between consecutive snapshots (1 live, 5 for the backfill)
function summarize(days, step = 1) {
  const out = {};
  for (const [k, [name, f]] of Object.entries(CATS)) {
    out[k] = { name };
    for (const h of HS) {
      const off = Math.round(h / step); const X = [], byDate = {};
      for (let i = 0; i + off < days.length; i++) {
        const a = days[i], b = days[i + off]; let bs = 0, bn = 0;
        for (const sym in a.s) if (b.c[sym] && a.c[sym]) { bs += b.c[sym] / a.c[sym] - 1; bn++ }   // benchmark: all stocks that carried a signal that day
        if (bn < 20) continue; const bm = bs / bn;
        for (const [sym, code] of Object.entries(a.s)) { if (!b.c[sym] || !f(code.split('|'))) continue;
          const x = (b.c[sym] / a.c[sym] - 1 - bm) * 100; X.push(x); byDate[a.d] = (byDate[a.d] || 0) + x }
      }
      if (!X.length) { out[k]['h' + h] = { n: 0 }; continue }
      const S = Object.values(byDate), tot = X.reduce((p, q) => p + q, 0);
      out[k]['h' + h] = { n: X.length, days: S.length, ex: +(tot / X.length).toFixed(2), hit: +(X.filter(x => x > 0).length / X.length * 100).toFixed(0),
        t: S.length > 1 ? +(tot / Math.sqrt(S.reduce((p, q) => p + q * q, 0))).toFixed(1) : null };
    }
  }
  return out;
}
module.exports = { keyOf, encWrite, encRead, summarize, CATS, HS };
