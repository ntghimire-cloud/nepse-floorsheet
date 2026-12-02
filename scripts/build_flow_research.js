// Historical market-flow research engine. Descriptive study only; no trade instructions.
// Usage: node scripts/build_flow_research.js <company-wise-dir> <companies.csv> <out.json>
const fs=require('fs'),path=require('path');
const [DIR,COMPANIES,OUT]=process.argv.slice(2);
if(!DIR||!COMPANIES||!OUT) throw new Error('Usage: node scripts/build_flow_research.js <company-wise-dir> <companies.csv> <out.json>');
function csv(line){const out=[];let s='',q=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'&&q&&line[i+1]==='"'){s+='"';i++}else if(c==='"')q=!q;else if(c===','&&!q){out.push(s);s=''}else s+=c}out.push(s);return out}
const meta=new Map();
if(fs.existsSync(COMPANIES)){const L=fs.readFileSync(COMPANIES,'utf8').trim().split(/\r?\n/);const h=csv(L.shift());for(const line of L){const p=csv(line),o=Object.fromEntries(h.map((k,i)=>[k,p[i]||'']));if(o.instrumentType==='Equity')meta.set(o.symbol,{name:o.companyName||o.symbol,sector:o.sectorName||'अन्य/अवर्गीकृत'})}}
const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const med=a=>{if(!a.length)return null;const x=[...a].sort((a,b)=>a-b),m=x.length>>1;return x.length%2?x[m]:(x[m-1]+x[m])/2};
const round=x=>x==null||!Number.isFinite(x)?null:Math.round(x*100)/100;
function eventSummary(events,key){const a=events.map(e=>e[key]).filter(x=>x!=null&&Number.isFinite(x));return {n:a.length,mean:round(avg(a)),median:round(med(a)),positivePct:a.length?round(a.filter(x=>x>0).length/a.length*100):null}}
const files=fs.readdirSync(DIR).filter(f=>f.endsWith('.csv')).sort(),companies=[],events20=[],events55=[];
let rowsTotal=0,firstDate='',lastDate='',skipped=0;
for(const file of files){const sym=file.slice(0,-4);if(/(BD|D)\d{2,}$/.test(sym)||/D\d{4}/.test(sym))continue;
 const L=fs.readFileSync(path.join(DIR,file),'utf8').trim().split(/\r?\n/);if(L.length<3)continue;
 const h=csv(L.shift()),ix=Object.fromEntries(h.map((k,i)=>[k,i]));
 for(const k of ['published_date','high','low','close','traded_quantity'])if(ix[k]==null){skipped++;continue}
 const raw=[];for(const line of L){const p=csv(line),date=p[ix.published_date],o=+p[ix.open],hi=+p[ix.high],lo=+p[ix.low],c=+p[ix.close],v=+p[ix.traded_quantity];if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!(c>0)||!(hi>0)||!(lo>0))continue;raw.push({d:date,o:o>0?o:c,h:hi,l:lo,c,v:Number.isFinite(v)&&v>0?v:0})}
 raw.sort((a,b)=>a.d.localeCompare(b.d));const H=raw.filter((r,i)=>i===0||r.d!==raw[i-1].d);if(H.length<60)continue;rowsTotal+=H.length;
 if(!firstDate||H[0].d<firstDate)firstDate=H[0].d;if(!lastDate||H.at(-1).d>lastDate)lastDate=H.at(-1).d;
 const n=H.length,C=H.map(x=>x.c),V=H.map(x=>x.v),mfm=H.map(x=>x.h>x.l?((x.c-x.l)-(x.h-x.c))/(x.h-x.l):0);
 const cmf=(i,w)=>{let vv=0,mv=0;for(let k=i-w+1;k<=i;k++){vv+=V[k];mv+=mfm[k]*V[k]}return vv>0?mv/vv:null};
 const obvSlope=i=>{let up=0,dn=0;for(let k=i-19;k<=i;k++){if(C[k]>C[k-1])up+=V[k];else if(C[k]<C[k-1])dn+=V[k]}return up+dn>0?(up-dn)/(up+dn):0};
 const upDown=i=>{let up=0,dn=0;for(let k=i-19;k<=i;k++){if(C[k]>C[k-1])up+=V[k];else if(C[k]<C[k-1])dn+=V[k]}return up+dn>0?up/(up+dn):0.5};
 const i=n-1,avg20=avg(V.slice(i-20,i)),volRatio=avg20>0?V[i]/avg20:null,cmf20=cmf(i,20),obv20=obvSlope(i),ud20=upDown(i);
 const accVotes=[cmf20!=null&&cmf20>0.1,obv20>0.1,ud20>0.58].filter(Boolean).length;
 const distVotes=[cmf20!=null&&cmf20< -0.1,obv20< -0.1,ud20<0.42].filter(Boolean).length;
 const state=accVotes>=2?'सकारात्मक प्रवाहको सम्भावित ढाँचा':distVotes>=2?'नकारात्मक प्रवाहको सम्भावित ढाँचा':'मिश्रित / अनिर्णीत';
 const m=meta.get(sym)||{name:sym,sector:'सूचीमा भेटिएन'};
 companies.push({symbol:sym,name:m.name,sector:m.sector,lastDate:H[i].d,observations:n,close:C[i],cmf20:round(cmf20),obvBalance20:round(obv20*100),upVolumeShare20:round(ud20*100),relativeVolume20:round(volRatio),flowState:state});
 // Breakout event is known only after close > prior N-session max high. Event outcome is measured separately.
 for(const w of [20,55]){let lastEvent=-999;for(let k=w;k<n-60;k++){let maxHigh=-Infinity;for(let z=k-w;z<k;z++)if(H[z].h>maxHigh)maxHigh=H[z].h;if(!(C[k]>maxHigh)||k-lastEvent<w)continue;lastEvent=k;
   const e={symbol:sym,date:H[k].d,volumeRatio:avg(V.slice(k-20,k))>0?V[k]/avg(V.slice(k-20,k)):null};
   for(const d of [5,20,60])e['r'+d]=C[k+d]>0?(C[k+d]/C[k]-1)*100:null;
   (w===20?events20:events55).push(e);
 }}
}
const sectorCounts={};for(const c of companies){const x=sectorCounts[c.sector]??={companies:0,positiveFlow:0,negativeFlow:0,mixed:0};x.companies++;if(c.flowState.startsWith('सकारात्मक'))x.positiveFlow++;else if(c.flowState.startsWith('नकारात्मक'))x.negativeFlow++;else x.mixed++}
const out={generated:new Date().toISOString(),source:'Aabishkar2/nepse-data · data/company-wise',methodVersion:'flow-study-v1',firstDate,lastDate,companiesWithHistory:companies.length,totalObservations:rowsTotal,skippedFiles:skipped,flowDefinitions:{cmf:'20-session volume-weighted close-location multiplier',obv:'20-session signed-volume balance normalized by total up/down volume',upVolumeShare:'Up-day volume divided by up-day plus down-day volume',breakout:'Close greater than the maximum High of the preceding 20 or 55 sessions; event spacing at least equal to lookback; future returns are measured separately'},flowSummary:{positive:companies.filter(x=>x.flowState.startsWith('सकारात्मक')).length,negative:companies.filter(x=>x.flowState.startsWith('नकारात्मक')).length,mixed:companies.filter(x=>x.flowState.startsWith('मिश्रित')).length},sectorCounts,breakout20:{events:events20.length,r5:eventSummary(events20,'r5'),r20:eventSummary(events20,'r20'),r60:eventSummary(events20,'r60')},breakout55:{events:events55.length,r5:eventSummary(events55,'r5'),r20:eventSummary(events55,'r20'),r60:eventSummary(events55,'r60')},companies};
fs.writeFileSync(OUT,JSON.stringify(out));
console.log(JSON.stringify({out:OUT,companies:companies.length,observations:rowsTotal,firstDate,lastDate,events20:events20.length,events55:events55.length,skippedFiles:skipped}));
