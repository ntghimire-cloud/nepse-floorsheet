// Monthly self-retest: compares this month's backtest results with last month's and writes a short report.
// Usage: node scripts/monthly_retest.js <new results dir> <research/retest>
// Inputs (made by the workflow): backtest.json (scan indicators), murphy.json, candles.json.
const fs = require('fs'), path = require('path');
const [NEW, DIR] = process.argv.slice(2);
const month = new Date(Date.now() + 20700e3).toISOString().slice(0, 7);
const rd = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return null } };
const cur = { backtest: rd(path.join(NEW, 'backtest.json')), murphy: rd(path.join(NEW, 'murphy.json')), candles: rd(path.join(NEW, 'candles.json')), ew: rd(path.join(NEW, 'ew.json')) };
fs.mkdirSync(DIR, { recursive: true });
fs.writeFileSync(path.join(DIR, `${month}.json`), JSON.stringify(cur));
const prevF = fs.readdirSync(DIR).filter(f => /^\d{4}-\d{2}\.json$/.test(f) && f < `${month}.json`).sort().at(-1);
const prev = prevF ? rd(path.join(DIR, prevF)) : null;
const L = [`# मासिक self-retest — ${month}`, '', prevF ? `तुलना: ${prevF.slice(0, 7)} सँग।` : 'पहिलो पटक; अर्को महिनादेखि तुलना हुन्छ।', '',
  'नियम: t ≥ 2 (वा ≤ −2) भए मात्र "प्रमाण छ" मानिन्छ। अवस्था बदलिए पनि weight आफैं बदलिँदैन — निर्णय प्रयोगकर्ताको।', ''];
const flag = (t) => t == null ? '–' : t >= 2 ? 'सकारात्मक प्रमाण' : t <= -2 ? 'नकारात्मक प्रमाण' : 'प्रमाण छैन';
const row = (name, a, b) => { const ch = b && flag(a?.t) !== flag(b?.t) ? ' ⚠️ बदलियो' : ''; return `| ${name} | ${a?.ex ?? '–'} (t ${a?.t ?? '–'}) | ${flag(a?.t)}${ch} |` };
// scan indicators (test period 2024+)
const bt = cur.backtest, bp = prev?.backtest;
if (bt?.components) { L.push('## स्क्यान indicator (2024+, 20 दिन excess %)', '| Indicator | नतिजा | अवस्था |', '|---|---|---|');
  for (const [k, v] of Object.entries(bt.components)) L.push(row(k + ' (+)', v.pos?.test, bp?.components?.[k]?.pos?.test)); L.push('') }
const mu = cur.murphy, mp = prev?.murphy;
if (mu?.stance) { L.push('## Murphy समीक्षा (2024+, 20 दिन)', '| अवस्था | नतिजा | प्रमाण |', '|---|---|---|');
  for (const [k, v] of Object.entries(mu.stance)) L.push(row(k, v.test20, mp?.stance?.[k]?.test20)); L.push('') }
const ca = cur.candles, cp = prev?.candles;
if (ca?.patterns) { L.push('## Candlestick (2024+, 20 दिन)', '| ढाँचा | नतिजा | प्रमाण |', '|---|---|---|');
  for (const [k, v] of Object.entries(ca.patterns)) if (!k.endsWith('_conf')) L.push(row(v.name, v.test20, cp?.patterns?.[k]?.test20)); L.push('') }
const ew = cur.ew, ewp = prev?.ew;
if (ew?.patterns) { L.push('## Elliott Wave (2024+, 60 दिन; अध्ययन)', 'नियम: Wave 5 पूरा लगातार t ≤ −2 रहे चेतावनी कायम; खरिद तर्फका (Wave 2/3) t ≥ 2 पुगे मात्र सङ्केतमा लैजाने विचार।', '', '| ढाँचा | नतिजा | प्रमाण |', '|---|---|---|');
  for (const [k, v] of Object.entries(ew.patterns)) L.push(row(v.name, v.test60, ewp?.patterns?.[k]?.test60)); L.push('') }
fs.writeFileSync(path.join(DIR, `${month}.md`), L.join('\n'));
fs.writeFileSync(path.join(DIR, 'latest.md'), L.join('\n'));
console.log(L.slice(0, 12).join('\n'));
