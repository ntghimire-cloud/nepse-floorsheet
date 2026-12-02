// Build an all-company, full-available-history research catalogue.
// Usage: node scripts/build_research.js <company-wise-dir> <companies.csv> <out.json>
// Rows are descriptive historical OHLCV only; no live trade recommendations.
const fs = require('fs'), path = require('path');
const [DIR, COMPANIES, OUT] = process.argv.slice(2);
if (!DIR || !COMPANIES || !OUT) throw new Error('Usage: node scripts/build_research.js <company-wise-dir> <companies.csv> <out.json>');
const parse = line => line.split(',');
const meta = new Map();
if (fs.existsSync(COMPANIES)) {
  const lines = fs.readFileSync(COMPANIES, 'utf8').trim().split(/\r?\n/);
  const h = parse(lines.shift());
  for (const line of lines) {
    const p = parse(line), o = Object.fromEntries(h.map((k,i)=>[k,p[i]||'']));
    if (o.instrumentType === 'Equity') meta.set(o.symbol, {name:o.companyName||o.symbol, sector:o.sectorName||'अन्य/अवर्गीकृत', status:o.status||'?'});
  }
}
const files = fs.readdirSync(DIR).filter(f=>f.endsWith('.csv')).sort();
const stocks = [];
const seen = new Set();
let globalFirst = '', globalLast = '', totalRows = 0;
for (const file of files) {
  const sym = file.slice(0,-4);
  if (/(BD|D)\d{2,}$/.test(sym) || /D\d{4}/.test(sym)) continue;
  const lines = fs.readFileSync(path.join(DIR,file),'utf8').trim().split(/\r?\n/);
  if (lines.length < 2) continue;
  const h = parse(lines.shift()), ix = Object.fromEntries(h.map((k,i)=>[k,i]));
  const rows = [];
  for (const line of lines) {
    const p = parse(line), date = p[ix.published_date];
    const o=+p[ix.open], hi=+p[ix.high], lo=+p[ix.low], c=+p[ix.close], v=+p[ix.traded_quantity], amount=+p[ix.traded_amount], pc=+p[ix.per_change];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date||'') || !(c>0)) continue;
    rows.push([date, o>0?o:c, hi>0?hi:c, lo>0?lo:c, c, Number.isFinite(v)&&v>0?Math.round(v):0, Number.isFinite(amount)&&amount>0?Math.round(amount*100)/100:0, Number.isFinite(pc)?Math.round(pc*100)/100:null]);
  }
  rows.sort((a,b)=>a[0].localeCompare(b[0]));
  const clean = rows.filter((r,i)=>i===0||r[0]!==rows[i-1][0]);
  if (!clean.length) continue;
  const m=meta.get(sym)||{name:sym,sector:'सूचीमा भेटिएन',status:'?'};
  const first=clean[0][0], last=clean.at(-1)[0];
  if (!globalFirst||first<globalFirst) globalFirst=first;
  if (!globalLast||last>globalLast) globalLast=last;
  totalRows+=clean.length; seen.add(sym);
  const close=clean.map(r=>r[4]), lastClose=close.at(-1), prev=close.length>1?close.at(-2):null;
  const ret=(n)=>close.length>n&&close.at(-1-n)>0?Math.round((lastClose/close.at(-1-n)-1)*10000)/100:null;
  let peak=close[0], maxDD=0;
  for(const x of close){peak=Math.max(peak,x);maxDD=Math.min(maxDD,(x/peak-1)*100)}
  const rets=[];
  for(let i=1;i<close.length;i++) if(close[i-1]>0) rets.push(close[i]/close[i-1]-1);
  const mean=rets.length?rets.reduce((a,b)=>a+b,0)/rets.length:0; const vol=rets.length?Math.sqrt(rets.reduce((a,x)=>a+(x-mean)*(x-mean),0)/rets.length)*Math.sqrt(250)*100:null;
  stocks.push({symbol:sym,name:m.name,sector:m.sector,status:m.status,first,last,observations:clean.length,lastClose,latestChange:prev?Math.round((lastClose/prev-1)*10000)/100:null,return20:ret(20),return60:ret(60),return250:ret(250),maxDrawdown:Math.round(maxDD*100)/100,annualizedVolatility:vol==null?null:Math.round(vol*100)/100,history:clean});
}
stocks.sort((a,b)=>a.symbol.localeCompare(b.symbol));
const universe=[...meta.entries()].map(([symbol,m])=>({symbol,...m}));
const missing=universe.filter(x=>!seen.has(x.symbol)).map(x=>x.symbol);
const sectors=[...new Set(stocks.map(x=>x.sector))].sort();
const out={generated:new Date().toISOString(),source:'Aabishkar2/nepse-data · data/company-wise',scope:'Equity instruments with available daily history; active and inactive listings retained where source files exist',firstDate:globalFirst,lastDate:globalLast,companyFiles:files.length,companiesWithHistory:stocks.length,equityUniverse:universe.length,missingHistory:missing.length,missingSymbols:missing,sectors,totalObservations:totalRows,stocks};
fs.writeFileSync(OUT,JSON.stringify(out));
console.log(JSON.stringify({out:OUT,companyFiles:files.length,equityUniverse:universe.length,companiesWithHistory:stocks.length,missingHistory:missing.length,firstDate:globalFirst,lastDate:globalLast,totalObservations:totalRows}));
